import express from "express";

import {
  atribuirResponsavelTarefa,
  listarResponsaveisTarefa,
  removerResponsavelTarefa,
  obterResponsavelTarefa
} from "../controllers/responsaveisTarefaController.js";

import {
  autenticarToken,
  autorizarRecurso
} from "../middlewares/autenticacaoMiddleware.js";

const router = express.Router();

router.post(
  "/:id_projeto/tarefas/:id_tarefa/responsaveis",
  autenticarToken,
  autorizarRecurso("projeto", "gerir"),
  atribuirResponsavelTarefa
);

router.get(
  "/:id_projeto/tarefas/:id_tarefa/responsaveis",
  autenticarToken,
  listarResponsaveisTarefa
);

router.delete(
  "/:id_projeto/tarefas/:id_tarefa/responsaveis/:id_utilizador",
  autenticarToken,
  autorizarRecurso("projeto", "gerir"),
  removerResponsavelTarefa
);

router.get(
  "/:id_projeto/tarefas/:id_tarefa/responsaveis/:id_utilizador",
  autenticarToken,
  obterResponsavelTarefa
);

export default router;