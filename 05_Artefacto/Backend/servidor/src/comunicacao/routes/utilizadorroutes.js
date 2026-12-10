const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const asyncHandler = require('../utils/asyncHandler');
const pool = require('../config/database');
const env = require('../config/env');
const { autenticar } = require('../middleware/auth');
const v = require('../middleware/validation');
const { erro } = require('../utils/httpError');

// Montado em /api. Dá ao frontend a lista de pessoas, o registo e uma entrada sem palavra-passe para testes.
// O login com palavra-passe é o de /autenticacao/login (parte principal); os tokens são os mesmos.
const router = express.Router();
const ok = (res, dados, status = 200) => res.status(status).json({ sucesso: true, dados });

const CAMPOS = `
    id_utilizador,
    nome,
    email,
    tipo_utilizador,
    telefone,
    numero_estudante,
    curso,
    foto_perfil,
    cargo,
    estado,
    data_criacao
`;

async function porEmail(email) {
    const [rows] = await pool.query(`SELECT ${CAMPOS} FROM utilizadores WHERE email = ?`, [email]);
    return rows[0] || null;
}

async function porNumeroEstudante(numero) {
    const [rows] = await pool.query(
        `SELECT id_utilizador FROM utilizadores WHERE numero_estudante = ?`,
        [numero]
    );

    return rows[0] || null;
}

async function porId(id) {
    const [rows] = await pool.query(`SELECT ${CAMPOS} FROM utilizadores WHERE id_utilizador = ?`, [id]);
    return rows[0] || null;
}

// Só existe com AUTH_MODE=dev: entra pelo email, sem palavra-passe
function soEmDev(req, res, next) {
    if (env.authMode !== 'dev') return next(erro.notFound('Disponível só com AUTH_MODE=dev.'));
    next();
}

router.post('/auth/entrar', soEmDev, asyncHandler(async (req, res) => {
    const email = v.texto(
        (req.body || {}).email,
        'email',
        {
            obrigatorio: true,
            max: 150
        }
    ).toLowerCase();

    const formatoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!formatoEmail.test(email)) {
        throw erro.badRequest('O endereço de email é inválido.');
    }

    const utilizador = await porEmail(email);

    if (!utilizador) {
        throw erro.notFound('Não existe nenhuma conta com esse email.');
    }

    if (utilizador.estado !== 'ativo') {
        throw erro.forbidden('A conta está inativa ou suspensa.');
    }

    const token = env.jwt.secret
        ? jwt.sign(
            {
                id: utilizador.id_utilizador,
                perfil: utilizador.tipo_utilizador
            },
            env.jwt.secret,
            {
                expiresIn: env.jwt.expiresIn
            }
        )
        : null;

    return ok(res, { ...utilizador, token });
}));

router.post('/auth/registar', asyncHandler(async (req, res) => {
    const b = req.body || {};

    // Validar os dados obrigatórios
    const nome = v.texto(b.nome, 'nome', {
        obrigatorio: true,
        max: 100
    });

    const email = v.texto(b.email, 'email', {
        obrigatorio: true,
        max: 150
    }).toLowerCase();

    const numeroEstudante = v.texto(
    b.numero_estudante,
    'numero_estudante',
    { obrigatorio: true, max: 12 }
    ).toUpperCase();

    const curso = v.texto(b.curso, 'curso', {
        obrigatorio: true,
        max: 100
    });

    const telefone = v.texto(b.telefone, 'telefone', {
        max: 20
    });

    // Validar formato do email
    const formatoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!formatoEmail.test(email)) {
        throw erro.badRequest('O endereço de email é inválido.');
    }

    // Validar palavra-passe
    const palavra = b.palavra;

    if (
        typeof palavra !== 'string' ||
        palavra.length < 8 ||
        !/[A-Za-zÀ-ÿ]/.test(palavra) ||
        !/\d/.test(palavra)
    ) {
        throw erro.badRequest(
            'A palavra-passe deve ter pelo menos 8 caracteres, uma letra e um número.'
        );
    }

    // Verificar se o email já está registado
    const existente = await porEmail(email);

    if (existente) {
        throw erro.conflict('Já existe uma conta com este email.');
    }

    // Verificar se o número de estudante já está registado
    const numeroExistente = await porNumeroEstudante(numeroEstudante);

    if (numeroExistente) {
    throw erro.conflict('Já existe uma conta com este número de estudante.');
    }

    // Proteger a palavra-passe com bcrypt
    const hash = await bcrypt.hash(palavra, 10);

    try {
        const [resultado] = await pool.query(
            `INSERT INTO utilizadores
            (
                nome,
                email,
                password_hash,
                tipo_utilizador,
                telefone,
                numero_estudante,
                curso
            )
            VALUES (?, ?, ?, 'colaborador', ?, ?, ?)`,
            [
                nome,
                email,
                hash,
                telefone,
                numeroEstudante,
                curso
            ]
        );

        const utilizador = await porId(resultado.insertId);

        return ok(res, utilizador, 201);

    } catch (e) {
        // Proteção adicional contra emails duplicados
        if (e.code === 'ER_DUP_ENTRY') {
        throw erro.conflict(
        'O email ou o número de estudante já está associado a outra conta.');
        }

        throw e;
    }
}));

router.get('/utilizadores', autenticar, asyncHandler(async (req, res) => {
    const [rows] = await pool.query(`SELECT ${CAMPOS} FROM utilizadores ORDER BY nome`);
    ok(res, rows);
}));

router.get('/utilizadores/eu', autenticar, asyncHandler(async (req, res) => {
    ok(res, await porId(req.utilizador.id));
}));

module.exports = router;
