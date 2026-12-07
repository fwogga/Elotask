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
      return res.status(401).json({
        sucesso: false,
        mensagem: "É necessário realizar a autenticação."
      });
    }

    const idRecurso = tipoRecurso === "equipa"
      ? (req.params.id_equipa ?? req.params.id)
      : (req.params.id_projeto ?? req.params.id);

    if (!idRecurso || !Number.isInteger(Number(idRecurso)) || Number(idRecurso) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Identificador do recurso inválido."
      });
    }

    if (!['equipa', 'projeto'].includes(tipoRecurso) || !['consultar', 'gerir'].includes(acao)) {
      return res.status(500).json({
        sucesso: false,
        mensagem: "Configuração de autorização inválida."
      });
    }

    try {
      if (req.utilizador.perfil === "admin") {
        return next();
      }

      const configuracao = tipoRecurso === "equipa"
        ? {
            tabela: "equipas",
            colunaId: "id_equipa",
            tabelaMembros: "membros_equipa",
            colunaRecurso: "id_equipa"
          }
        : {
            tabela: "projetos",
            colunaId: "id_projeto",
            tabelaMembros: "projeto_membros",
            colunaRecurso: "id_projeto"
          };

      const [recursos] = await pool.query(
        `SELECT ${configuracao.colunaId} AS id, id_criador
         FROM ${configuracao.tabela}
         WHERE ${configuracao.colunaId} = ?
         LIMIT 1`,
        [idRecurso]
      );

      if (!recursos.length) {
        return res.status(404).json({
          sucesso: false,
          mensagem: "Recurso não encontrado."
        });
      }

      if (Number(recursos[0].id_criador) === Number(req.utilizador.id)) {
        return next();
      }

      const [associacoes] = await pool.query(
        `SELECT responsavel
         FROM ${configuracao.tabelaMembros}
         WHERE ${configuracao.colunaRecurso} = ?
           AND id_utilizador = ?
           AND estado = 'ativo'
         LIMIT 1`,
        [idRecurso, req.utilizador.id]
      );

      const eMembro = associacoes.length > 0;
      const eResponsavel = eMembro && Number(associacoes[0].responsavel) === 1;

      if (acao === "consultar" && eMembro) {
        return next();
      }

      if (acao === "gerir" && req.utilizador.perfil === "gestor" && eResponsavel) {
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
      return res.status(500).json({
        sucesso: false,
        mensagem: "Erro ao verificar as permissões do recurso."
      });
    }
  };
}
