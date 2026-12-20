import pool from "../../comunicacao/config/database.js";
import { exigirCriador } from "./equipasController.js";
import { registrarAlteracao } from "./historicoController.js";
import notificacaoService from "../../comunicacao/services/notificacaoservice.js";

const idValido = (id) => Number.isInteger(Number(id)) && Number(id) > 0;

export async function enviarConvite(req, res) {
  try {
    const { id } = req.params;
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!idValido(id)) return res.status(400).json({ sucesso: false, mensagem: "ID da equipa inválido." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) return res.status(400).json({ sucesso: false, mensagem: "Indica um endereço de email válido." });
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    if (equipa.estado !== "ativa") return res.status(409).json({ sucesso: false, mensagem: "Não é possível convidar pessoas para uma equipa inativa." });

    const [users] = await pool.query("SELECT id_utilizador,nome,email,estado FROM utilizadores WHERE LOWER(email)=? LIMIT 1", [email]);
    const convidado = users[0] || null;
    if (convidado && convidado.estado !== "ativo") return res.status(409).json({ sucesso: false, mensagem: "Este utilizador não tem uma conta ativa." });
    if (convidado) {
      const [membros] = await pool.query("SELECT 1 FROM membros_equipa WHERE id_equipa=? AND id_utilizador=? AND estado='ativo'", [id, convidado.id_utilizador]);
      if (membros.length) return res.status(409).json({ sucesso: false, mensagem: "Esta pessoa já pertence à equipa." });
    }
    const [pendentes] = await pool.query("SELECT id_convite FROM convites WHERE id_equipa=? AND LOWER(email)=? AND estado='pendente'", [id, email]);
    if (pendentes.length) return res.status(409).json({ sucesso: false, mensagem: "Esta pessoa já tem um convite pendente." });

    const [result] = await pool.query("INSERT INTO convites (id_equipa,id_convidante,email,id_convidado,estado) VALUES (?,?,?,?, 'pendente')", [id, req.utilizador.id, email, convidado?.id_utilizador || null]);
    if (convidado) {
      await notificacaoService.criar({
        idUtilizador: convidado.id_utilizador,
        tipo: "convite",
        titulo: "Novo convite para equipa",
        mensagem: `Foste convidado(a) para a equipa ${equipa.nome}.`,
        entidadeTipo: "equipa",
        entidadeId: Number(id)
      });
    }
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: "convite_equipa", descricao: `Enviou um convite para ${email} integrar a equipa "${equipa.nome}".` });
    return res.status(201).json({ sucesso: true, mensagem: "Convite enviado com sucesso.", convite: { id_convite: result.insertId, id_equipa: Number(id), nome_equipa: equipa.nome, email, estado: "pendente" } });
  } catch (error) {
    console.error("Erro ao enviar convite:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao enviar o convite." });
  }
}

export async function listarConvitesEquipa(req, res) {
  try {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ sucesso: false, mensagem: "ID da equipa inválido." });
    const equipa = await exigirCriador(id, req.utilizador.id, res);
    if (!equipa) return;
    const [convites] = await pool.query(`SELECT c.id_convite,c.id_equipa,c.id_convidante,c.email,c.estado,c.data_criacao,c.data_resposta,
      u.nome AS nome_convidado,uc.nome AS nome_convidante
      FROM convites c LEFT JOIN utilizadores u ON u.id_utilizador=c.id_convidado
      LEFT JOIN utilizadores uc ON uc.id_utilizador=c.id_convidante
      WHERE c.id_equipa=? ORDER BY c.data_criacao DESC`, [id]);
    return res.status(200).json({ sucesso: true, total: convites.length, convites });
  } catch (error) {
    console.error("Erro ao listar convites da equipa:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao consultar os convites." });
  }
}

export async function listarConvitesRecebidos(req, res) {
  try {
    const [convites] = await pool.query(`SELECT c.id_convite,c.id_equipa,e.nome AS nome_equipa,
      uc.nome AS nome_convidante,c.email,c.estado,c.data_criacao
      FROM convites c INNER JOIN equipas e ON e.id_equipa=c.id_equipa
      LEFT JOIN utilizadores uc ON uc.id_utilizador=c.id_convidante
      WHERE c.estado='pendente' AND e.estado='ativa'
        AND (c.id_convidado=? OR (c.id_convidado IS NULL AND LOWER(c.email)=LOWER(?)))
      ORDER BY c.data_criacao DESC`, [req.utilizador.id, req.utilizador.email]);
    return res.status(200).json({ sucesso: true, total: convites.length, convites });
  } catch (error) {
    console.error("Erro ao listar convites recebidos:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao consultar os convites recebidos." });
  }
}

