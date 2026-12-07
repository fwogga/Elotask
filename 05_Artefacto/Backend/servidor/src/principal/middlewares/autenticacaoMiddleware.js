import { identificarUtilizador } from "../../comunicacao/middleware/auth.js";
import pool from "../../comunicacao/config/database.js";

// Autentica o pedido e disponibiliza os dados do utilizador aos restantes middlewares.
export async function autenticarToken(req, res, next) {
  try {
    const cabecalho = req.headers.authorization || "";
    const utilizador = await identificarUtilizador({
      token: cabecalho.startsWith("Bearer ") ? cabecalho.slice(7).trim() : null,
      devUserId: req.headers["x-user-id"]
    });

    req.utilizador = {
      id: utilizador.id,
      perfil: utilizador.tipo,
      nome: utilizador.nome,
      email: utilizador.email
    };

    return next();
  } catch (error) {
    return res.status(401).json({
      sucesso: false,
      mensagem: error.message || "Token inválido ou expirado."
    });
  }
}

// ALTERAÇÃO: verifica apenas o perfil global. Não consulta recursos nem URLs.
export function autorizarPerfil(...perfisPermitidos) {
  return (req, res, next) => {
    if (!req.utilizador) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "É necessário realizar a autenticação."
      });
    }

    if (!perfisPermitidos.includes(req.utilizador.perfil)) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "O teu perfil não tem permissão para realizar esta operação."
      });
    }

    return next();
  };
}

// ALTERAÇÃO: verifica permissões sobre uma equipa ou projeto específico.
// Consulta: administrador, criador ou membro ativo.
// Gestão: administrador, criador ou gestor explicitamente designado responsável.
export function autorizarRecurso(tipoRecurso, acao = "consultar") {
  return async (req, res, next) => {
    if (!req.utilizador) {
      return res.status(401).json({ sucesso: false, mensagem: "É necessário realizar a autenticação." });
    }

    if (!['equipa', 'projeto'].includes(tipoRecurso) || !['consultar', 'gerir'].includes(acao)) {
      return res.status(500).json({ sucesso: false, mensagem: "Configuração de autorização inválida." });
    }

    const idRecurso = req.params.id_equipa ?? req.params.id_projeto ?? req.params.id;
    if (!idRecurso || !Number.isInteger(Number(idRecurso)) || Number(idRecurso) <= 0) {
      return res.status(400).json({ sucesso: false, mensagem: "Identificador do recurso inválido." });
    }

    return verificarPermissaoRecurso({ tipoRecurso, acao, idRecurso, utilizador: req.utilizador, res, next });
  };
}

// ALTERAÇÃO: função partilhada para verificar permissões sem duplicar regras.
async function verificarPermissaoRecurso({ tipoRecurso, acao, idRecurso, utilizador, res, next }) {
  try {
    if (utilizador.perfil === "admin") {
      return next();
    }

    const cfg = tipoRecurso === "equipa"
      ? { tabela: "equipas", colunaId: "id_equipa", membros: "membros_equipa", colunaRecurso: "id_equipa" }
      : { tabela: "projetos", colunaId: "id_projeto", membros: "projeto_membros", colunaRecurso: "id_projeto" };

    const [recursos] = await pool.query(
      `SELECT ${cfg.colunaId} AS id, id_criador FROM ${cfg.tabela} WHERE ${cfg.colunaId} = ? LIMIT 1`,
      [idRecurso]
    );

    if (!recursos.length) {
      return res.status(404).json({ sucesso: false, mensagem: "Recurso não encontrado." });
    }

    if (Number(recursos[0].id_criador) === Number(utilizador.id)) {
      return next();
    }

    const [membros] = await pool.query(
      `SELECT responsavel FROM ${cfg.membros}
       WHERE ${cfg.colunaRecurso} = ? AND id_utilizador = ? AND estado = 'ativo' LIMIT 1`,
      [idRecurso, utilizador.id]
    );

    const eMembro = membros.length > 0;
    const eResponsavel = eMembro && Number(membros[0].responsavel) === 1;

    if (acao === "consultar" && eMembro) {
      return next();
    }

    if (acao === "gerir" && utilizador.perfil === "gestor" && eResponsavel) {
      return next();
    }

    return res.status(403).json({
      sucesso: false,
      mensagem: acao === "gerir"
        ? "Só o administrador, o criador ou o gestor expressamente responsável pode gerir este recurso."
        : "Só os membros do recurso podem consultar esta informação."
    });
  } catch (error) {
    console.error("Erro ao verificar autorização do recurso:", error);
    return res.status(500).json({ sucesso: false, mensagem: "Erro ao verificar as permissões do recurso." });
  }
}

// ALTERAÇÃO: protege operações identificadas pelo ID de um convite,
// verificando a permissão de gestão sobre a equipa a que pertence.
export function autorizarConvite(acao = "gerir") {
  return async (req, res, next) => {
    const idConvite = req.params.id;
    if (!idConvite || !Number.isInteger(Number(idConvite)) || Number(idConvite) <= 0) {
      return res.status(400).json({ sucesso: false, mensagem: "Identificador do convite inválido." });
    }

    try {
      const [convites] = await pool.query(
        "SELECT id_equipa FROM convites WHERE id_convite = ? LIMIT 1",
        [idConvite]
      );
      if (!convites.length) {
        return res.status(404).json({ sucesso: false, mensagem: "Convite não encontrado." });
      }

      req.idEquipaConvite = convites[0].id_equipa;
      return verificarPermissaoRecurso({
        tipoRecurso: "equipa",
        acao,
        idRecurso: convites[0].id_equipa,
        utilizador: req.utilizador,
        res,
        next
      });
    } catch (error) {
      console.error("Erro ao verificar autorização do convite:", error);
      return res.status(500).json({ sucesso: false, mensagem: "Erro ao verificar as permissões do convite." });
    }
  };
}

// ALTERAÇÃO: ao criar projeto associado a uma equipa, aplica as mesmas
// regras de gestão dessa equipa antes de chegar ao controller.
export function autorizarEquipaAssociada() {
  return async (req, res, next) => {
    const idEquipa = req.body?.id_equipa;
    if (idEquipa === undefined || idEquipa === null || idEquipa === "") {
      return next();
    }
    if (!Number.isInteger(Number(idEquipa)) || Number(idEquipa) <= 0) {
      return res.status(400).json({ sucesso: false, mensagem: "ID da equipa inválido." });
    }
    return verificarPermissaoRecurso({
      tipoRecurso: "equipa",
      acao: "gerir",
      idRecurso: idEquipa,
      utilizador: req.utilizador,
      res,
      next
    });
  };
}