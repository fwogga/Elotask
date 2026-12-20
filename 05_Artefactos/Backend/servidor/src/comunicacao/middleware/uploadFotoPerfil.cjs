const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const multer = require("multer");

const PASTA = path.resolve(process.cwd(), "uploads", "perfis");

fs.mkdirSync(PASTA, { recursive: true });

const TIPOS_PERMITIDOS = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp"
};

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, PASTA);
    },

    filename: (req, file, cb) => {
        const extensao = path.extname(file.originalname).toLowerCase();
        cb(null, `${crypto.randomUUID()}${extensao}`);
    }
});

const upload = multer({
    storage,

    fileFilter: (req, file, cb) => {
        const extensao = path.extname(file.originalname).toLowerCase();
        const mimeEsperado = TIPOS_PERMITIDOS[extensao];

        if (!mimeEsperado || file.mimetype !== mimeEsperado) {
            return cb(new Error("Só são permitidas imagens PNG, JPEG ou WEBP."));
        }

        cb(null, true);
    },

    limits: {
        fileSize: 2 * 1024 * 1024,
        files: 1
    }
});

// Receber apenas um ficheiro no campo "foto"
function receberFotoPerfil(req, res, next) {
    upload.single("foto")(req, res, (error) => {
        if (error) {
            const limite = error.code === "LIMIT_FILE_SIZE";

            return res.status(limite ? 413 : 400).json({
                sucesso: false,
                mensagem: limite
                    ? "A fotografia não pode ultrapassar 2 MB."
                    : error.message
            });
        }

        next();
    });
}

// Confirmar o conteúdo real da imagem
async function validarFotoPerfil(req, res, next) {
    if (!req.file) {
        return res.status(400).json({
            sucesso: false,
            mensagem: "É obrigatório enviar uma fotografia no campo foto."
        });
    }

    try {
        const ficheiro = await fs.promises.readFile(req.file.path);
        const extensao = path.extname(req.file.originalname).toLowerCase();

        const assinaturas = {
            ".png": ficheiro =>
                ficheiro.subarray(0, 8).equals(
                    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
                ),

            ".jpg": ficheiro =>
                ficheiro[0] === 0xff &&
                ficheiro[1] === 0xd8 &&
                ficheiro[2] === 0xff,

            ".jpeg": ficheiro =>
                ficheiro[0] === 0xff &&
                ficheiro[1] === 0xd8 &&
                ficheiro[2] === 0xff,

            ".webp": ficheiro =>
                ficheiro.toString("ascii", 0, 4) === "RIFF" &&
                ficheiro.toString("ascii", 8, 12) === "WEBP"
        };

        const assinaturaValida =
            ficheiro.length >= 12 &&
            assinaturas[extensao] &&
            assinaturas[extensao](ficheiro);

        if (!assinaturaValida) {
            await fs.promises.unlink(req.file.path);

            return res.status(400).json({
                sucesso: false,
                mensagem: "O conteúdo do ficheiro não corresponde a uma imagem válida."
            });
        }

        next();

    } catch (error) {
        await fs.promises.unlink(req.file.path).catch(() => {});

        console.error("Erro ao validar fotografia:", error.message);

        return res.status(500).json({
            sucesso: false,
            mensagem: "Não foi possível validar a fotografia."
        });
    }
}

module.exports = {
    receberFotoPerfil,
    validarFotoPerfil
};
