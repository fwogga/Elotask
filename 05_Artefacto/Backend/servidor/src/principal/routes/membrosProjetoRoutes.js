import express from "express";

import {
  adicionarMembroProjeto,
  listarMembrosProjeto,
  atualizarFuncaoMembroProjeto,
  removerMembroProjeto,
  listarMembrosInativosProjeto,
  reativarMembroProjeto
} from "../controllers/membrosProjetoController.js";

import { autenticarToken } from "../middlewares/autenticacaoMiddleware.js";

const router = express.Router();

// ALTERAÇÃO: as rotas deixam de depender dos perfis admin/gestor.
// As permissões de gestão são verificadas no controller pelo id_criador.

// Adicionar membro ao projeto
router.post(
  "/:id/membros",
  autenticarToken,
  adicionarMembroProjeto
);

// Listar membros do projeto
router.get(
  "/:id/membros",
  autenticarToken,
  listarMembrosProjeto
);

// Atualizar função de um membro
router.put(
  "/:id/membros/:id_utilizador",
  autenticarToken,
  atualizarFuncaoMembroProjeto
);

// Remover membro do projeto
router.delete(
  "/:id/membros/:id_utilizador",
  autenticarToken,
  removerMembroProjeto
);

// Listar membros inativos
router.get(
  "/:id/membros/inativos",
  autenticarToken,
  listarMembrosInativosProjeto
);

// Reativar membro
router.put(
  "/:id/membros/:id_utilizador/reativar",
  autenticarToken,
  reativarMembroProjeto
);

export default router;
