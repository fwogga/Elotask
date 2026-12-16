import pool from "../../comunicacao/config/database.js";
import bcrypt from "bcryptjs";
import fs from "node:fs/promises";
import path from "node:path";

// GET /utilizadores

export async function listarUtilizadores(req, res) {
  try {
    const [utilizadores] = await pool.query(`
      SELECT
    id_utilizador,
    nome,
    email,
    tipo_utilizador,
    telefone,
    numero_estudante,
    curso,
    foto_perfil,
    cargo,
    estado,
    data_criacao
    FROM utilizadores
      ORDER BY id_utilizador
    `);

    return res.status(200).json({
      sucesso: true,
      total: utilizadores.length,
      dados: utilizadores
    });
  } catch (error) {
    console.error("Erro ao listar utilizadores:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao consultar os utilizadores."
    });
  }
}

// GET /utilizadores/:id

export async function obterUtilizadorPorId(req, res) {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O ID do utilizador é inválido."
      });
    }

    const [utilizadores] = await pool.query(
      `SELECT
        id_utilizador,
        nome,
        email,
        tipo_utilizador,
        telefone,
        numero_estudante,
        curso,
        foto_perfil,
        cargo,
        estado,
        data_criacao
      FROM utilizadores
      WHERE id_utilizador = ?`,
      [id]
    );

    if (utilizadores.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Utilizador não encontrado."
      });
    }

    return res.status(200).json({
      sucesso: true,
      dados: utilizadores[0]
    });
  } catch (error) {
    console.error("Erro ao consultar utilizador:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao consultar o utilizador."
    });
  }
}

// POST /utilizadores

