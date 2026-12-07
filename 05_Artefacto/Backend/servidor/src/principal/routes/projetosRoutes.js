import { Router } from "express";

import {
  criarProjeto,
  listarProjetos,
  obterProjetoPorId,
  atualizarProjeto,
  atualizarEstadoProjeto,
  atualizarArquivoProjeto
} from "../controllers/projetosController.js";

import { autenticarToken } from "../middlewares/autenticacaoMiddleware.js";

const router = Router();

// ALTERAÇÃO: qualquer utilizador autenticado pode criar projetos.
// O criador fica responsável pela gestão do projeto.
router.post(
  "/",
  autenticarToken,
  criarProjeto
);

// Listar projetos
router.get(
  "/",
  autenticarToken,
  listarProjetos
);

// Consultar um projeto específico
router.get(
  "/:id",
  autenticarToken,
  obterProjetoPorId
);

// Atualizar os dados de um projeto
router.put(
  "/:id",
  autenticarToken,
  atualizarProjeto
);

// Atualizar o estado do projeto
router.put(
  "/:id/estado",
  autenticarToken,
  atualizarEstadoProjeto
);

// ALTERAÇÃO: nova rota para arquivar ou desarquivar um projeto.
router.put(
  "/:id/arquivo",
  autenticarToken,
  atualizarArquivoProjeto
);

export default router;
