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
  autenticarToken
} from "../middlewares/autenticacaoMiddleware.js";

const router = Router();

// Consultar equipas — todos os perfis autenticados
router.get(
  "/",
  autenticarToken,
  listarEquipas
);

// Consultar equipas inativas — administrador e gestor
router.get(
  "/inativas",
  autenticarToken,
  listarEquipasInativas
);

// Criar equipa — administrador e gestor
router.post(
  "/",
  autenticarToken,
  criarEquipa
);

// Atualizar equipa — administrador e gestor
router.put(
  "/:id",
  autenticarToken,
  atualizarEquipa
);

// Eliminar equipa logicamente — administrador e gestor
router.delete(
  "/:id",
  autenticarToken,
  eliminarEquipa
);

// Reativar equipa — administrador e gestor
router.put(
  "/:id/reativar",
  autenticarToken,
  reativarEquipa
);

export default router;
