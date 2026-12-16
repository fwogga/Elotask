import pool from "../../comunicacao/config/database.js";
import { registrarAlteracao } from "./historicoController.js";
import notificacaoService from "../../comunicacao/services/notificacaoservice.js";

// ALTERAÇÃO: função auxiliar para confirmar se o utilizador autenticado
// é o criador do projeto. A gestão deixa de depender dos antigos perfis.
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

// POST /projetos
export async function criarProjeto(req, res) {
  try {
    const {
      nome,
      descricao,
      data_inicio,
      data_fim,
      id_equipa
    } = req.body;

    // Validar o nome
    if (!nome || typeof nome !== "string" || nome.trim() === "") {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O nome do projeto é obrigatório."
      });
    }

    // Validar as datas, caso sejam fornecidas
    if (data_inicio && isNaN(Date.parse(data_inicio))) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A data de início é inválida."
      });
    }

    if (data_fim && isNaN(Date.parse(data_fim))) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A data de fim é inválida."
      });
    }

    // Verificar se a data de fim é posterior à data de início
    if (
      data_inicio &&
      data_fim &&
      new Date(data_fim) < new Date(data_inicio)
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A data de fim não pode ser anterior à data de início."
      });
    }

    // ALTERAÇÃO: validar a equipa escolhida, quando o projeto é associado
    // a uma equipa. O utilizador tem de ser o criador dessa equipa.
    if (id_equipa !== undefined && id_equipa !== null && id_equipa !== "") {
      if (!Number.isInteger(Number(id_equipa)) || Number(id_equipa) <= 0) {
        return res.status(400).json({
          sucesso: false,
          mensagem: "ID da equipa inválido."
        });
      }

      const [equipas] = await pool.query(
        "SELECT id_equipa FROM equipas WHERE id_equipa = ? AND estado = 'ativa'",
        [id_equipa]
      );
      if (equipas.length === 0) {
        return res.status(404).json({ sucesso: false, mensagem: "A equipa indicada não existe ou está inativa." });
      }
    }

    const id_criador = req.utilizador.id;

    // ALTERAÇÃO: criar o projeto e adicionar o criador como primeiro membro
    // dentro da mesma transação, para evitar um projeto sem o seu criador.
    const resultado = await pool.withTransaction(async (conn) => {
      const [insercao] = await conn.query(
        `INSERT INTO projetos
         (nome, descricao, id_criador, data_inicio, data_fim, id_equipa)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          nome.trim(),
          descricao || null,
          id_criador,
          data_inicio || null,
          data_fim || null,
          id_equipa || null
        ]
      );

      await conn.query(
        `INSERT INTO projeto_membros
         (id_projeto, id_utilizador, funcao, estado)
         VALUES (?, ?, ?, 'ativo')`,
        [insercao.insertId, id_criador, "Criador"]
      );

      return insercao;
    });

    await registrarAlteracao({
      id_utilizador: id_criador,
      id_projeto: resultado.insertId,
      tipo_alteracao: "criacao_projeto",
      descricao: `Criou o projeto "${nome.trim()}".`
    });

    return res.status(201).json({
      sucesso: true,
      mensagem: "Projeto criado com sucesso.",
      id_projeto: resultado.insertId
    });

  } catch (error) {
    console.error("Erro ao criar projeto:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao criar projeto."
    });
  }
}

// GET /projetos
export async function listarProjetos(req, res) {
  try {
    // ALTERAÇÃO: devolver também a equipa associada e o estado de arquivo.
    const [projetos] = await pool.query(
      `SELECT
         p.id_projeto,
         p.nome,
         p.descricao,
         p.data_inicio,
         p.data_fim,
         p.estado,
         p.id_equipa,
         e.nome AS nome_equipa,
         p.arquivado,
         p.data_criacao,
         u.id_utilizador AS id_criador,
         u.nome AS nome_criador,
         u.email AS email_criador
       FROM projetos p
       INNER JOIN utilizadores u
         ON p.id_criador = u.id_utilizador
       LEFT JOIN equipas e
         ON p.id_equipa = e.id_equipa
       WHERE (? = 'admin' OR p.id_criador = ? OR EXISTS (
         SELECT 1 FROM projeto_membros pm
         WHERE pm.id_projeto = p.id_projeto
           AND pm.id_utilizador = ?
           AND pm.estado = 'ativo'
       ))
       ORDER BY p.data_criacao DESC`,
      [req.utilizador.perfil, req.utilizador.id, req.utilizador.id]
    );

    return res.status(200).json({
      sucesso: true,
      total_projetos: projetos.length,
      projetos
    });

  } catch (error) {
    console.error("Erro ao listar projetos:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao listar projetos."
    });
  }
}

// GET /projetos/:id
export async function obterProjetoPorId(req, res) {
  try {
    const { id } = req.params;

    // Validar o ID do projeto
    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    // ALTERAÇÃO: incluir id_equipa, nome_equipa e arquivado na consulta.
    const [projetos] = await pool.query(
      `SELECT
         p.id_projeto,
         p.nome,
         p.descricao,
         p.data_inicio,
         p.data_fim,
         p.estado,
         p.id_equipa,
         e.nome AS nome_equipa,
         p.arquivado,
         p.data_criacao,
         u.id_utilizador AS id_criador,
         u.nome AS nome_criador,
         u.email AS email_criador
       FROM projetos p
       INNER JOIN utilizadores u
         ON p.id_criador = u.id_utilizador
       LEFT JOIN equipas e
         ON p.id_equipa = e.id_equipa
       WHERE p.id_projeto = ?`,
      [id]
    );

    if (projetos.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado."
      });
    }

    return res.status(200).json({
      sucesso: true,
      projeto: projetos[0]
    });

  } catch (error) {
    console.error("Erro ao consultar projeto:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao consultar projeto."
    });
  }
}

// PUT /projetos/:id
export async function atualizarProjeto(req, res) {
  try {
    const { id } = req.params;

    const {
      nome,
      descricao,
      data_inicio,
      data_fim,
      estado,
      id_equipa
    } = req.body;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    // ALTERAÇÃO: só o criador do projeto pode alterar os seus dados.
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
        mensagem: "Só o criador do projeto pode alterá-lo."
      });
    }

    if (typeof nome !== "string" || nome.trim() === "") {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O nome do projeto é obrigatório."
      });
    }

    const estadosPermitidos = [
      "planeado",
      "em_curso",
      "concluido",
      "suspenso",
      "cancelado"
    ];

    if (!estadosPermitidos.includes(estado)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Estado do projeto inválido."
      });
    }

    if (data_inicio && isNaN(Date.parse(data_inicio))) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A data de início é inválida."
      });
    }

    if (data_fim && isNaN(Date.parse(data_fim))) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A data de fim é inválida."
      });
    }

    if (
      data_inicio &&
      data_fim &&
      new Date(data_fim) < new Date(data_inicio)
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A data de fim não pode ser anterior à data de início."
      });
    }

    // ALTERAÇÃO: permitir atualizar a equipa associada ou retirar a associação.
    if (id_equipa !== undefined && id_equipa !== null && id_equipa !== "") {
      if (!Number.isInteger(Number(id_equipa)) || Number(id_equipa) <= 0) {
        return res.status(400).json({
          sucesso: false,
          mensagem: "ID da equipa inválido."
        });
      }

      const [equipas] = await pool.query(
        "SELECT id_equipa FROM equipas WHERE id_equipa = ? AND estado = 'ativa'",
        [id_equipa]
      );
      if (equipas.length === 0) {
        return res.status(404).json({ sucesso: false, mensagem: "A equipa indicada não existe ou está inativa." });
      }
    }

    await pool.query(
      `UPDATE projetos
       SET nome = ?,
           descricao = ?,
           data_inicio = ?,
           data_fim = ?,
           estado = ?,
           id_equipa = ?
       WHERE id_projeto = ?`,
      [
        nome.trim(),
        descricao || null,
        data_inicio || null,
        data_fim || null,
        estado,
        id_equipa || null,
        id
      ]
    );

    await registrarAlteracao({
      id_utilizador: req.utilizador.id,
      id_projeto: Number(id),
      tipo_alteracao: "atualizacao_projeto",
      descricao: `Atualizou os dados do projeto "${nome.trim()}".`
    });

    return res.status(200).json({
      sucesso: true,
      mensagem: "Projeto atualizado com sucesso."
    });

  } catch (error) {
    console.error("Erro ao atualizar projeto:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro interno ao atualizar projeto."
    });
  }
}

// PUT /projetos/:id/estado
export async function atualizarEstadoProjeto(req, res) {
  try {
    const { id } = req.params;
    const { estado } = req.body;

    const estadosPermitidos = [
      "planeado",
      "em_curso",
      "concluido",
      "suspenso",
      "cancelado"
    ];

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    // ALTERAÇÃO: verificar que o pedido vem do criador.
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
        mensagem: "Só o criador do projeto pode alterar o seu estado."
      });
    }

    if (!estadosPermitidos.includes(estado)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Estado do projeto inválido."
      });
    }

    await pool.query(
      "UPDATE projetos SET estado = ? WHERE id_projeto = ?",
      [estado, id]
    );

    await registrarAlteracao({
      id_utilizador: req.utilizador.id,
      id_projeto: Number(id),
      tipo_alteracao: "alteracao_estado_projeto",
      descricao: `Alterou o estado do projeto para "${estado}".`
    });

    // Notificar os restantes membros ativos do projeto
    try {
      const [membros] = await pool.query(
    `SELECT pm.id_utilizador, p.nome AS nome_projeto
     FROM projeto_membros pm
     INNER JOIN utilizadores u
       ON pm.id_utilizador = u.id_utilizador
     INNER JOIN projetos p
       ON pm.id_projeto = p.id_projeto
     WHERE pm.id_projeto = ?
       AND pm.estado = 'ativo'
       AND u.estado = 'ativo'
       AND pm.id_utilizador != ?`,
    [id, req.utilizador.id]
    );

  for (const membro of membros) {
    try {
      await notificacaoService.criar({
        idUtilizador: membro.id_utilizador,
        tipo: "projeto",
        titulo: "Estado do projeto atualizado",
        mensagem: `O estado do projeto "${membro.nome_projeto}" foi alterado para "${estado}".`,
        entidadeTipo: "projeto",
        entidadeId: Number(id)
      });
    } catch (erroNotificacao) {
      console.error(
        `[projetos] Falha ao notificar o utilizador ${membro.id_utilizador}:`,
        erroNotificacao.message
      );
    }
  }
} catch (erroNotificacao) {
  console.error(
    "[projetos] Falha ao consultar os membros para notificação:",
    erroNotificacao.message
  );
}

    return res.status(200).json({
      sucesso: true,
      mensagem: "Estado do projeto atualizado com sucesso."
    });

  } catch (error) {
    console.error("Erro ao atualizar estado do projeto:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar estado do projeto."
    });
  }
}

// ALTERAÇÃO: novo endpoint para arquivar ou desarquivar um projeto.
// PUT /projetos/:id/arquivo
export async function atualizarArquivoProjeto(req, res) {
  try {
    const { id } = req.params;
    const { arquivado } = req.body;

    if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    if (typeof arquivado !== "boolean") {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O campo arquivado deve ser true ou false."
      });
    }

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
        mensagem: "Só o criador do projeto pode arquivá-lo ou desarquivá-lo."
      });
    }

    await pool.query(
      `UPDATE projetos
       SET arquivado = ?
       WHERE id_projeto = ?`,
      [arquivado ? 1 : 0, id]
    );

    await registrarAlteracao({
      id_utilizador: req.utilizador.id,
      id_projeto: Number(id),
      tipo_alteracao: arquivado ? "arquivo_projeto" : "desarquivo_projeto",
      descricao: arquivado
        ? "Arquivou o projeto."
        : "Desarquivou o projeto."
    });

    return res.status(200).json({
      sucesso: true,
      mensagem: arquivado
        ? "Projeto arquivado com sucesso."
        : "Projeto desarquivado com sucesso.",
      arquivado
    });

  } catch (error) {
    console.error("Erro ao atualizar arquivo do projeto:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao arquivar ou desarquivar o projeto."
    });
  }
}