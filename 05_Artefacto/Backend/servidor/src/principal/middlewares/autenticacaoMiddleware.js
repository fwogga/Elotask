import { identificarUtilizador } from "../../comunicacao/middleware/auth.js";
import pool from "../../comunicacao/config/database.js";

// Verifica o token e guarda os dados do utilizador autenticado no pedido.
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

// ALTERAÇÃO: o perfil gestor mantém-se, mas a sua autorização é contextual.
// Num projeto, o gestor é o criador desse projeto.
// Numa equipa, o gestor é o criador dessa equipa.
// Nas rotas antigas de turnos/ausências, mantém-se a regra anterior.
async function eGestor(req) {
  const idUtilizador = req.utilizador.id;
  const baseUrl = req.baseUrl || "";

  // ALTERAÇÃO: reconhece as rotas mesmo quando estão montadas com o prefixo /api.
  const rotaProjetos = baseUrl.endsWith("/projetos");
  const rotaEquipas = baseUrl.endsWith("/equipas");

  // ALTERAÇÃO: as rotas de tarefas/checklists/responsáveis também recebem id_projeto.
  // O criador do projeto pode geri-las mesmo que a rota esteja montada noutro router.
  const idProjeto = req.params.id_projeto;

  if (idProjeto !== undefined) {
    const [projetos] = await pool.query(
      `SELECT 1
       FROM projetos
       WHERE id_projeto = ?
         AND id_criador = ?
       LIMIT 1`,
      [idProjeto, idUtilizador]
    );

    return projetos.length > 0;
  }

  if (rotaProjetos) {
    const id = req.params.id_projeto ?? req.params.id;

    if (!id) {
      return false;
    }

    const [projetos] = await pool.query(
      `SELECT 1
       FROM projetos
       WHERE id_projeto = ?
         AND id_criador = ?
       LIMIT 1`,
      [id, idUtilizador]
    );

    return projetos.length > 0;
  }

  if (rotaEquipas) {
    const id = req.params.id_equipa ?? req.params.id;

    if (!id) {
      return false;
    }

    const [equipas] = await pool.query(
      `SELECT 1
       FROM equipas
       WHERE id_equipa = ?
         AND id_criador = ?
       LIMIT 1`,
      [id, idUtilizador]
    );

    return equipas.length > 0;
  }

  // Mantém a regra existente para funcionalidades antigas que ainda usam gestor.
  const [equipasCriadas] = await pool.query(
    "SELECT 1 FROM equipas WHERE id_criador = ? LIMIT 1",
    [idUtilizador]
  );

  return equipasCriadas.length > 0;
}

// ALTERAÇÃO: valida cada perfil separadamente.
// - admin: acesso global apenas quando a rota o permite explicitamente;
// - gestor: acesso quando é responsável pelo recurso em causa;
// - colaborador: acesso apenas às rotas que o incluem explicitamente.
export function autorizarPerfil(...perfisPermitidos) {
  return async (req, res, next) => {
    if (!req.utilizador) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "É necessário realizar a autenticação."
      });
    }

    const perfilAtual = req.utilizador.perfil;

    try {
      // ALTERAÇÃO: o administrador é verificado antes da regra contextual de gestor.
      if (perfilAtual === "admin" && perfisPermitidos.includes("admin")) {
        return next();
      }

      // ALTERAÇÃO: gestor e colaborador que criou o recurso podem geri-lo.
      // O perfil global mantém-se; a autorização é concedida pela propriedade do recurso.
      if (
        ["gestor", "colaborador"].includes(perfilAtual) &&
        perfisPermitidos.includes("gestor")
      ) {
        const autorizado = await eGestor(req);

        if (autorizado) {
          return next();
        }
      }

      // ALTERAÇÃO: um colaborador comum só passa quando a rota o permite explicitamente.
      if (perfilAtual === "colaborador" && perfisPermitidos.includes("colaborador")) {
        return next();
      }
    } catch (error) {
      return res.status(500).json({
        sucesso: false,
        mensagem: "Erro ao verificar as permissões."
      });
    }

    return res.status(403).json({
      sucesso: false,
      mensagem: perfisPermitidos.includes("gestor")
        ? "Não tens permissões para gerir este projeto ou grupo."
        : "Não tens permissões para realizar esta operação."
    });
  };
}
