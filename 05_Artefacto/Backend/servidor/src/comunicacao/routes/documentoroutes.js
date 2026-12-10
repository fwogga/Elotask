const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { autenticar } = require('../middleware/auth');
const { validarParams } = require('../middleware/validation');
const { receberDocumento } = require('../middleware/upload');
const c = require('../controllers/documentocontroller');

// Montado em /api/documentos. Os ficheiros só saem por /download, depois de verificar o acesso.
const router = express.Router();

router.get('/', autenticar, asyncHandler(c.listar));
router.post('/', autenticar, receberDocumento, asyncHandler(c.criar));
router.get('/:idDocumento/download', autenticar, validarParams('idDocumento'), asyncHandler(c.descarregar));
router.patch('/:idDocumento', autenticar, validarParams('idDocumento'), asyncHandler(c.renomear));
router.delete('/:idDocumento', autenticar, validarParams('idDocumento'), asyncHandler(c.eliminar));

module.exports = router;
