import { Router } from "express";

import {
  login,
  recuperar,
  redefinir
} from "../controllers/autenticacaoController.js";

const router = Router();

router.post("/login", login);

router.post("/recuperar", recuperar);

router.post("/redefinir", redefinir);

export default router;