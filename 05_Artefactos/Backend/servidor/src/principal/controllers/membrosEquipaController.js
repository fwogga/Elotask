import pool from "../../comunicacao/config/database.js";
import { registrarAlteracao } from "./historicoController.js";
import { exigirCriador } from "./equipasController.js";

const idValido = (id) => Number.isInteger(Number(id)) && Number(id) > 0;

export async function adicionarMembroEquipa(req, res) {
  try {
    const { id } = req.params;
    const { id_utilizador, funcao, responsavel = false } = req.body;
    if (!idValido(id) || !idValido(id_utilizador)) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa ou do utilizador inválido." });
    }
    if (typeof responsavel !== "boolean") {
      return res.status(400).json({ sucesso: false, mensagem: "O campo responsavel deve ser booleano." });
    }
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    if (equipa.estado !== "ativa") {
      return res.status(409).json({ sucesso: false, mensagem: "A equipa está inativa." });
    }
    const [users] = await pool.query("SELECT id_utilizador FROM utilizadores WHERE id_utilizador=? AND estado='ativo'", [id_utilizador]);
    if (!users.length) {
      return res.status(404).json({ sucesso: false, mensagem: "Utilizador não encontrado ou inativo." });
    }
    const [rows] = await pool.query("SELECT estado FROM membros_equipa WHERE id_equipa=? AND id_utilizador=?", [id, id_utilizador]);
    if (rows[0]?.estado === "ativo") {
      return res.status(409).json({ sucesso: false, mensagem: "Este utilizador já pertence à equipa." });
    }
    if (rows.length) {
      await pool.query("UPDATE membros_equipa SET estado='ativo', funcao=?, responsavel=? WHERE id_equipa=? AND id_utilizador=?", [funcao || null, responsavel ? 1 : 0, id, id_utilizador]);
    } else {
      await pool.query("INSERT INTO membros_equipa (id_equipa,id_utilizador,funcao,estado,responsavel) VALUES (?,?,?,'ativo',?)", [id, id_utilizador, funcao || null, responsavel ? 1 : 0]);
    }
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: "adicao_membro_equipa", descricao: `Adicionou o utilizador ${id_utilizador} à equipa ${id}.` });
    return res.status(rows.length ? 200 : 201).json({ sucesso: true, mensagem: rows.length ? "Membro reativado na equipa." : "Membro adicionado à equipa com sucesso." });
  } catch (error) {
    console.error("Erro ao adicionar membro:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao adicionar membro à equipa." });
  }
}

export async function listarMembrosEquipa(req, res) {
  try {
    const { id } = req.params;
    if (!idValido(id)) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa inválido." });
    }
    const [equipas] = await pool.query("SELECT id_equipa,nome FROM equipas WHERE id_equipa=? AND estado='ativa'", [id]);
    if (!equipas.length) {
      return res.status(404).json({ sucesso: false, mensagem: "Equipa não encontrada ou inativa." });
    }
    const [membros] = await pool.query(`SELECT u.id_utilizador,u.nome,u.email,u.foto_perfil,me.funcao,me.responsavel,me.data_entrada
      FROM membros_equipa me INNER JOIN utilizadores u ON u.id_utilizador=me.id_utilizador
      WHERE me.id_equipa=? AND me.estado='ativo' AND u.estado='ativo' ORDER BY u.nome`, [id]);
    return res.status(200).json({ sucesso: true, equipa: equipas[0], total_membros: membros.length, membros });
  } catch (error) {
    console.error("Erro ao listar membros:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao listar membros da equipa." });
  }
}

