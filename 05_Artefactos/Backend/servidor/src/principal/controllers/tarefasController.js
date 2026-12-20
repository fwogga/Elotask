import pool from "../../comunicacao/config/database.js";
import { registrarAlteracao } from "./historicoController.js";

import notificacaoService from "../../comunicacao/services/notificacaoservice.js";

// Nomes dos estados como aparecem nas notificações
const NOMES_ESTADO_TAREFA = {
  pendente: "pendente",
  em_curso: "em curso",
  concluida: "concluída",
  cancelada: "cancelada"
};

// Avisa os responsáveis e o gestor do projeto de que o estado da tarefa mudou
// (exceto quem fez a alteração). "Melhor esforço": se falhar, o estado já mudou.
async function notificarMudancaEstadoTarefa(idTarefa, novoEstado, quem) {
  const [tarefas] = await pool.query(
      `SELECT t.titulo, p.id_criador AS id_gestor
       FROM tarefas t
       INNER JOIN projetos p ON p.id_projeto = t.id_projeto
      WHERE t.id_tarefa = ?`,
      [idTarefa]
  );
  if (tarefas.length === 0) return;

  const [responsaveis] = await pool.query(
      "SELECT id_utilizador FROM tarefa_responsaveis WHERE id_tarefa = ?",
      [idTarefa]
  );

  const destinatarios = new Set([tarefas[0].id_gestor, ...responsaveis.map((r) => r.id_utilizador)]);
  destinatarios.delete(quem.id);

  for (const idUtilizador of destinatarios) {
    await notificacaoService.criar({
      idUtilizador,
      tipo: "tarefa",
      titulo: "Estado da tarefa alterado",
      mensagem: `${quem.nome} mudou a tarefa "${tarefas[0].titulo}" para "${NOMES_ESTADO_TAREFA[novoEstado]}".`,
      entidadeTipo: "tarefa",
      entidadeId: idTarefa
    });
  }
}

// Valores permitidos (iguais aos ENUM da tabela "tarefas")
export const ESTADOS_TAREFA = ["pendente", "em_curso", "concluida", "cancelada"];
export const PRIORIDADES_TAREFA = ["baixa", "media", "alta", "urgente"];

// Validar datas no formato AAAA-MM-DD
const validarData = (data) => {
  return (
      typeof data === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(data) &&
      !Number.isNaN(Date.parse(`${data}T00:00:00Z`)) &&
      new Date(`${data}T00:00:00Z`).toISOString().slice(0, 10) === data
  );
};

