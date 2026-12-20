// Monitor da arquitetura: verifica cada contentor e devolve o estado em JSON.
// Só lê; não liga nem desliga nada. Só responde a um token JWT de administrador.
const http = require('node:http');
const https = require('node:https');
const dns = require('node:dns').promises;
const net = require('node:net');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');

const PORTA = 9000;
const LIMITE_MS = 1500;

// Os nomes dos contentores são resolvidos uma vez por verificação, com limite de tempo e sem usar
// o getaddrinfo do sistema: com um contentor parado, o nome dele pode demorar segundos a falhar e
// isso atrasava todas as outras verificações (que ficavam vermelhas sem estarem em baixo).
const resolvedor = new dns.Resolver({ timeout: 1000, tries: 1 });

async function resolverNome(host) {
  try { return (await resolvedor.resolve4(host))[0]; } catch { return null; }
}

const PARADO = { ok: false, ms: 0, erro: 'Parado' };

// Pedido HTTP(S) ao IP já resolvido; o nome continua no URL para o certificado HTTPS ser validado
function pedidoHttp(url, ip) {
  if (!ip) return Promise.resolve({ ...PARADO });
  const inicio = Date.now();
  const u = new URL(url);
  const modulo = u.protocol === 'https:' ? https : http;
  const lookup = (_nome, opcoes, cb) => (opcoes && opcoes.all ? cb(null, [{ address: ip, family: 4 }]) : cb(null, ip, 4));
  return new Promise((resolver) => {
    let terminado = false;
    let limite = null;
    const fim = (r) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(limite);
      resolver({ ms: Date.now() - inicio, ...r });
    };
    const pedido = modulo.get(u, { lookup }, (res) => {
      let texto = '';
      res.setEncoding('utf8');
      res.on('data', (parte) => { texto += parte; });
      res.on('end', () => {
        let corpo = null;
        try { corpo = JSON.parse(texto); } catch { /* páginas HTML não são JSON */ }
        fim({ ok: res.statusCode >= 200 && res.statusCode < 300, codigo: res.statusCode, corpo });
      });
      res.on('error', () => fim({ ok: false, erro: 'Não responde' }));
    });
    limite = setTimeout(() => { fim({ ok: false, erro: 'Sem resposta' }); pedido.destroy(); }, LIMITE_MS);
    pedido.on('error', () => fim({ ok: false, erro: 'Não responde' }));
  });
}

async function baseDados(ip) {
  if (!ip) return { ...PARADO };
  const inicio = Date.now();
  let ligacao;
  try {
    ligacao = await mysql.createConnection({
      host: ip, user: 'root', password: process.env.DB_PASSWORD, connectTimeout: LIMITE_MS,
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
function redis(ip) {
  if (!ip) return Promise.resolve({ ...PARADO });
  const inicio = Date.now();
  return new Promise((resolver) => {
    const s = net.connect({ host: ip, port: 6379 });
    const fim = (r) => { s.destroy(); resolver({ ms: Date.now() - inicio, ...r }); };
    s.setTimeout(LIMITE_MS, () => fim({ ok: false, erro: 'Sem resposta' }));
    s.on('error', () => fim({ ok: false, erro: 'Não responde' }));
    s.on('connect', () => s.write('PING\r\n'));
    s.on('data', (d) => fim(String(d).startsWith('+PONG') ? { ok: true } : { ok: false, erro: 'Resposta inesperada' }));
  });
}

async function servidor(host, ip) {
  const [saude, bd] = await Promise.all([
    pedidoHttp(`http://${host}:3000/api/health`, ip),
    pedidoHttp(`http://${host}:3000/api/health/database`, ip),
  ]);
  return { ...saude, bd_ok: bd.ok };
}

async function estado() {
  const nomes = ['frontend1', 'frontend2', 'servidor1', 'servidor2', 'ia1', 'ia2', 'db1', 'db2', 'redis'];
  const todos = ['balanceador-frontend', 'balanceador-backend', ...nomes];
  const ip = Object.fromEntries(await Promise.all(todos.map(async (n) => [n, await resolverNome(n)])));
  const [lbFrontend, lbBackend, frontend1, frontend2, servidor1, servidor2, ia1, ia2, db1, db2, cache] = await Promise.all([
    pedidoHttp('https://balanceador-frontend/', ip['balanceador-frontend']),
    pedidoHttp('https://balanceador-backend:8081/api/health', ip['balanceador-backend']),
    pedidoHttp('http://frontend1/', ip.frontend1),
    pedidoHttp('http://frontend2/', ip.frontend2),
    servidor('servidor1', ip.servidor1),
    servidor('servidor2', ip.servidor2),
    pedidoHttp('http://ia1:8000/health', ip.ia1),
    pedidoHttp('http://ia2:8000/health', ip.ia2),
    baseDados(ip.db1),
    baseDados(ip.db2),
    redis(ip.redis),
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
    ips: Object.fromEntries(nomes.map((n) => [n, ip[n]])),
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
