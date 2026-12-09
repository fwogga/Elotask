import express from "express";

import {
  adicionarMembroProjeto,
  listarMembrosProjeto,
  atualizarFuncaoMembroProjeto,
  removerMembroProjeto,
  listarMembrosInativosProjeto,
  reativarMembroProjeto
} from "../controllers/membrosProjetoController.js";

import {
  autenticarToken,
  autorizarPerfil,
  autorizarRecurso
} from "../middlewares/autenticacaoMiddleware.js";

const router = express.Router();
const perfisAplicacao = ["admin", "gestor", "colaborador", "estudante"];
const autenticar = [autenticarToken, autorizarPerfil(...perfisAplicacao)];

router.post("/:id/membros", ...autenticar, autorizarRecurso("projeto", "gerir"), adicionarMembroProjeto);

router.get("/:id/membros", ...autenticar, autorizarRecurso("projeto", "consultar"), listarMembrosProjeto);

router.put("/:id/membros/:id_utilizador", ...autenticar, autorizarRecurso("projeto", "gerir"), atualizarFuncaoMembroProjeto);

router.delete("/:id/membros/:id_utilizador", ...autenticar, autorizarRecurso("projeto", "gerir"), removerMembroProjeto);

router.get("/:id/membros/inativos", ...autenticar, autorizarRecurso("projeto", "gerir"), listarMembrosInativosProjeto);

router.put("/:id/membros/:id_utilizador/reativar", ...autenticar, autorizarRecurso("projeto", "gerir"), reativarMembroProjeto);

export default router;