// POST /projetos/:id_projeto/tarefas
export async function criarTarefa(req, res) {
  try {
    const { id_projeto } = req.params;

    const {
      titulo,
      descricao,
      prioridade,
      data_inicio,
      prazo
    } = req.body;

    // Validar o ID do projeto
    if (
        !Number.isInteger(Number(id_projeto)) ||
        Number(id_projeto) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    // Validar o título
    if (typeof titulo !== "string" || !titulo.trim()) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O título da tarefa é obrigatório."
      });
    }

    if (titulo.trim().length > 200) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O título não pode ultrapassar 200 caracteres."
      });
    }

    if (descricao !== undefined && descricao !== null && typeof descricao !== "string") {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A descrição tem de ser texto."
      });
    }

    // Validar a prioridade
    const prioridadeFinal = prioridade || "media";

    if (!PRIORIDADES_TAREFA.includes(prioridadeFinal)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Prioridade inválida."
      });
    }

    if (data_inicio && !validarData(data_inicio)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A data de início é inválida."
      });
    }

    if (prazo && !validarData(prazo)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O prazo da tarefa é inválido."
      });
    }

    if (data_inicio && prazo && prazo < data_inicio) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O prazo não pode ser anterior à data de início."
      });
    }

    // Verificar se o projeto existe e ainda aceita tarefas (planeado ou em curso)
    const [projetos] = await pool.query(
        `SELECT id_projeto
         FROM projetos
         WHERE id_projeto = ?
           AND estado IN ('planeado', 'em_curso')`,
        [id_projeto]
    );

    if (projetos.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado ou já não aceita tarefas."
      });
    }

    // Criar a tarefa
    const [resultado] = await pool.query(
        `INSERT INTO tarefas
         (id_projeto, id_criador, titulo, descricao,
          prioridade, data_inicio, prazo)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          id_projeto,
          req.utilizador.id,
          titulo.trim(),
          descricao || null,
          prioridadeFinal,
          data_inicio || null,
          prazo || null
        ]
    );

    await registrarAlteracao({
      id_utilizador: req.utilizador.id,
      id_projeto: Number(id_projeto),
      id_tarefa: resultado.insertId,
      tipo_alteracao: "criacao_tarefa",
      descricao: `Criou a tarefa "${titulo.trim()}".`
    });

    return res.status(201).json({
      sucesso: true,
      mensagem: "Tarefa criada com sucesso.",
      id_tarefa: resultado.insertId
    });

  } catch (error) {
    console.error("Erro ao criar tarefa:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao criar tarefa."
    });
  }
}

// GET /projetos/:id_projetos/tarefas
export async function listarTarefasProjeto(req, res) {
  try {
    const { id_projeto } = req.params;

    // Validar o ID do projeto
    if (!Number.isInteger(Number(id_projeto)) || Number(id_projeto) <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    // Verificar se o projeto existe
    const [projetos] = await pool.query(
        "SELECT id_projeto FROM projetos WHERE id_projeto = ?",
        [id_projeto]
    );

    if (projetos.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado."
      });
    }

    // Filtros opcionais: ?responsavel=ID&estado=...&prioridade=...
    const { responsavel, estado, prioridade } = req.query;
    const filtros = [];
    const valores = [id_projeto];

    if (responsavel !== undefined) {
      if (!Number.isInteger(Number(responsavel)) || Number(responsavel) <= 0) {
        return res.status(400).json({ sucesso: false, mensagem: "Responsável inválido." });
      }
      filtros.push(`AND EXISTS (SELECT 1 FROM tarefa_responsaveis tr2
                                WHERE tr2.id_tarefa = t.id_tarefa
                                  AND tr2.id_utilizador = ?)`);
      valores.push(Number(responsavel));
    }

    if (estado !== undefined) {
      if (!ESTADOS_TAREFA.includes(estado)) {
        return res.status(400).json({ sucesso: false, mensagem: "Estado inválido." });
      }
      filtros.push("AND t.estado = ?");
      valores.push(estado);
    }

    if (prioridade !== undefined) {
      if (!PRIORIDADES_TAREFA.includes(prioridade)) {
        return res.status(400).json({ sucesso: false, mensagem: "Prioridade inválida." });
      }
      filtros.push("AND t.prioridade = ?");
      valores.push(prioridade);
    }

    // Consultar as tarefas ativas do projeto, já com os responsáveis
    const [tarefas] = await pool.query(
        `SELECT
        t.id_tarefa,
        t.id_projeto,
        t.titulo,
        t.descricao,
        t.prioridade,
        t.estado,
        t.data_criacao,
        t.data_inicio,
        t.prazo,
        t.data_conclusao,
        t.id_criador,
        u.nome AS nome_criador,
        GROUP_CONCAT(tr.id_utilizador) AS ids_responsaveis,
        (t.prazo IS NOT NULL AND t.prazo < CURDATE()
          AND t.estado IN ('pendente', 'em_curso')) AS atrasada
      FROM tarefas t
      INNER JOIN utilizadores u
        ON t.id_criador = u.id_utilizador
      LEFT JOIN tarefa_responsaveis tr
        ON tr.id_tarefa = t.id_tarefa
      WHERE t.id_projeto = ?
        AND t.estado_registo = 'ativo'
        ${filtros.join("\n        ")}
      GROUP BY t.id_tarefa
      ORDER BY t.data_criacao DESC`,
        valores
    );

    for (const t of tarefas) {
      t.responsaveis = t.ids_responsaveis ? t.ids_responsaveis.split(",").map(Number) : [];
      t.atrasada = Boolean(t.atrasada);
      delete t.ids_responsaveis;
    }

    return res.status(200).json({
      sucesso: true,
      total: tarefas.length,
      tarefas
    });

  } catch (error) {
    console.error("Erro ao listar tarefas:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao consultar as tarefas."
    });
  }
}

// PUT /projetos/:id_projetos/tarefas/:id_tarefa
export async function atualizarTarefa(req, res) {
  try {
    const { id_projeto, id_tarefa } = req.params;

    const {
      titulo,
      descricao,
      prioridade,
      data_inicio,
      prazo
    } = req.body;

    // Validar os IDs
    if (
        !Number.isInteger(Number(id_projeto)) ||
        Number(id_projeto) <= 0 ||
        !Number.isInteger(Number(id_tarefa)) ||
        Number(id_tarefa) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto ou da tarefa inválido."
      });
    }

    // Validar o título
    if (!titulo || typeof titulo !== "string" || !titulo.trim()) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O título da tarefa é obrigatório."
      });
    }

    if (titulo.trim().length > 200) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O título não pode ultrapassar 200 caracteres."
      });
    }

    // Validar a prioridade
    if (!PRIORIDADES_TAREFA.includes(prioridade)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Prioridade inválida."
      });
    }

    // Validar as datas
    if (data_inicio && !validarData(data_inicio)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A data de início é inválida."
      });
    }

    if (prazo && !validarData(prazo)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O prazo é inválido."
      });
    }

    if (data_inicio && prazo && prazo < data_inicio) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "O prazo não pode ser anterior à data de início."
      });
    }

    // Verificar se a tarefa pertence ao projeto
    const [tarefas] = await pool.query(
        `SELECT id_tarefa
         FROM tarefas
         WHERE id_tarefa = ?
           AND id_projeto = ?
           AND estado_registo = 'ativo'`,
        [id_tarefa, id_projeto]
    );

    if (tarefas.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Tarefa não encontrada neste projeto."
      });
    }

    // Atualizar a tarefa
    await pool.query(
        `UPDATE tarefas
         SET titulo = ?,
             descricao = ?,
             prioridade = ?,
             data_inicio = ?,
             prazo = ?
         WHERE id_tarefa = ?
           AND id_projeto = ?`,
        [
          titulo.trim(),
          descricao || null,
          prioridade,
          data_inicio || null,
          prazo || null,
          id_tarefa,
          id_projeto
        ]
    );

    await registrarAlteracao({
      id_utilizador: req.utilizador.id,
      id_projeto: Number(id_projeto),
      id_tarefa: Number(id_tarefa),
      tipo_alteracao: "atualizacao_tarefa",
      descricao: `Atualizou os dados da tarefa "${titulo.trim()}".`
    });

    return res.status(200).json({
      sucesso: true,
      mensagem: "Tarefa atualizada com sucesso."
    });

  } catch (error) {
    console.error("Erro ao atualizar tarefa:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar a tarefa."
    });
  }
}

// PUT /projetos/:id_projeto/tarefas/:id_tarefa/estado
export async function atualizarEstadoTarefa(req, res) {
  try {
    const { id_projeto, id_tarefa } = req.params;
    const { estado } = req.body;

    // Validar os IDs
    if (
        !Number.isInteger(Number(id_projeto)) ||
        Number(id_projeto) <= 0 ||
        !Number.isInteger(Number(id_tarefa)) ||
        Number(id_tarefa) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto ou da tarefa inválido."
      });
    }

    // Validar o estado
    if (!ESTADOS_TAREFA.includes(estado)) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Estado da tarefa inválido."
      });
    }

    // Verificar se a tarefa existe e se quem pede é gestor, admin ou responsável
    const [tarefas] = await pool.query(
        `SELECT t.id_tarefa,
                t.estado,
                p.id_criador AS id_gestor,
                EXISTS (SELECT 1 FROM tarefa_responsaveis tr
                        WHERE tr.id_tarefa = t.id_tarefa
                          AND tr.id_utilizador = ?) AS e_responsavel
         FROM tarefas t
                INNER JOIN projetos p ON p.id_projeto = t.id_projeto
         WHERE t.id_tarefa = ?
           AND t.id_projeto = ?
           AND t.estado_registo = 'ativo'`,
        [req.utilizador.id, id_tarefa, id_projeto]
    );

    if (tarefas.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Tarefa não encontrada neste projeto."
      });
    }

    const tarefa = tarefas[0];
    const podeAlterar =
        req.utilizador.perfil === "admin" ||
        tarefa.id_gestor === req.utilizador.id ||
        Boolean(tarefa.e_responsavel);

    if (!podeAlterar) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Só os responsáveis da tarefa ou o gestor podem alterar o estado."
      });
    }

    if (tarefa.estado === estado) {
      return res.status(200).json({
        sucesso: true,
        mensagem: "A tarefa já tinha este estado.",
        novo_estado: estado
      });
    }

    // Atualizar o estado; a data de conclusão só é marcada quando passa a concluída
    await pool.query(
        `UPDATE tarefas
         SET estado = ?,
             data_conclusao = CASE
                                WHEN ? = 'concluida' THEN CURRENT_TIMESTAMP
                                ELSE NULL
               END
         WHERE id_tarefa = ?
           AND id_projeto = ?`,
        [estado, estado, id_tarefa, id_projeto]
    );

    await registrarAlteracao({
      id_utilizador: req.utilizador.id,
      id_projeto: Number(id_projeto),
      id_tarefa: Number(id_tarefa),
      tipo_alteracao: "alteracao_estado_tarefa",
      descricao: `Alterou o estado da tarefa para "${estado}".`
    });

    // Avisar os responsáveis e o gestor (sem esperar: não atrasa a resposta)
    notificarMudancaEstadoTarefa(Number(id_tarefa), estado, req.utilizador)
        .catch((erro) => console.error("Erro ao notificar a mudança de estado da tarefa:", erro.message));

    return res.status(200).json({
      sucesso: true,
      mensagem: "Estado da tarefa atualizado com sucesso.",
      novo_estado: estado
    });

  } catch (error) {
    console.error("Erro ao atualizar estado da tarefa:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar o estado da tarefa."
    });
  }
}

// DELETE /projetos/:id_projetos/tarefas/:id_tarefa
export async function eliminarTarefa(req, res) {
  try {
    const { id_projeto, id_tarefa } = req.params;

    // Validar os IDs
    if (
        !Number.isInteger(Number(id_projeto)) ||
        Number(id_projeto) <= 0 ||
        !Number.isInteger(Number(id_tarefa)) ||
        Number(id_tarefa) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto ou da tarefa inválido."
      });
    }

    // Verificar se a tarefa existe e está ativa
    const [tarefas] = await pool.query(
        `SELECT id_tarefa
         FROM tarefas
         WHERE id_tarefa = ?
           AND id_projeto = ?
           AND estado_registo = 'ativo'`,
        [id_tarefa, id_projeto]
    );

    if (tarefas.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Tarefa não encontrada neste projeto."
      });
    }

    // Eliminar logicamente a tarefa
    await pool.query(
        `UPDATE tarefas
         SET estado_registo = 'inativo'
         WHERE id_tarefa = ?
           AND id_projeto = ?`,
        [id_tarefa, id_projeto]
    );

    await registrarAlteracao({
      id_utilizador: req.utilizador.id,
      id_projeto: Number(id_projeto),
      id_tarefa: Number(id_tarefa),
      tipo_alteracao: "eliminacao_tarefa",
      descricao: `Eliminou logicamente a tarefa com o ID ${id_tarefa}.`
    });

    return res.status(200).json({
      sucesso: true,
      mensagem: "Tarefa eliminada com sucesso."
    });

  } catch (error) {
    console.error("Erro ao eliminar tarefa:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao eliminar a tarefa."
    });
  }
}

// GET / projetos/:id_projeto/tarefas/inativas
export async function listarTarefasInativas(req, res) {
  try {
    const { id_projeto } = req.params;

    // Validar o ID do projeto
    if (
        !Number.isInteger(Number(id_projeto)) ||
        Number(id_projeto) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto inválido."
      });
    }

    // Verificar se o projeto existe
    const [projetos] = await pool.query(
        "SELECT id_projeto FROM projetos WHERE id_projeto = ?",
        [id_projeto]
    );

    if (projetos.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Projeto não encontrado."
      });
    }

    // Consultar as tarefas inativas
    const [tarefas] = await pool.query(
        `SELECT
           t.id_tarefa,
           t.id_projeto,
           t.titulo,
           t.descricao,
           t.prioridade,
           t.estado,
           t.data_criacao,
           t.data_inicio,
           t.prazo,
           t.data_conclusao,
           t.id_criador,
           u.nome AS nome_criador
         FROM tarefas t
                INNER JOIN utilizadores u
                           ON t.id_criador = u.id_utilizador
         WHERE t.id_projeto = ?
           AND t.estado_registo = 'inativo'
         ORDER BY t.data_criacao DESC`,
        [id_projeto]
    );

    return res.status(200).json({
      sucesso: true,
      total: tarefas.length,
      tarefas
    });

  } catch (error) {
    console.error("Erro ao listar tarefas inativas:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao consultar as tarefas eliminadas."
    });
  }
}

// PUT /projetos/:id_projeto/tarefas/:id_tarefa/reativar
export async function reativarTarefa(req, res) {
  try {
    const { id_projeto, id_tarefa } = req.params;

    // Validar os IDs
    if (
        !Number.isInteger(Number(id_projeto)) ||
        Number(id_projeto) <= 0 ||
        !Number.isInteger(Number(id_tarefa)) ||
        Number(id_tarefa) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto ou da tarefa inválido."
      });
    }

    // Verificar se a tarefa existe e está inativa
    const [tarefas] = await pool.query(
        `SELECT id_tarefa
         FROM tarefas
         WHERE id_tarefa = ?
           AND id_projeto = ?
           AND estado_registo = 'inativo'`,
        [id_tarefa, id_projeto]
    );

    if (tarefas.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Tarefa eliminada não encontrada neste projeto."
      });
    }

    // Reativar a tarefa
    await pool.query(
        `UPDATE tarefas
         SET estado_registo = 'ativo'
         WHERE id_tarefa = ?
           AND id_projeto = ?`,
        [id_tarefa, id_projeto]
    );

    await registrarAlteracao({
      id_utilizador: req.utilizador.id,
      id_projeto: Number(id_projeto),
      id_tarefa: Number(id_tarefa),
      tipo_alteracao: "reativacao_tarefa",
      descricao: `Reativou a tarefa com o ID ${id_tarefa}.`
    });

    return res.status(200).json({
      sucesso: true,
      mensagem: "Tarefa reativada com sucesso."
    });

  } catch (error) {
    console.error("Erro ao reativar tarefa:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao reativar a tarefa."
    });
  }
}

// GET /projetos/:id_projeto/tarefas/:id_tarefa
export async function obterTarefaPorId(req, res) {
  try {
    const { id_projeto, id_tarefa } = req.params;

    // Validar os IDs
    if (
        !Number.isInteger(Number(id_projeto)) ||
        Number(id_projeto) <= 0 ||
        !Number.isInteger(Number(id_tarefa)) ||
        Number(id_tarefa) <= 0
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "ID do projeto ou da tarefa inválido."
      });
    }

    // Consultar a tarefa específica
    const [tarefas] = await pool.query(
        `SELECT
           t.id_tarefa,
           t.id_projeto,
           t.id_criador,
           t.titulo,
           t.descricao,
           t.prioridade,
           t.estado,
           t.data_criacao,
           t.data_inicio,
           t.prazo,
           t.data_conclusao,
           u.nome AS nome_criador
         FROM tarefas t
                INNER JOIN utilizadores u
                           ON t.id_criador = u.id_utilizador
         WHERE t.id_tarefa = ?
           AND t.id_projeto = ?
           AND t.estado_registo = 'ativo'`,
        [id_tarefa, id_projeto]
    );

    if (tarefas.length === 0) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Tarefa não encontrada neste projeto."
      });
    }

    return res.status(200).json({
      sucesso: true,
      tarefa: tarefas[0]
    });

  } catch (error) {
    console.error("Erro ao consultar tarefa:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao consultar a tarefa."
    });
  }
}

// GET /tarefas/minhas?estado=...
// Tarefas atribuídas a quem fez o pedido, em todos os projetos a que pertence
export async function listarMinhasTarefas(req, res) {
  try {
    const { estado } = req.query;
    const valores = [req.utilizador.id];
    let filtroEstado = "";

    if (estado !== undefined) {
      if (!ESTADOS_TAREFA.includes(estado)) {
        return res.status(400).json({ sucesso: false, mensagem: "Estado inválido." });
      }
      filtroEstado = "AND t.estado = ?";
      valores.push(estado);
    }

    const [tarefas] = await pool.query(
        `SELECT
        t.id_tarefa,
        t.id_projeto,
        p.nome AS nome_projeto,
        t.titulo,
        t.prioridade,
        t.estado,
        t.data_inicio,
        t.prazo,
        t.data_conclusao,
        (t.prazo IS NOT NULL AND t.prazo < CURDATE()
          AND t.estado IN ('pendente', 'em_curso')) AS atrasada
      FROM tarefa_responsaveis tr
      INNER JOIN tarefas t ON t.id_tarefa = tr.id_tarefa
      INNER JOIN projetos p ON p.id_projeto = t.id_projeto
      WHERE tr.id_utilizador = ?
        AND t.estado_registo = 'ativo'
        ${filtroEstado}
      ORDER BY t.prazo IS NULL, t.prazo ASC`,
        valores
    );

    for (const t of tarefas) t.atrasada = Boolean(t.atrasada);

    return res.status(200).json({ sucesso: true, total: tarefas.length, tarefas });

  } catch (error) {
    console.error("Erro ao listar as minhas tarefas:", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao consultar as tarefas atribuídas."
    });
  }
}