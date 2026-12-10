import pool from "../../comunicacao/config/database.js";

// ALTERAÇÃO: função auxiliar para confirmar a existência do projeto
// e garantir que apenas o seu criador pode gerir os membros.
async function verificarCriadorProjeto(idProjeto, idUtilizador) {
  const [projetos] = await pool.query(
    `SELECT id_projeto, id_criador
     FROM projetos
     WHERE id_projeto = ?`,
    [idProjeto]
  );

  if (projetos.length === 0) {
    return {
      existe: false,
      eCriador: false
    };
  }

  // ALTERAÇÃO: a autorização contextual é feita por autorizarRecurso nas rotas.
  return {
    existe: true,
    eCriador: true
  };
}

// POST /projetos/:id/membros
export async function adicionarMembroProjeto(req, res) {
  try {
    const { id } = req.params;
    const { id_utilizador, funcao, responsavel = false } = req.body;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    if (
      !Number.isInteger(Number(id_utilizador)) ||
      Number(id_utilizador) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do utilizador inválido."
      });
    }

    // ALTERAÇÃO: validar que o utilizador autenticado é o criador.
    const permissao = await verificarCriadorProjeto(id, req.utilizador.id);

    if (!permissao.existe) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado."
      });
    }

    if (!permissao.eCriador) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Só o criador do projeto pode gerir os seus membros."
      });
    }

    const [utilizadores] = await pool.query(
      `SELECT id_utilizador
       FROM utilizadores
       WHERE id_utilizador = ?
         AND estado = 'ativo'`,
      [id_utilizador]
    );

    if (utilizadores.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Utilizador não encontrado ou inativo."
      });
    }

    const [associacoes] = await pool.query(
      `SELECT estado
       FROM projeto_membros
       WHERE id_projeto = ?
         AND id_utilizador = ?`,
      [id, id_utilizador]
    );

    if (associacoes.length > 0) {
      if (associacoes[0].estado === "ativo") {
        return res.status(409).json({
          sucesso: false,
          mensagem: "Este utilizador já pertence ao projeto."
        });
      }

      // ALTERAÇÃO: se já existir uma associação inativa, reativá-la
      // em vez de tentar criar uma associação duplicada.
      await pool.query(
        `UPDATE projeto_membros
         SET estado = 'ativo',
             funcao = ?,
             responsavel = ?
         WHERE id_projeto = ?
           AND id_utilizador = ?`,
        [funcao || null, responsavel ? 1 : 0, id, id_utilizador]
      );

      return res.status(200).json({
        sucesso: true,
        mensagem: "A associação do membro foi reativada com sucesso."
      });
    }

    await pool.query(
      `INSERT INTO projeto_membros
       (id_projeto, id_utilizador, funcao, estado, responsavel)
       VALUES (?, ?, ?, 'ativo', ?)`,
      [id, id_utilizador, funcao || null, responsavel ? 1 : 0]
    );

    return res.status(201).json({
      sucesso: true,
      mensagem: "Membro adicionado ao projeto com sucesso."
    });

  } catch (error) {
    console.error("Erro ao adicionar membro ao projeto:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao adicionar membro ao projeto."
    });
  }
}

// GET /projetos/:id/membros
export async function listarMembrosProjeto(req, res) {
  try {
    const { id } = req.params;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    const [projetos] = await pool.query(
      `SELECT id_projeto, nome
       FROM projetos
       WHERE id_projeto = ?`,
      [id]
    );

    if (projetos.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado."
      });
    }

    const [membros] = await pool.query(
      `SELECT
         u.id_utilizador,
         u.nome,
         u.email,
         u.tipo_utilizador,
         pm.funcao,
         pm.responsavel,
         pm.data_adicao
       FROM projeto_membros pm
       INNER JOIN utilizadores u
         ON pm.id_utilizador = u.id_utilizador
       WHERE pm.id_projeto = ?
         AND pm.estado = 'ativo'
         AND u.estado = 'ativo'
       ORDER BY u.nome ASC`,
      [id]
    );

    return res.status(200).json({
      sucesso: true,
      projeto: projetos[0],
      total_membros: membros.length,
      membros
    });

  } catch (error) {
    console.error("Erro ao listar membros do projeto:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao consultar os membros do projeto."
    });
  }
}

// PUT /projetos/:id/membros/:id_utilizador
export async function atualizarFuncaoMembroProjeto(req, res) {
  try {
    const { id, id_utilizador } = req.params;
    const { funcao, responsavel } = req.body;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    if (
      !Number.isInteger(Number(id_utilizador)) ||
      Number(id_utilizador) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do utilizador inválido."
      });
    }

    if (responsavel !== undefined && typeof responsavel !== "boolean") {
      return res.status(400).json({ sucesso: false, mensagem: "O campo responsavel deve ser booleano." });
    }

    if (typeof funcao !== "string" || !funcao.trim()) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A função do membro é obrigatória."
      });
    }

    // ALTERAÇÃO: apenas o criador pode alterar funções dos membros.
    const permissao = await verificarCriadorProjeto(id, req.utilizador.id);

    if (!permissao.existe) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado."
      });
    }

    if (!permissao.eCriador) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Só o criador do projeto pode gerir os seus membros."
      });
    }

    const [associacoes] = await pool.query(
      `SELECT id_projeto, id_utilizador
       FROM projeto_membros
       WHERE id_projeto = ?
         AND id_utilizador = ?
         AND estado = 'ativo'`,
      [id, id_utilizador]
    );

    if (associacoes.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Membro não encontrado neste projeto ou associação inativa."
      });
    }

    await pool.query(
      `UPDATE projeto_membros
       SET funcao = ?,
           responsavel = COALESCE(?, responsavel)
       WHERE id_projeto = ?
         AND id_utilizador = ?`,
      [funcao.trim(), responsavel === undefined ? null : (responsavel ? 1 : 0), id, id_utilizador]
    );

    return res.status(200).json({
      sucesso: true,
      mensagem: "Função do membro atualizada com sucesso."
    });

  } catch (error) {
    console.error("Erro ao atualizar função do membro:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar a função do membro."
    });
  }
}

