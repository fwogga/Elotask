import pool from "../../comunicacao/config/database.js";
import { registrarAlteracao } from "./historicoController.js";

const idValido = (id) => Number.isInteger(Number(id)) && Number(id) > 0;

async function obterEquipa(id, db = pool) {
  const [rows] = await db.query(
    "SELECT id_equipa, nome, descricao, id_criador, data_criacao, estado FROM equipas WHERE id_equipa = ?",
    [id]
  );
  return rows[0] || null;
}

export async function exigirCriador(id, idUtilizador, res, db = pool) {
  const equipa = await obterEquipa(id, db);
  if (!equipa) {
    res.status(404).json({ sucesso: false, mensagem: "Equipa não encontrada." });
    return null;
  }
  // ALTERAÇÃO: a autorização é feita previamente por autorizarRecurso nas rotas.
  // Esta função limita-se a obter a equipa para as validações de negócio.
  return equipa;
}

export async function listarEquipas(req, res) {
  try {
    const [equipas] = await pool.query(`
      SELECT e.id_equipa, e.nome, e.descricao, e.id_criador, e.data_criacao, e.estado,
             u.nome AS nome_criador,
             EXISTS(SELECT 1 FROM membros_equipa me WHERE me.id_equipa=e.id_equipa AND me.id_utilizador=? AND me.estado='ativo') AS sou_membro
      FROM equipas e LEFT JOIN utilizadores u ON u.id_utilizador=e.id_criador
      WHERE e.estado='ativa'
        AND (? = 'admin' OR e.id_criador = ? OR EXISTS (
          SELECT 1 FROM membros_equipa me
          WHERE me.id_equipa = e.id_equipa AND me.id_utilizador = ? AND me.estado = 'ativo'
        ))
      ORDER BY e.data_criacao DESC`, [req.utilizador.id, req.utilizador.perfil, req.utilizador.id, req.utilizador.id]);
    return res.status(200).json({ sucesso: true, total: equipas.length, equipas });
  } catch (error) {
    console.error("Erro ao listar equipas:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao consultar as equipas." });
  }
}

export async function criarEquipa(req, res) {
  try {
    const { nome, descricao } = req.body;
    if (typeof nome !== "string" || !nome.trim()) {
      return res.status(400).json({ sucesso: false, mensagem: "O nome da equipa é obrigatório." });
    }
    if (nome.trim().length > 100) {
      return res.status(400).json({ sucesso: false, mensagem: "O nome não pode exceder 100 caracteres." });
    }
    if (descricao != null && typeof descricao !== "string") {
      return res.status(400).json({ sucesso: false, mensagem: "A descrição deve ser texto." });
    }

    const idCriador = req.utilizador.id;
    const equipa = await pool.withTransaction(async (conn) => {
      const [resultado] = await conn.query(
        "INSERT INTO equipas (nome, descricao, id_criador, estado) VALUES (?, ?, ?, 'ativa')",
        [nome.trim(), descricao?.trim() || null, idCriador]
      );
      await conn.query(
        "INSERT INTO membros_equipa (id_equipa, id_utilizador, funcao, estado) VALUES (?, ?, 'Criador', 'ativo')",
        [resultado.insertId, idCriador]
      );
      return { id_equipa: resultado.insertId, nome: nome.trim(), descricao: descricao?.trim() || null, id_criador: idCriador, estado: "ativa" };
    });
    await registrarAlteracao({ id_utilizador: idCriador, tipo_alteracao: "criacao_equipa", descricao: `Criou a equipa "${nome.trim()}".` });
    return res.status(201).json({ sucesso: true, mensagem: "Equipa criada com sucesso.", equipa });
  } catch (error) {
    console.error("Erro ao criar equipa:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao criar a equipa." });
  }
}

export async function atualizarEquipa(req, res) {
  try {
    const { id } = req.params;
    const { nome, descricao } = req.body;
    if (!idValido(id)) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa inválido." });
    }
    if (typeof nome !== "string" || !nome.trim() || nome.trim().length > 100) {
      return res.status(400).json({ sucesso: false, mensagem: "Indica um nome válido (máximo 100 caracteres)." });
    }
    if (descricao != null && typeof descricao !== "string") {
      return res.status(400).json({ sucesso: false, mensagem: "A descrição deve ser texto." });
    }
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    if (equipa.estado !== "ativa") {
      return res.status(409).json({ sucesso: false, mensagem: "Não é possível editar uma equipa inativa." });
    }
    await pool.query("UPDATE equipas SET nome=?, descricao=? WHERE id_equipa=?", [nome.trim(), descricao?.trim() || null, id]);
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: "atualizacao_equipa", descricao: `Atualizou a equipa "${nome.trim()}" (ID: ${id}).` });
    return res.status(200).json({ sucesso: true, mensagem: "Equipa atualizada com sucesso." });
  } catch (error) {
    console.error("Erro ao atualizar equipa:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao atualizar a equipa." });
  }
}

export async function eliminarEquipa(req, res) {
  try {
    const { id } = req.params;
    if (!idValido(id)) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa inválido." });
    }
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    if (equipa.estado !== "ativa") {
      return res.status(409).json({ sucesso: false, mensagem: "A equipa já se encontra inativa." });
    }
    await pool.query("UPDATE equipas SET estado='inativa' WHERE id_equipa=?", [id]);
    await pool.query("UPDATE convites SET estado='cancelado', data_resposta=NOW() WHERE id_equipa=? AND estado='pendente'", [id]);
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: "eliminacao_equipa", descricao: `Desativou a equipa ${id}.` });
    return res.status(200).json({ sucesso: true, mensagem: "Equipa desativada com sucesso." });
  } catch (error) {
    console.error("Erro ao desativar equipa:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao desativar a equipa." });
  }
}

export async function listarEquipasInativas(req, res) {
  try {
    const [equipas] = await pool.query(
      `SELECT id_equipa, nome, descricao, id_criador, data_criacao, estado
       FROM equipas
       WHERE estado = 'inativa'
         AND (? = 'admin' OR id_criador = ?)
       ORDER BY data_criacao DESC`,
      [req.utilizador.perfil, req.utilizador.id]
    );
    return res.status(200).json({ sucesso: true, total: equipas.length, equipas });
  } catch (error) {
    console.error("Erro ao listar equipas inativas:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao consultar equipas inativas." });
  }
}

export async function reativarEquipa(req, res) {
  try {
    const { id } = req.params;
    if (!idValido(id)) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa inválido." });
    }
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    if (equipa.estado !== "inativa") {
      return res.status(409).json({ sucesso: false, mensagem: "A equipa já se encontra ativa." });
    }
    await pool.query("UPDATE equipas SET estado='ativa' WHERE id_equipa=?", [id]);
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: "reativacao_equipa", descricao: `Reativou a equipa ${id}.` });
    return res.status(200).json({ sucesso: true, mensagem: "Equipa reativada com sucesso." });
  } catch (error) {
    console.error("Erro ao reativar equipa:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao reativar a equipa." });
  }
}

export { obterEquipa };