export async function removerMembroEquipa(req, res) {
  try {
    const { id, id_utilizador } = req.params;
    if (!idValido(id) || !idValido(id_utilizador)) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa ou do utilizador inválido." });
    }
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    if (Number(equipa.id_criador) === Number(id_utilizador)) {
      return res.status(409).json({ sucesso: false, mensagem: "O criador não pode ser removido da própria equipa." });
    }
    const [result] = await pool.query("UPDATE membros_equipa SET estado='inativo' WHERE id_equipa=? AND id_utilizador=? AND estado='ativo'", [id, id_utilizador]);
    if (!result.affectedRows) {
      return res.status(404).json({ sucesso: false, mensagem: "Membro não encontrado nesta equipa ou já removido." });
    }
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: "remocao_membro_equipa", descricao: `Removeu o utilizador ${id_utilizador} da equipa ${id}.` });
    return res.status(200).json({ sucesso: true, mensagem: "Membro removido da equipa com sucesso." });
  } catch (error) {
    console.error("Erro ao remover membro:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao remover membro da equipa." });
  }
}

export async function reativarMembroEquipa(req, res) {
  try {
    const { id, id_utilizador } = req.params;
    if (!idValido(id) || !idValido(id_utilizador)) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa ou do utilizador inválido." });
    }
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    if (equipa.estado !== "ativa") {
      return res.status(409).json({ sucesso: false, mensagem: "A equipa está inativa." });
    }
    const [result] = await pool.query("UPDATE membros_equipa SET estado='ativo' WHERE id_equipa=? AND id_utilizador=? AND estado='inativo'", [id, id_utilizador]);
    if (!result.affectedRows) {
      return res.status(404).json({ sucesso: false, mensagem: "Associação inativa não encontrada." });
    }
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: "reativacao_membro_equipa", descricao: `Reativou o utilizador ${id_utilizador} na equipa ${id}.` });
    return res.status(200).json({ sucesso: true, mensagem: "Membro reativado na equipa com sucesso." });
  } catch (error) {
    console.error("Erro ao reativar membro:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao reativar membro." });
  }
}

export async function listarMembrosInativosEquipa(req, res) {
  try {
    const { id } = req.params;
    if (!idValido(id)) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa inválido." });
    }
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    const [membros] = await pool.query(`SELECT u.id_utilizador,u.nome,u.email,me.funcao,me.responsavel,me.data_entrada
      FROM membros_equipa me INNER JOIN utilizadores u ON u.id_utilizador=me.id_utilizador
      WHERE me.id_equipa=? AND me.estado='inativo' ORDER BY u.nome`, [id]);
    return res.status(200).json({ sucesso: true, equipa: { id_equipa: equipa.id_equipa, nome: equipa.nome }, total_membros_inativos: membros.length, membros });
  } catch (error) {
    console.error("Erro ao listar membros inativos:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao listar membros inativos." });
  }
}

export async function atualizarFuncaoMembro(req, res) {
  try {
    const { id, id_utilizador } = req.params;
    const { funcao, responsavel } = req.body;
    if (!idValido(id) || !idValido(id_utilizador)) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa ou do utilizador inválido." });
    }
    if (responsavel !== undefined && typeof responsavel !== "boolean") {
      return res.status(400).json({ sucesso: false, mensagem: "O campo responsavel deve ser booleano." });
    }
    if (funcao != null && (typeof funcao !== "string" || funcao.length > 50)) {
      return res.status(400).json({ sucesso: false, mensagem: "A função deve ser texto até 50 caracteres." });
    }
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    const [result] = await pool.query("UPDATE membros_equipa SET funcao=?, responsavel=COALESCE(?, responsavel) WHERE id_equipa=? AND id_utilizador=? AND estado='ativo'", [funcao?.trim() || null, responsavel === undefined ? null : (responsavel ? 1 : 0), id, id_utilizador]);
    if (!result.affectedRows) {
      return res.status(404).json({ sucesso: false, mensagem: "Membro não encontrado nesta equipa." });
    }
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: "atualizacao_funcao_membro", descricao: `Atualizou a função do utilizador ${id_utilizador} na equipa ${id}.` });
    return res.status(200).json({ sucesso: true, mensagem: "Função do membro atualizada com sucesso." });
  } catch (error) {
    console.error("Erro ao atualizar função:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao atualizar a função do membro." });
  }
}