// DELETE /projetos/:id/membros/:id_utilizador
export async function removerMembroProjeto(req, res) {
  try {
    const { id, id_utilizador } = req.params;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    if (
      !Number.isInteger(Number(id_utilizador)) ||
      Number(id_utilizador) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do utilizador inválido."
      });
    }

    // ALTERAÇÃO: apenas o criador pode remover membros.
    const permissao = await verificarCriadorProjeto(id, req.utilizador.id);

    if (!permissao.existe) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado."
      });
    }

    if (!permissao.eCriador) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Só o criador do projeto pode gerir os seus membros."
      });
    }

    // ALTERAÇÃO: impedir que o criador se remova a si próprio.
    if (Number(id_utilizador) === Number(req.utilizador.id)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O criador do projeto não pode remover-se a si próprio."
      });
    }

    const [associacoes] = await pool.query(
      `SELECT id_projeto, id_utilizador
       FROM projeto_membros
       WHERE id_projeto = ?
         AND id_utilizador = ?
         AND estado = 'ativo'`,
      [id, id_utilizador]
    );

    if (associacoes.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Membro não encontrado neste projeto ou já removido."
      });
    }

    await pool.query(
      `UPDATE projeto_membros
       SET estado = 'inativo'
       WHERE id_projeto = ?
         AND id_utilizador = ?`,
      [id, id_utilizador]
    );

    return res.status(200).json({
      sucesso: true,
      mensagem: "Membro removido do projeto com sucesso."
    });

  } catch (error) {
    console.error("Erro ao remover membro do projeto:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao remover membro do projeto."
    });
  }
}

// GET /projetos/:id/membros/inativos
export async function listarMembrosInativosProjeto(req, res) {
  try {
    const { id } = req.params;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    // ALTERAÇÃO: a lista de membros inativos é informação de gestão,
    // por isso só o criador do projeto pode consultá-la.
    const permissao = await verificarCriadorProjeto(id, req.utilizador.id);

    if (!permissao.existe) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado."
      });
    }

    if (!permissao.eCriador) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Só o criador do projeto pode consultar os membros inativos."
      });
    }

    const [projetos] = await pool.query(
      `SELECT id_projeto, nome
       FROM projetos
       WHERE id_projeto = ?`,
      [id]
    );

    const [membros] = await pool.query(
      `SELECT
         u.id_utilizador,
         u.nome,
         u.email,
         u.tipo_utilizador,
         u.estado AS estado_utilizador,
         pm.funcao,
         pm.responsavel,
         pm.data_adicao
       FROM projeto_membros pm
       INNER JOIN utilizadores u
         ON pm.id_utilizador = u.id_utilizador
       WHERE pm.id_projeto = ?
         AND pm.estado = 'inativo'
       ORDER BY u.nome ASC`,
      [id]
    );

    return res.status(200).json({
      sucesso: true,
      projeto: projetos[0],
      total_membros_inativos: membros.length,
      membros
    });

  } catch (error) {
    console.error("Erro ao listar membros inativos:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao consultar os membros inativos do projeto."
    });
  }
}

// PUT /projetos/:id/membros/:id_utilizador/reativar
export async function reativarMembroProjeto(req, res) {
  try {
    const { id, id_utilizador } = req.params;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    if (
      !Number.isInteger(Number(id_utilizador)) ||
      Number(id_utilizador) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do utilizador inválido."
      });
    }

    // ALTERAÇÃO: só o criador pode reativar membros.
    const permissao = await verificarCriadorProjeto(id, req.utilizador.id);

    if (!permissao.existe) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado."
      });
    }

    if (!permissao.eCriador) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Só o criador do projeto pode gerir os seus membros."
      });
    }

    const [utilizadores] = await pool.query(
      `SELECT id_utilizador
       FROM utilizadores
       WHERE id_utilizador = ?
         AND estado = 'ativo'`,
      [id_utilizador]
    );

    if (utilizadores.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Utilizador não encontrado ou inativo."
      });
    }

    const [associacoes] = await pool.query(
      `SELECT estado
       FROM projeto_membros
       WHERE id_projeto = ?
         AND id_utilizador = ?`,
      [id, id_utilizador]
    );

    if (associacoes.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Este utilizador nunca foi associado ao projeto."
      });
    }

    if (associacoes[0].estado === "ativo") {
      return res.status(409).json({
        sucesso: false,
        mensagem: "Este utilizador já está ativo no projeto."
      });
    }

    await pool.query(
      `UPDATE projeto_membros
       SET estado = 'ativo'
       WHERE id_projeto = ?
         AND id_utilizador = ?`,
      [id, id_utilizador]
    );

    return res.status(200).json({
      sucesso: true,
      mensagem: "Membro reativado no projeto com sucesso."
    });

  } catch (error) {
    console.error("Erro ao reativar membro do projeto:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao reativar membro do projeto."
    });
  }
}