export async function responderConvite(req, res) {
  try {
    const { id } = req.params;
    const { estado } = req.body;
    if (!idValido(id)) return res.status(400).json({ sucesso: false, mensagem: "ID do convite inválido." });
    if (!['aceite', 'recusado'].includes(estado)) return res.status(400).json({ sucesso: false, mensagem: "O estado deve ser 'aceite' ou 'recusado'." });
    const convite = await pool.withTransaction(async (conn) => {
      const [rows] = await conn.query(`SELECT c.*,e.estado AS estado_equipa FROM convites c
        INNER JOIN equipas e ON e.id_equipa=c.id_equipa WHERE c.id_convite=? AND c.estado='pendente'
        AND (c.id_convidado=? OR (c.id_convidado IS NULL AND LOWER(c.email)=LOWER(?))) FOR UPDATE`, [id, req.utilizador.id, req.utilizador.email]);
      if (!rows.length) return null;
      const c = rows[0];
      if (estado === 'aceite') {
        if (c.estado_equipa !== 'ativa') throw new Error('EQUIPA_INATIVA');
        const [existente] = await conn.query("SELECT estado FROM membros_equipa WHERE id_equipa=? AND id_utilizador=?", [c.id_equipa, req.utilizador.id]);
        if (existente.length) {
          await conn.query("UPDATE membros_equipa SET estado='ativo' WHERE id_equipa=? AND id_utilizador=?", [c.id_equipa, req.utilizador.id]);
        } else {
          await conn.query("INSERT INTO membros_equipa (id_equipa,id_utilizador,funcao,estado) VALUES (?,?, 'Membro','ativo')", [c.id_equipa, req.utilizador.id]);
        }
      }
      await conn.query("UPDATE convites SET estado=?, id_convidado=?, data_resposta=NOW() WHERE id_convite=?", [estado, req.utilizador.id, id]);
      return c;
    });
    if (!convite) return res.status(404).json({ sucesso: false, mensagem: "Convite não encontrado ou já respondido." });
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: estado === 'aceite' ? 'aceitacao_convite_equipa' : 'recusa_convite_equipa', descricao: `${estado === 'aceite' ? 'Aceitou' : 'Recusou'} o convite para a equipa ${convite.id_equipa}.` });
    return res.status(200).json({ sucesso: true, mensagem: estado === 'aceite' ? "Convite aceite. Já pertences à equipa." : "Convite recusado." });
  } catch (error) {
    if (error.message === 'EQUIPA_INATIVA') return res.status(409).json({ sucesso: false, mensagem: "Esta equipa está inativa e o convite já não pode ser aceite." });
    console.error("Erro ao responder ao convite:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao responder ao convite." });
  }
}

export async function cancelarConvite(req, res) {
  try {
    const { id } = req.params;
    if (!idValido(id)) return res.status(400).json({ sucesso: false, mensagem: "ID do convite inválido." });
    const [rows] = await pool.query("SELECT id_equipa FROM convites WHERE id_convite=? AND estado='pendente'", [id]);
    if (!rows.length) return res.status(404).json({ sucesso: false, mensagem: "Convite pendente não encontrado." });
    const equipa = await exigirCriador(rows[0].id_equipa, req.utilizador.id, res);
    if (!equipa) return;
    await pool.query("UPDATE convites SET estado='cancelado',data_resposta=NOW() WHERE id_convite=? AND estado='pendente'", [id]);
    await registrarAlteracao({ id_utilizador: req.utilizador.id, tipo_alteracao: "cancelamento_convite_equipa", descricao: `Cancelou o convite ${id} da equipa ${equipa.nome}.` });
    return res.status(200).json({ sucesso: true, mensagem: "Convite cancelado com sucesso." });
  } catch (error) {
    console.error("Erro ao cancelar convite:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro interno ao cancelar o convite." });
  }
}
