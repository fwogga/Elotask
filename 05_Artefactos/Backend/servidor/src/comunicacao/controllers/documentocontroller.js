const fs = require('fs');
const pool = require('../config/database');
const notificacaoService = require('../services/notificacaoservice');
const { descreverDocumento, removerFicheiros, apagarCaminhos, resolverCaminhoSeguro } = require('../middleware/upload');
const { erro } = require('../utils/httpError');

// Documentos dos projetos (tabela `documentos`).
// - Sem projeto: documento pessoal, só o autor o vê.
// - Com projeto: veem-no o criador e os membros ativos do projeto.
// - Mudar o nome ou apagar: o autor, o criador do projeto ou o administrador.

const ok = (res, dados, status = 200) => res.status(status).json({ sucesso: true, dados });

const CAMPOS = `d.id_documento, d.nome AS nome_ficheiro, d.tamanho_bytes, d.tipo_mime, d.id_projeto,
                d.id_utilizador AS id_autor, u.nome AS nome_autor, d.data_upload AS data_envio, d.caminho_ficheiro`;

const semCaminho = ({ caminho_ficheiro, id_criador_projeto, ...resto }) => resto;

/** Content-Disposition seguro para nomes com acentos/aspas. */
function disposicao(nome) {
    const ascii = nome.replace(/[^\x20-\x7e]|["\\]/g, '_');
    const utf8 = encodeURIComponent(nome).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

async function projetoDoUtilizador(idProjeto, utilizador) {
    const [rows] = await pool.query(
        `SELECT p.id_projeto, p.nome, p.id_criador,
                EXISTS(SELECT 1 FROM projeto_membros pm
                        WHERE pm.id_projeto = p.id_projeto AND pm.id_utilizador = ? AND pm.estado = 'ativo') AS membro
           FROM projetos p WHERE p.id_projeto = ?`,
        [utilizador.id, idProjeto]
    );
    const p = rows[0];
    if (!p) throw erro.notFound('Projeto não encontrado.');
    const acesso = utilizador.tipo === 'admin' || p.id_criador === utilizador.id || Boolean(p.membro);
    if (!acesso) throw erro.forbidden('Só os membros do projeto podem ver os seus documentos.');
    return p;
}

/** Documento a que o utilizador tem acesso; quem não tem acesso recebe 404 (não revela que existe). */
async function obterComAcesso(idDocumento, utilizador) {
    const [rows] = await pool.query(
        `SELECT ${CAMPOS}, p.id_criador AS id_criador_projeto
           FROM documentos d
           JOIN utilizadores u ON u.id_utilizador = d.id_utilizador
           LEFT JOIN projetos p ON p.id_projeto = d.id_projeto
          WHERE d.id_documento = ?`,
        [idDocumento]
    );
    const d = rows[0];
    if (!d) throw erro.notFound('Documento não encontrado.');
    if (utilizador.tipo === 'admin' || d.id_autor === utilizador.id) return d;
    if (d.id_projeto) {
        await projetoDoUtilizador(d.id_projeto, utilizador).catch(() => { throw erro.notFound('Documento não encontrado.'); });
        return d;
    }
    throw erro.notFound('Documento não encontrado.');
}

function podeGerir(d, utilizador) {
    return utilizador.tipo === 'admin' || d.id_autor === utilizador.id || d.id_criador_projeto === utilizador.id;
}

async function listar(req, res) {
    const eu = req.utilizador;
    const filtroProjeto = req.query.projeto ? Number(req.query.projeto) : null;
    const condicaoAcesso = eu.tipo === 'admin'
        ? '1 = 1'
        : `(d.id_utilizador = ?
            OR d.id_projeto IN (SELECT id_projeto FROM projetos WHERE id_criador = ?)
            OR d.id_projeto IN (SELECT id_projeto FROM projeto_membros WHERE id_utilizador = ? AND estado = 'ativo'))`;
    const params = eu.tipo === 'admin' ? [] : [eu.id, eu.id, eu.id];
    // Os documentos pessoais de outras pessoas nunca aparecem, nem ao administrador
    let sql = `SELECT ${CAMPOS} FROM documentos d JOIN utilizadores u ON u.id_utilizador = d.id_utilizador
                WHERE ${condicaoAcesso} AND (d.id_projeto IS NOT NULL OR d.id_utilizador = ?)`;
    params.push(eu.id);
    if (filtroProjeto) {
        sql += ' AND d.id_projeto = ?';
        params.push(filtroProjeto);
    }
    const [rows] = await pool.query(`${sql} ORDER BY d.data_upload DESC, d.id_documento DESC`, params);
    ok(res, rows.map(semCaminho));
}

async function criar(req, res) {
    const ficheiro = req.file ? descreverDocumento(req.file) : null;
    try {
        if (!ficheiro) throw erro.badRequest('Envie um ficheiro (multipart/form-data, campo "ficheiro").');
        const idProjeto = req.body.id_projeto ? Number(req.body.id_projeto) : null;
        if (req.body.id_projeto && !(Number.isInteger(idProjeto) && idProjeto > 0)) throw erro.badRequest('id_projeto inválido.');
        const projeto = idProjeto ? await projetoDoUtilizador(idProjeto, req.utilizador) : null;

        const [r] = await pool.query(
            `INSERT INTO documentos (id_utilizador, id_projeto, nome, caminho_ficheiro, tipo_mime, tamanho_bytes)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [req.utilizador.id, idProjeto, ficheiro.nome, ficheiro.caminho_ficheiro, ficheiro.tipo_mime, ficheiro.tamanho_bytes]
        );
        const documento = await obterComAcesso(r.insertId, req.utilizador);
        if (projeto) avisarMembros(projeto, documento, req.utilizador).catch((e) => console.error('[documentos] aviso falhou:', e.message));
        ok(res, semCaminho(documento), 201);
    } catch (e) {
        if (req.file) await removerFicheiros([req.file]);
        throw e;
    }
}

// Notificação para os outros membros do projeto (não bloqueia a resposta)
async function avisarMembros(projeto, documento, autor) {
    const [membros] = await pool.query(
        `SELECT id_utilizador FROM projeto_membros WHERE id_projeto = ? AND estado = 'ativo'
         UNION SELECT id_criador FROM projetos WHERE id_projeto = ?`,
        [projeto.id_projeto, projeto.id_projeto]
    );
    for (const { id_utilizador } of membros) {
        if (id_utilizador === autor.id) continue;
        await notificacaoService.criar({
            idUtilizador: id_utilizador,
            tipo: 'documento',
            titulo: 'Novo documento',
            mensagem: `${autor.nome} carregou «${documento.nome_ficheiro}» em ${projeto.nome}.`,
            entidadeTipo: 'documento',
            entidadeId: documento.id_documento
        });
    }
}

async function descarregar(req, res, next) {
    const d = await obterComAcesso(Number(req.params.idDocumento), req.utilizador);
    const caminho = resolverCaminhoSeguro(d.caminho_ficheiro);
    if (!caminho || !fs.existsSync(caminho)) throw erro.notFound('O ficheiro já não existe no servidor.');
    res.set({
        'Content-Type': d.tipo_mime || 'application/octet-stream',
        'Content-Disposition': disposicao(d.nome_ficheiro),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store'
    });
    res.sendFile(caminho, (err) => {
        if (err && !res.headersSent) next(err);
    });
}

async function renomear(req, res) {
    const d = await obterComAcesso(Number(req.params.idDocumento), req.utilizador);
    if (!podeGerir(d, req.utilizador)) throw erro.forbidden('Só o autor, o criador do projeto ou o administrador pode mudar o nome.');
    const nome = String(req.body?.nome_ficheiro ?? '').trim().replace(/[\\/\u0000-\u001f\u007f]/g, '');
    if (!nome) throw erro.badRequest('O nome não pode ficar vazio.');
    if (nome.length > 255) throw erro.badRequest('O nome tem no máximo 255 caracteres.');
    await pool.query('UPDATE documentos SET nome = ? WHERE id_documento = ?', [nome, d.id_documento]);
    ok(res, semCaminho(await obterComAcesso(d.id_documento, req.utilizador)));
}

async function eliminar(req, res) {
    const d = await obterComAcesso(Number(req.params.idDocumento), req.utilizador);
    if (!podeGerir(d, req.utilizador)) throw erro.forbidden('Só o autor, o criador do projeto ou o administrador pode apagar.');
    await pool.query('DELETE FROM documentos WHERE id_documento = ?', [d.id_documento]);
    await apagarCaminhos([d.caminho_ficheiro]);
    ok(res, { id_documento: d.id_documento });
}

module.exports = { listar, criar, descarregar, renomear, eliminar };
