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

// Criar tarefa
router.post(
  "/:id_projeto/tarefas",
  autenticarToken,
  autorizarRecurso("projeto", "gerir"),
  criarTarefa
);

// Listar tarefas
router.get(
  "/:id_projeto/tarefas",
  autenticarToken,
  listarTarefasProjeto
);

// Atualizar tarefa
router.put(
  "/:id_projeto/tarefas/:id_tarefa",
  autenticarToken,
  autorizarRecurso("projeto", "gerir"),
  atualizarTarefa
);

// Atualizar estado da tarefa
router.put(
  "/:id_projeto/tarefas/:id_tarefa/estado",
  autenticarToken,
  atualizarEstadoTarefa
);

// Eliminar tarefa
router.delete(
  "/:id_projeto/tarefas/:id_tarefa",
  autenticarToken,
  autorizarRecurso("projeto", "gerir"),
  eliminarTarefa
);

// Listar tarefas inativas
router.get(
  "/:id_projeto/tarefas/inativas",
  autenticarToken,
  autorizarRecurso("projeto", "gerir"),
  listarTarefasInativas
);

// Reativar tarefa
router.put(
  "/:id_projeto/tarefas/:id_tarefa/reativar",
  autenticarToken,
  autorizarRecurso("projeto", "gerir"),
  reativarTarefa
);

// Consultar tarefa em específico
router.get(
  "/:id_projeto/tarefas/:id_tarefa",
  autenticarToken,
  obterTarefaPorId
);

export default router;