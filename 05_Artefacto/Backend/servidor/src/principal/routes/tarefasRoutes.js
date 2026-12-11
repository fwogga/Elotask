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
  autorizarPerfil,
  verificarAcessoProjeto
} from "../middlewares/autenticacaoMiddleware.js";

const router = express.Router();

router.use("/:id_projeto/tarefas", autenticarToken, verificarAcessoProjeto);

// Criar tarefa
router.post(
  "/:id_projeto/tarefas",
  autenticarToken,
  autorizarPerfil("admin", "gestor"),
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
  autorizarPerfil("admin", "gestor"),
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
  autorizarPerfil("admin", "gestor"),
  eliminarTarefa
);

// Listar tarefas inativas
router.get(
  "/:id_projeto/tarefas/inativas",
  autenticarToken,
  autorizarPerfil("admin", "gestor"),
  listarTarefasInativas
);

// Reativar tarefa
router.put(
  "/:id_projeto/tarefas/:id_tarefa/reativar",
  autenticarToken,
  autorizarPerfil("admin", "gestor"),
  reativarTarefa
);

// Consultar tarefa em específico
router.get(
  "/:id_projeto/tarefas/:id_tarefa",
  autenticarToken,
  obterTarefaPorId
);

export default router;