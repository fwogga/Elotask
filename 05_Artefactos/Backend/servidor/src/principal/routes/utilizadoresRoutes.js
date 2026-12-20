import { Router } from "express";

import {
  listarUtilizadores,
  obterUtilizadorPorId,
  criarUtilizador,
  atualizarUtilizador,
  eliminarUtilizador,
  obterMeuPerfil,
  atualizarMeuPerfil,
  alterarMinhaPalavraPasse,
  atualizarFotoPerfil
} from "../controllers/utilizadoresController.js";

import {
  autenticarToken,
  autorizarPerfil
} from "../middlewares/autenticacaoMiddleware.js";

import uploadFotoPerfil from "../../comunicacao/middleware/uploadFotoPerfil.cjs";

const {
  receberFotoPerfil,
  validarFotoPerfil
} = uploadFotoPerfil;

const router = Router();

// Todas as rotas exigem autenticação
router.use(autenticarToken);

// Consultar o próprio perfil — todos os utilizadores autenticados
router.get(
  "/meu-perfil",
  obterMeuPerfil
);

// Atualizar o próprio perfil — todos os utilizadores autenticados
router.patch(
  "/meu-perfil",
  atualizarMeuPerfil
);

// Alterar a palavra-passe do próprio utilizador
router.patch(
  "/meu-perfil/palavra-passe",
  alterarMinhaPalavraPasse
);

// Consultar todos os utilizadores — apenas administrador
router.get(
  "/",
  autorizarPerfil("admin"),
  listarUtilizadores
);

// Consultar um utilizador pelo ID — apenas administrador
router.get(
  "/:id",
  autorizarPerfil("admin"),
  obterUtilizadorPorId
);

// Criar um utilizador — apenas administrador
router.post(
  "/",
  autorizarPerfil("admin"),
  criarUtilizador
);

// Atualizar um utilizador — apenas administrador
router.patch(
  "/:id",
  autorizarPerfil("admin"),
  atualizarUtilizador
);

// Desativar um utilizador — apenas administrador
router.delete(
  "/:id",
  autorizarPerfil("admin"),
  eliminarUtilizador
);

// Atualizar a fotografia de perfil
router.post(
  "/meu-perfil/foto",
  receberFotoPerfil,
  validarFotoPerfil,
  atualizarFotoPerfil
);

export default router;

