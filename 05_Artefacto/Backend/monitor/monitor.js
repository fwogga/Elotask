// Monitor da arquitetura: verifica cada contentor e devolve o estado em JSON.
// Só lê; não liga nem desliga nada. Só responde a um token JWT de administrador.
const http = require('node:http');
const dns = require('node:dns').promises;
const net = require('node:net');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');

const PORTA = 9000;
const LIMITE_MS = 1500;

async function pedidoHttp(url) {
  const inicio = Date.now();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(LIMITE_MS) });
    const texto = await r.text();
    let corpo = null;
    try { corpo = JSON.parse(texto); } catch { /* páginas HTML não são JSON */ }
    return { ok: r.ok, ms: Date.now() - inicio, codigo: r.status, corpo };
  } catch (erro) {
    return { ok: false, ms: Date.now() - inicio, erro: erro.name === 'TimeoutError' ? 'Sem resposta' : 'Não responde' };
  }
}

async function baseDados(host) {
  const inicio = Date.now();
  let ligacao;
  try {
    ligacao = await mysql.createConnection({
      host, user: 'root', password: process.env.DB_PASSWORD, connectTimeout: LIMITE_MS,
    });
    const [[id]] = await ligacao.query('SELECT @@server_id AS servidor, @@read_only AS so_leitura');
    const [[contagem]] = await ligacao.query(
      `SELECT (SELECT COUNT(*) FROM elotask.utilizadores) AS utilizadores,
              (SELECT COUNT(*) FROM elotask.tarefas) AS tarefas,
              (SELECT COUNT(*) FROM elotask.mensagens) AS mensagens`);
    const [escravo] = await ligacao.query('SHOW SLAVE STATUS');
    const s = escravo[0];
    return {
      ok: true,
      ms: Date.now() - inicio,
      servidor_id: id.servidor,
      registos: contagem,
      replicacao: s ? {
        origem: s.Master_Host,
        io: s.Slave_IO_Running === 'Yes',
        sql: s.Slave_SQL_Running === 'Yes',
        atraso_s: s.Seconds_Behind_Master,
        erro: s.Last_IO_Error || s.Last_SQL_Error || null,
      } : null,
    };
  } catch (erro) {
    return { ok: false, ms: Date.now() - inicio, erro: erro.code === 'ER_BAD_DB_ERROR' ? 'Base de dados ainda não criada' : 'Não responde' };
  } finally {
    if (ligacao) ligacao.end().catch(() => {});
  }
}

// O Redis responde a PING com +PONG (protocolo de texto, sem precisar de biblioteca)
function redis(host) {
  const inicio = Date.now();
  return new Promise((resolver) => {
    const s = net.connect({ host, port: 6379 });
    const fim = (r) => { s.destroy(); resolver({ ms: Date.now() - inicio, ...r }); };
    s.setTimeout(LIMITE_MS, () => fim({ ok: false, erro: 'Sem resposta' }));
    s.on('error', () => fim({ ok: false, erro: 'Não responde' }));
    s.on('connect', () => s.write('PING\r\n'));
    s.on('data', (d) => fim(String(d).startsWith('+PONG') ? { ok: true } : { ok: false, erro: 'Resposta inesperada' }));
  });
}

async function servidor(host) {
  const [saude, bd] = await Promise.all([
    pedidoHttp(`http://${host}:3000/api/health`),
    pedidoHttp(`http://${host}:3000/api/health/database`),
  ]);
  return { ...saude, bd_ok: bd.ok };
}

async function ip(host) {
  try { return (await dns.lookup(host)).address; } catch { return null; }
}

async function estado() {
  const nomes = ['frontend1', 'frontend2', 'servidor1', 'servidor2', 'ia1', 'ia2', 'db1', 'db2', 'redis'];
  const [lbFrontend, lbBackend, frontend1, frontend2, servidor1, servidor2, ia1, ia2, db1, db2, cache, ...ips] = await Promise.all([
    pedidoHttp('http://balanceador-frontend/'),
    pedidoHttp('http://balanceador-backend:8081/api/health'),
    pedidoHttp('http://frontend1/'),
    pedidoHttp('http://frontend2/'),
    servidor('servidor1'),
    servidor('servidor2'),
    pedidoHttp('http://ia1:8000/health'),
    pedidoHttp('http://ia2:8000/health'),
    baseDados('db1'),
    baseDados('db2'),
    redis('redis'),
    ...nomes.map(ip),
  ]);
  const limpar = ({ corpo, ...resto }) => resto;
  return {
    gerado_em: new Date().toISOString(),
    nos: {
      'balanceador-frontend': limpar(lbFrontend),
      'balanceador-backend': limpar(lbBackend),
      frontend1: limpar(frontend1), frontend2: limpar(frontend2),
      servidor1: limpar(servidor1), servidor2: limpar(servidor2),
      ia1: limpar(ia1), ia2: limpar(ia2),
      db1, db2,
      redis: cache,
    },
    // Para o dashboard traduzir o cabeçalho X-Servidor (um IP) no nome do contentor
    ips: Object.fromEntries(nomes.map((n, i) => [n, ips[i]])),
  };
}

function eAdministrador(req) {
  const [tipo, token] = String(req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) return false;
  try {
    const dados = jwt.verify(token, process.env.JWT_SECRET);
    return dados.perfil === 'admin';
  } catch {
    return false;
  }
}

http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.writeHead(204).end();

  const enviar = (codigo, dados) => {
    res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(dados));
  };

  if (req.method === 'GET' && req.url === '/saude') return enviar(200, { estado: 'ok' });
  if (req.method !== 'GET' || req.url !== '/estado') return enviar(404, { erro: 'Rota inexistente.' });
  if (!eAdministrador(req)) return enviar(401, { erro: 'Só para administradores.' });

  try {
    enviar(200, await estado());
  } catch (erro) {
    console.error('[monitor] falhou:', erro.message);
    enviar(500, { erro: 'Não foi possível ler o estado.' });
  }
}).listen(PORTA, () => console.log(`Monitor na porta ${PORTA}`));
