import { Router } from "express";

import {
  criarProjeto,
  listarProjetos,
  obterProjetoPorId,
  atualizarProjeto,
  atualizarEstadoProjeto,
  atualizarArquivoProjeto
} from "../controllers/projetosController.js";

import {
  autenticarToken,
  autorizarPerfil,
  autorizarRecurso,
  autorizarEquipaAssociada
} from "../middlewares/autenticacaoMiddleware.js";

const router = Router();
const perfisAplicacao = ["admin", "gestor", "colaborador", "estudante"];
const autenticar = [autenticarToken, autorizarPerfil(...perfisAplicacao)];

// Todos os perfis autenticados podem criar projetos; o criador fica responsável.
router.post("/", ...autenticar, autorizarEquipaAssociada(), criarProjeto);

router.get("/", ...autenticar, listarProjetos);

router.get("/:id", ...autenticar, autorizarRecurso("projeto", "consultar"), obterProjetoPorId);

router.put("/:id", ...autenticar, autorizarRecurso("projeto", "gerir"), atualizarProjeto);

router.put("/:id/estado", ...autenticar, autorizarRecurso("projeto", "gerir"), atualizarEstadoProjeto);

router.put("/:id/arquivo", ...autenticar, autorizarRecurso("projeto", "gerir"), atualizarArquivoProjeto);

export default router;