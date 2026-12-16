import { Router } from "express";

import {
  enviarConvite,
  listarConvitesEquipa,
  listarConvitesRecebidos,
  responderConvite,
  cancelarConvite
} from "../controllers/convitesController.js";

import {
  autenticarToken,
  autorizarPerfil,
  autorizarRecurso,
  autorizarConvite
} from "../middlewares/autenticacaoMiddleware.js";

const perfisAplicacao = ["admin", "gestor", "colaborador", "estudante"];
const autenticar = [autenticarToken, autorizarPerfil(...perfisAplicacao)];

export const convitesRecebidosRouter = Router();
convitesRecebidosRouter.get("/", ...autenticar, listarConvitesRecebidos);
convitesRecebidosRouter.patch("/:id", ...autenticar, responderConvite);
// Apenas quem pode gerir a equipa pode cancelar o respetivo convite.
convitesRecebidosRouter.delete("/:id", ...autenticar, autorizarConvite("gerir"), cancelarConvite);

export const convitesEquipaRouter = Router();
convitesEquipaRouter.post("/:id/convites", ...autenticar, autorizarRecurso("equipa", "gerir"), enviarConvite);
convitesEquipaRouter.get("/:id/convites", ...autenticar, autorizarRecurso("equipa", "gerir"), listarConvitesEquipa);
