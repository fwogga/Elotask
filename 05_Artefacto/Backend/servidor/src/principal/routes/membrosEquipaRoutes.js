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
  autenticarToken
} from "../middlewares/autenticacaoMiddleware.js";

const router = Router();

// Adicionar um membro a uma equipa
router.post(
  "/:id/membros",
  autenticarToken,
  adicionarMembroEquipa
);

// Listar membros da equipa
router.get(
  "/:id/membros",
  autenticarToken,
  listarMembrosEquipa
);

// Remover membro da equipa
router.delete(
  "/:id/membros/:id_utilizador",
  autenticarToken,
  removerMembroEquipa
);

// Reativar membro da equipa
router.put(
  "/:id/membros/:id_utilizador/reativar",
  autenticarToken,
  reativarMembroEquipa
);

// Listar membros inativos da equipa
router.get(
  "/:id/membros/inativos",
  autenticarToken,
  listarMembrosInativosEquipa
);

// Atualizar a função do membro da equipa
router.put(
  "/:id/membros/:id_utilizador",
  autenticarToken,
  atualizarFuncaoMembro
);

export default router;