export async function criarUtilizador(req, res) {
  try {
    const {
      nome,
      email,
      password,
      tipo_utilizador = "estudante",
      telefone,
      cargo
    } = req.body;

    if (typeof nome !== "string" || !nome.trim() || typeof email !== "string" ||
      !email.trim() || typeof password !== "string" || password.length < 8) {
      return res.status(400).json({
        sucesso: false,
        mensagem:
          "Indica o nome, o email e uma palavra-passe com pelo menos 8 caracteres."
      });
    }

    const emailNormalizado = email.trim().toLowerCase();

    const tiposPermitidos = [
      "admin",
      "gestor",
      "colaborador",
      "estudante"
    ];

    if (!tiposPermitidos.includes(tipo_utilizador)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O tipo de utilizador é inválido."
      });
    }

    const [existentes] = await pool.query(
      "SELECT id_utilizador FROM utilizadores WHERE email = ?",
      [emailNormalizado]
    );

    if (existentes.length > 0) {
      return res.status(409).json({
        sucesso: false,
        mensagem: "Já existe um utilizador com esse email."
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [resultado] = await pool.query(
      `INSERT INTO utilizadores
        (nome, email, password_hash, tipo_utilizador, telefone, cargo)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        nome.trim(),
        emailNormalizado,
        passwordHash,
        tipo_utilizador,
        telefone || null,
        cargo || null
      ]
    );

    return res.status(201).json({
      sucesso: true,
      mensagem: "Utilizador criado com sucesso.",
      dados: {
        id_utilizador: resultado.insertId,
        nome: nome.trim(),
        email: emailNormalizado,
        tipo_utilizador,
        telefone: telefone || null,
        cargo: cargo || null
      }
    });
  } catch (error) {
    console.error("Erro ao criar utilizador:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao criar o utilizador."
    });
  }
}

//PATCH /utilizadores/:id

export async function atualizarUtilizador(req, res) {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O ID do utilizador é inválido."
      });
    }

    const camposPermitidos = [
      "nome",
      "email",
      "password",
      "tipo_utilizador",
      "telefone",
      "foto_perfil",
      "cargo",
      "estado"
    ];

    const dados = req.body;

    if (
      !dados ||
      typeof dados !== "object" ||
      Array.isArray(dados)
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Os dados enviados são inválidos."
      });
    }

    const camposRecebidos = Object.keys(dados);

    if (camposRecebidos.length === 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Indica pelo menos um campo para atualizar."
      });
    }

    const campoInvalido = camposRecebidos.some(
      campo => !camposPermitidos.includes(campo)
    );

    if (campoInvalido) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Foi enviado um campo não permitido."
      });
    }

    const [registos] = await pool.query(
      "SELECT id_utilizador FROM utilizadores WHERE id_utilizador = ?",
      [id]
    );

    if (registos.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Utilizador não encontrado."
      });
    }

    const atualizacoes = {};
    const tiposPermitidos = [
      "admin",
      "gestor",
      "colaborador",
      "estudante"
    ];
    const estadosPermitidos = [
      "ativo",
      "inativo",
      "suspenso"
    ];

    for (const campo of camposRecebidos) {
      const valor = dados[campo];

      if (
        ["nome", "email", "password", "tipo_utilizador", "estado"]
          .includes(campo) &&
        (typeof valor !== "string" || !valor.trim())
      ) {
        return res.status(400).json({
          sucesso: false,
          mensagem: `O campo ${campo} é inválido.`
        });
      }

      if (campo === "nome") {
        atualizacoes.nome = valor.trim();
      }

      if (campo === "email") {
        atualizacoes.email = valor.trim().toLowerCase();
      }

      if (campo === "password") {
        if (valor.length < 8) {
          return res.status(400).json({
            sucesso: false,
            mensagem: "A palavra-passe deve ter pelo menos 8 caracteres."
          });
        }

        atualizacoes.password_hash = await bcrypt.hash(valor, 12);
      }

      if (campo === "tipo_utilizador") {
        if (!tiposPermitidos.includes(valor)) {
          return res.status(400).json({
            sucesso: false,
            mensagem: "O tipo de utilizador é inválido."
          });
        }

        atualizacoes.tipo_utilizador = valor;
      }

      if (campo === "estado") {
        if (!estadosPermitidos.includes(valor)) {
          return res.status(400).json({
            sucesso: false,
            mensagem: "O estado do utilizador é inválido."
          });
        }

        atualizacoes.estado = valor;
      }

      if (campo === "telefone" || campo === "cargo") {
        if (
          valor !== null &&
          typeof valor !== "string"
        ) {
          return res.status(400).json({
            sucesso: false,
            mensagem: `O campo ${campo} deve ser texto ou null.`
          });
        }

        atualizacoes[campo] =
          typeof valor === "string" ? valor.trim() || null : null;
      }

      if (campo === "foto_perfil") {
        if (
          valor !== null &&
          typeof valor !== "string"
        ) {
          return res.status(400).json({
            sucesso: false,
            mensagem: "O campo foto_perfil é inválido."
          });
        }

        atualizacoes.foto_perfil = valor;
      }
    }

    if (atualizacoes.email) {
      const [emails] = await pool.query(
        `SELECT id_utilizador
         FROM utilizadores
         WHERE email = ? AND id_utilizador <> ?`,
        [atualizacoes.email, id]
      );

      if (emails.length > 0) {
        return res.status(409).json({
          sucesso: false,
          mensagem: "Esse email já pertence a outro utilizador."
        });
      }
    }

    const campos = Object.keys(atualizacoes);
    const valores = Object.values(atualizacoes);

    const clausulas = campos.map(
      campo => `\`${campo}\` = ?`
    );

    await pool.query(
      `UPDATE utilizadores
       SET ${clausulas.join(", ")}
       WHERE id_utilizador = ?`,
      [...valores, id]
    );

    return res.status(200).json({
      sucesso: true,
      mensagem: "Utilizador atualizado com sucesso."
    });
  } catch (error) {
    console.error("Erro ao atualizar utilizador:", error.message);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        sucesso: false,
        mensagem: "Já existe um registo com esses dados."
      });
    }

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao atualizar o utilizador."
    });
  }
}

//DELETE /utilizadores/:id

export async function eliminarUtilizador(req, res) {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O ID do utilizador é inválido."
      });
    }

    const [utilizadores] = await pool.query(
      `SELECT id_utilizador, estado
       FROM utilizadores
       WHERE id_utilizador = ?`,
      [id]
    );

    if (utilizadores.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Utilizador não encontrado."
      });
    }

    if (utilizadores[0].estado === "inativo") {
      return res.status(409).json({
        sucesso: false,
        mensagem: "Este utilizador já se encontra inativo."
      });
    }

    await pool.query(
      `UPDATE utilizadores
       SET estado = 'inativo'
       WHERE id_utilizador = ?`,
      [id]
    );

    return res.status(200).json({
      sucesso: true,
      mensagem: "Utilizador desativado com sucesso."
    });

  } catch (error) {
    console.error("Erro ao desativar utilizador:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao desativar o utilizador."
    });
  }
}


// GET /utilizadores/meu-perfil
// Consultar o perfil do utilizador autenticado

export async function obterMeuPerfil(req, res) {
  try {
    const id = Number(req.utilizador.id);

    const [utilizadores] = await pool.query(
      `SELECT
        id_utilizador,
        nome,
        email,
        tipo_utilizador,
        telefone,
        numero_estudante,
        curso,
        foto_perfil,
        cargo,
        estado,
        data_criacao
      FROM utilizadores
      WHERE id_utilizador = ?`,
      [id]
    );

    if (utilizadores.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Perfil não encontrado."
      });
    }

    return res.status(200).json({
      sucesso: true,
      dados: utilizadores[0]
    });

  } catch (error) {
    console.error("Erro ao consultar o próprio perfil:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao consultar o perfil."
    });
  }
}


