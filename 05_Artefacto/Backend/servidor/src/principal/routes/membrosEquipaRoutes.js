import { Router } from "express";

import {
  adicionarMembroEquipa,
  listarMembrosEquipa,
  removerMembroEquipa,
  reativarMembroEquipa,
  listarMembrosInativosEquipa,
  atualizarFuncaoMembro
} from "../controllers/membrosEquipaController.js";

import {
  autenticarToken,
  autorizarPerfil,
  autorizarRecurso
} from "../middlewares/autenticacaoMiddleware.js";

const router = Router();
const perfisAplicacao = ["admin", "gestor", "colaborador", "estudante"];
const autenticar = [autenticarToken, autorizarPerfil(...perfisAplicacao)];

router.post("/:id/membros", ...autenticar, autorizarRecurso("equipa", "gerir"), adicionarMembroEquipa);

router.get("/:id/membros", ...autenticar, autorizarRecurso("equipa", "consultar"), listarMembrosEquipa);

router.delete("/:id/membros/:id_utilizador", ...autenticar, autorizarRecurso("equipa", "gerir"), removerMembroEquipa);

router.put("/:id/membros/:id_utilizador/reativar", ...autenticar, autorizarRecurso("equipa", "gerir"), reativarMembroEquipa);

router.get("/:id/membros/inativos", ...autenticar, autorizarRecurso("equipa", "gerir"), listarMembrosInativosEquipa);

router.put("/:id/membros/:id_utilizador", ...autenticar, autorizarRecurso("equipa", "gerir"), atualizarFuncaoMembro);

export default router;