import pool from "../../comunicacao/config/database.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import env from "../../comunicacao/config/env.js";
import { enviarEmailRecuperacao } from "../services/emailService.js";

export async function login(req, res) {
  try {
    const { email, password } = req.body;

    if (typeof email !== "string" || !email.trim() ||
      typeof password !== "string" || !password) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Indica o email e a palavra-passe."
      });
    }

    const emailNormalizado = email.trim().toLowerCase();

    const [utilizadores] = await pool.query(
      `SELECT
        id_utilizador,
        nome,
        email,
        password_hash,
        tipo_utilizador,
        estado
      FROM utilizadores
      WHERE email = ?`,
      [emailNormalizado]
    );

    if (utilizadores.length === 0) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "Email ou palavra-passe incorretos."
      });
    }

    const utilizador = utilizadores[0];

    if (utilizador.estado !== "ativo") {
      return res.status(403).json({
        sucesso: false,
        mensagem: "A conta encontra-se inativa ou suspensa."
      });
    }

    const passwordValida = await bcrypt.compare(
      password,
      utilizador.password_hash
    );

    if (!passwordValida) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "Email ou palavra-passe incorretos."
      });
    }

    if (!env.jwt.secret) {
    throw new Error("JWT_SECRET não está configurado.");
    }

    const token = jwt.sign(
    {
        id: utilizador.id_utilizador,
        perfil: utilizador.tipo_utilizador
    },
    env.jwt.secret,
    {
        expiresIn: env.jwt.expiresIn
    }
    );

    return res.status(200).json({
      sucesso: true,
      mensagem: "Autenticação realizada com sucesso.",
      token,
      utilizador: {
        id_utilizador: utilizador.id_utilizador,
        nome: utilizador.nome,
        email: utilizador.email,
        tipo_utilizador: utilizador.tipo_utilizador
      }
    });

  } catch (error) {
    console.error("Erro no login:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao realizar a autenticação."
    });
  }
}

export async function recuperar(req, res) {
  const email = typeof req.body?.email === "string"
    ? req.body.email.trim().toLowerCase()
    : "";

  const formatoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!email || email.length > 150 || !formatoEmail.test(email)) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "Indica um endereço de email válido."
    });
  }

  try {
    const [utilizadores] = await pool.query(
      `SELECT id_utilizador, nome, email
       FROM utilizadores
       WHERE email = ? AND estado = 'ativo'
       LIMIT 1`,
      [email]
    );

    // A resposta é igual, exista ou não uma conta.
    if (utilizadores.length > 0) {
      const utilizador = utilizadores[0];

      // Gerar token aleatório e respetivo hash
      const token = crypto.randomBytes(32).toString("hex");

      const tokenHash = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");

      // Invalidar pedidos anteriores e guardar o novo token
      await pool.withTransaction(async (conn) => {
        await conn.query(
          `UPDATE recuperacoes_palavra_passe
           SET usado = 1
           WHERE id_utilizador = ? AND usado = 0`,
          [utilizador.id_utilizador]
        );

        await conn.query(
          `INSERT INTO recuperacoes_palavra_passe
           (id_utilizador, token_hash, expira_em, usado)
           VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR), 0)`,
          [utilizador.id_utilizador, tokenHash]
        );
      });

      const frontendUrl = env.frontendUrl.replace(/\/+$/, "");

      const link = `${frontendUrl}/pages/nova-palavra-passe.html?token=${encodeURIComponent(token)}`;

      try {
        await enviarEmailRecuperacao({
          para: utilizador.email,
          nome: utilizador.nome,
          link
        });
      } catch (emailError) {
        // Se o email falhar, invalidar o token que não foi enviado.
        await pool.query(
          `UPDATE recuperacoes_palavra_passe
           SET usado = 1
           WHERE token_hash = ?`,
          [tokenHash]
        ).catch(() => {});

        console.error(
          "Não foi possível enviar o email de recuperação:",
          emailError.message
        );
      }
    }

    return res.status(200).json({
      sucesso: true,
      mensagem: "Se existir uma conta associada a este email, receberás uma ligação para redefinir a palavra-passe."
    });

  } catch (error) {
    console.error("Erro ao pedir recuperação:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Não foi possível processar o pedido neste momento."
    });
  }
}


export async function redefinir(req, res) {
  const token = typeof req.body?.token === "string"
    ? req.body.token.trim()
    : "";

  const password = req.body?.password;

  const mensagemToken = "A ligação expirou ou já foi usada.";

  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return res.status(400).json({
      sucesso: false,
      mensagem: mensagemToken
    });
  }

  if (
    typeof password !== "string" ||
    password.length < 8 ||
    !/[A-Za-zÀ-ÿ]/.test(password) ||
    !/\d/.test(password)
  ) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "A palavra-passe deve ter pelo menos 8 caracteres, uma letra e um número."
    });
  }

  try {
    const tokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const novoHash = await bcrypt.hash(password, 10);

    // Validar e consumir o token na mesma transação
    const atualizado = await pool.withTransaction(async (conn) => {
      const [recuperacoes] = await conn.query(
        `SELECT id_recuperacao, id_utilizador
         FROM recuperacoes_palavra_passe
         WHERE token_hash = ?
           AND usado = 0
           AND expira_em > NOW()
         LIMIT 1
         FOR UPDATE`,
        [tokenHash]
      );

      if (recuperacoes.length === 0) {
        return false;
      }

      const idUtilizador = recuperacoes[0].id_utilizador;

      await conn.query(
        `UPDATE utilizadores
         SET password_hash = ?
         WHERE id_utilizador = ?`,
        [novoHash, idUtilizador]
      );

      // Invalidar todos os tokens pendentes deste utilizador
      await conn.query(
        `UPDATE recuperacoes_palavra_passe
         SET usado = 1
         WHERE id_utilizador = ? AND usado = 0`,
        [idUtilizador]
      );

      return true;
    });

    if (!atualizado) {
      return res.status(400).json({
        sucesso: false,
        mensagem: mensagemToken
      });
    }

    return res.status(200).json({
      sucesso: true,
      mensagem: "A palavra-passe foi redefinida com sucesso."
    });

  } catch (error) {
    console.error("Erro ao redefinir palavra-passe:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Não foi possível redefinir a palavra-passe."
    });
  }
}