// PATCH /utilizadores/meu-perfil
// Atualizar os dados pessoais do utilizador autenticado

export async function atualizarMeuPerfil(req, res) {
  try {
    const id = Number(req.utilizador.id);

    const dados = req.body;

    if (
      !dados ||
      typeof dados !== "object" ||
      Array.isArray(dados)
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Os dados enviados são inválidos."
      });
    }

    const camposPermitidos = [
      "nome",
      "email",
      "telefone",
      "numero_estudante",
      "curso"
    ];

    const camposRecebidos = Object.keys(dados);

    if (camposRecebidos.length === 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Indica pelo menos um campo para atualizar."
      });
    }

    const campoInvalido = camposRecebidos.some(
      campo => !camposPermitidos.includes(campo)
    );

    if (campoInvalido) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Só podes alterar nome, email, telefone, número de estudante, curso e fotografia."
      });
    }

    const atualizacoes = {};

    for (const campo of camposRecebidos) {
      const valor = dados[campo];

      if (campo === "nome") {
        if (typeof valor !== "string" || !valor.trim()) {
          return res.status(400).json({
            sucesso: false,
            mensagem: "O nome é obrigatório."
          });
        }

        atualizacoes.nome = valor.trim();
      }

      if (campo === "email") {
        if (
          typeof valor !== "string" ||
          !valor.trim() ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor.trim())
        ) {
          return res.status(400).json({
            sucesso: false,
            mensagem: "Indica um endereço de email válido."
          });
        }

        atualizacoes.email = valor.trim().toLowerCase();
      }

      if (campo === "telefone") {
        if (valor !== null && typeof valor !== "string") {
          return res.status(400).json({
            sucesso: false,
            mensagem: "O telefone deve ser texto ou null."
          });
        }

        atualizacoes.telefone =
          typeof valor === "string" ? valor.trim() || null : null;
      }

      if (campo === "foto_perfil") {
        if (valor !== null && typeof valor !== "string") {
          return res.status(400).json({
            sucesso: false,
            mensagem: "A fotografia de perfil é inválida."
          });
        }

        atualizacoes.foto_perfil =
          typeof valor === "string" ? valor.trim() || null : null;
      }

      if (campo === "numero_estudante") {
  if (valor !== null && typeof valor !== "string") {
    return res.status(400).json({
      sucesso: false,
      mensagem: "O número de estudante deve ser texto ou null."
    });
  }

  const numeroEstudante =
    typeof valor === "string" ? valor.trim() : null;

  if (numeroEstudante && numeroEstudante.length > 12) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "O número de estudante não pode ultrapassar 12 caracteres."
    });
  }

  atualizacoes.numero_estudante = numeroEstudante || null;
}

if (campo === "curso") {
  if (valor !== null && typeof valor !== "string") {
    return res.status(400).json({
      sucesso: false,
      mensagem: "O curso deve ser texto ou null."
    });
  }

  const curso = typeof valor === "string" ? valor.trim() : null;

  if (curso && curso.length > 100) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "O curso não pode ultrapassar 100 caracteres."
    });
  }

  atualizacoes.curso = curso || null;
}
    }

    // Verificar se o novo email já pertence a outro utilizador
    if (atualizacoes.email) {
      const [emails] = await pool.query(
        `SELECT id_utilizador
         FROM utilizadores
         WHERE email = ?
         AND id_utilizador <> ?`,
        [atualizacoes.email, id]
      );

      if (emails.length > 0) {
        return res.status(409).json({
          sucesso: false,
          mensagem: "Esse email já pertence a outro utilizador."
        });
      }
    }

    const campos = Object.keys(atualizacoes);
    const valores = Object.values(atualizacoes);

    const clausulas = campos.map(
      campo => `\`${campo}\` = ?`
    );

    await pool.query(
      `UPDATE utilizadores
       SET ${clausulas.join(", ")}
       WHERE id_utilizador = ?`,
      [...valores, id]
    );

    return res.status(200).json({
      sucesso: true,
      mensagem: "O teu perfil foi atualizado com sucesso."
    });

  } catch (error) {
    console.error("Erro ao atualizar o próprio perfil:", error.message);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        sucesso: false,
        mensagem: "Esse email já pertence a outro utilizador."
      });
    }

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao atualizar o perfil."
    });
  }
}


