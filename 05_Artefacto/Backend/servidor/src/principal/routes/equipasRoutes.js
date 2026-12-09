import { Router } from "express";

import {
  listarEquipas,
  criarEquipa,
  atualizarEquipa,
  eliminarEquipa,
  listarEquipasInativas,
  reativarEquipa
} from "../controllers/equipasController.js";

import {
  autenticarToken,
  autorizarPerfil,
  autorizarRecurso
} from "../middlewares/autenticacaoMiddleware.js";

const router = Router();
const perfisAplicacao = ["admin", "gestor", "colaborador", "estudante"];

// Todos os perfis autenticados podem criar equipas; o criador fica responsável.
router.get("/", autenticarToken, autorizarPerfil(...perfisAplicacao), listarEquipas);

router.post("/", autenticarToken, autorizarPerfil(...perfisAplicacao), criarEquipa);

router.put("/:id", autenticarToken, autorizarPerfil(...perfisAplicacao), autorizarRecurso("equipa", "gerir"), atualizarEquipa);

router.delete("/:id", autenticarToken, autorizarPerfil(...perfisAplicacao), autorizarRecurso("equipa", "gerir"), eliminarEquipa);

router.get("/inativas", autenticarToken, autorizarPerfil(...perfisAplicacao), listarEquipasInativas);

router.put("/:id/reativar", autenticarToken, autorizarPerfil(...perfisAplicacao), autorizarRecurso("equipa", "gerir"), reativarEquipa);

export default router;