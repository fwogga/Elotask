import express from "express";

import {
  criarTarefa,
  listarTarefasProjeto,
  atualizarTarefa,
  atualizarEstadoTarefa,
  eliminarTarefa,
  listarTarefasInativas,
  reativarTarefa,
  obterTarefaPorId
} from "../controllers/tarefasController.js";

import {
  autenticarToken,
  autorizarRecurso
} from "../middlewares/autenticacaoMiddleware.js";

const router = express.Router();

// Todas as rotas exigem sessão e pertencer ao projeto (criador, membro ativo ou admin);
// criar, editar, apagar e reativar exigem também gerir o projeto
router.use("/:id_projeto/tarefas", autenticarToken, autorizarRecurso("projeto", "consultar"));

// Criar tarefa
router.post(
  "/:id_projeto/tarefas",
  autorizarRecurso("projeto", "gerir"),
  criarTarefa
);

// Listar tarefas
router.get(
  "/:id_projeto/tarefas",
  listarTarefasProjeto
);

// Atualizar tarefa
router.put(
  "/:id_projeto/tarefas/:id_tarefa",
  autorizarRecurso("projeto", "gerir"),
  atualizarTarefa
);

// Atualizar estado da tarefa
router.put(
  "/:id_projeto/tarefas/:id_tarefa/estado",
  atualizarEstadoTarefa
);

// Eliminar tarefa
router.delete(
  "/:id_projeto/tarefas/:id_tarefa",
  autorizarRecurso("projeto", "gerir"),
  eliminarTarefa
);

// Listar tarefas inativas
router.get(
  "/:id_projeto/tarefas/inativas",
  autorizarRecurso("projeto", "gerir"),
  listarTarefasInativas
);

// Reativar tarefa
router.put(
  "/:id_projeto/tarefas/:id_tarefa/reativar",
  autorizarRecurso("projeto", "gerir"),
  reativarTarefa
);

// Consultar tarefa em específico
router.get(
  "/:id_projeto/tarefas/:id_tarefa",
  obterTarefaPorId
);

export default router;