// PATCH /utilizadores/meu-perfil/palavra-passe
// Alterar a palavra-passe do utilizador autenticado

export async function alterarMinhaPalavraPasse(req, res) {
  try {
    const id = Number(req.utilizador.id);

    const { password_atual, password_nova } = req.body || {};

    // Validar os dados recebidos
    if (
      typeof password_atual !== "string" ||
      !password_atual ||
      typeof password_nova !== "string" ||
      !password_nova
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Indica a palavra-passe atual e a nova palavra-passe."
      });
    }

    // Validar os requisitos da nova palavra-passe
    if (
      password_nova.length < 8 ||
      !/[A-Za-zÀ-ÿ]/.test(password_nova) ||
      !/\d/.test(password_nova)
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A nova palavra-passe deve ter pelo menos 8 caracteres, uma letra e um número."
      });
    }

    // Consultar a palavra-passe atual do próprio utilizador
    const [utilizadores] = await pool.query(
      `SELECT password_hash
       FROM utilizadores
       WHERE id_utilizador = ?`,
      [id]
    );

    if (utilizadores.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Utilizador não encontrado."
      });
    }

    const passwordValida = await bcrypt.compare(
      password_atual,
      utilizadores[0].password_hash
    );

    // Confirmar a palavra-passe atual
    if (!passwordValida) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A palavra-passe atual está incorreta."
      });
    }

    // Impedir que a nova palavra-passe seja igual à anterior
    const igualAnterior = await bcrypt.compare(
      password_nova,
      utilizadores[0].password_hash
    );

    if (igualAnterior) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A nova palavra-passe deve ser diferente da atual."
      });
    }

    // Encriptar a nova palavra-passe
    const novoHash = await bcrypt.hash(password_nova, 12);

    // Atualizar a palavra-passe e invalidar pedidos de recuperação
// dentro de uma única transação
await pool.withTransaction(async (conn) => {

  // Atualizar a palavra-passe
  await conn.query(
    `UPDATE utilizadores
     SET password_hash = ?
     WHERE id_utilizador = ?`,
    [novoHash, id]
  );

  // Invalidar pedidos de recuperação pendentes
  await conn.query(
    `UPDATE recuperacoes_palavra_passe
     SET usado = 1
     WHERE id_utilizador = ? AND usado = 0`,
    [id]
    );

    });

    return res.status(200).json({
      sucesso: true,
      mensagem: "A tua palavra-passe foi alterada com sucesso."
    });

  } catch (error) {
    console.error("Erro ao alterar palavra-passe:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao alterar a palavra-passe."
    });
  }
}


// POST /utilizadores/meu-perfil/foto
// Atualizar a fotografia de perfil do utilizador autenticado

export async function atualizarFotoPerfil(req, res) {
  const id = Number(req.utilizador.id);

  if (!req.file) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "Não foi enviada nenhuma fotografia."
    });
  }

  const caminhoNovo = `/uploads/perfis/${req.file.filename}`;

  try {
    // Consultar a fotografia anterior
    const [utilizadores] = await pool.query(
      `SELECT foto_perfil
       FROM utilizadores
       WHERE id_utilizador = ?`,
      [id]
    );

    if (utilizadores.length === 0) {
      await fs.unlink(req.file.path).catch(() => {});

      return res.status(404).json({
        sucesso: false,
        mensagem: "Utilizador não encontrado."
      });
    }

    const fotoAnterior = utilizadores[0].foto_perfil;

    // Atualizar a fotografia na base de dados
    await pool.query(
      `UPDATE utilizadores
       SET foto_perfil = ?
       WHERE id_utilizador = ?`,
      [caminhoNovo, id]
    );

    // Apagar a fotografia anterior, se tiver sido guardada nesta pasta
    if (
      typeof fotoAnterior === "string" &&
      fotoAnterior.startsWith("/uploads/perfis/")
    ) {
      const nomeAnterior = path.basename(fotoAnterior);
      const caminhoAnterior = path.resolve(
        process.cwd(),
        "uploads",
        "perfis",
        nomeAnterior
      );

      await fs.unlink(caminhoAnterior).catch(error => {
        if (error.code !== "ENOENT") {
          console.error("Erro ao apagar fotografia anterior:", error.message);
        }
      });
    }

    return res.status(200).json({
      sucesso: true,
      mensagem: "A fotografia de perfil foi atualizada com sucesso.",
      dados: {
        foto_perfil: caminhoNovo
      }
    });

  } catch (error) {
    // Se a atualização falhar, remover o novo ficheiro
    await fs.unlink(req.file.path).catch(() => {});

    console.error("Erro ao atualizar fotografia:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao atualizar a fotografia."
    });
  }
}
