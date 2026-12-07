import { Router } from "express";
import { enviarConvite, listarConvitesEquipa, listarConvitesRecebidos, responderConvite, cancelarConvite } from "../controllers/convitesController.js";
import { autenticarToken } from "../middlewares/autenticacaoMiddleware.js";

export const convitesRecebidosRouter = Router();
convitesRecebidosRouter.get("/", autenticarToken, listarConvitesRecebidos);
convitesRecebidosRouter.patch("/:id", autenticarToken, responderConvite);
convitesRecebidosRouter.delete("/:id", autenticarToken, cancelarConvite);

export const convitesEquipaRouter = Router();
convitesEquipaRouter.post("/:id/convites", autenticarToken, enviarConvite);
convitesEquipaRouter.get("/:id/convites", autenticarToken, listarConvitesEquipa);