const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const { createClient } = require('redis');
const env = require('../config/env');
const { identificarUtilizador } = require('../middleware/auth');
const notificacaoService = require('../services/notificacaoservice');
const mensagemService = require('../services/mensagemservice');
const chamadas = require('./chamadas');

/**
 * Liga o Socket.IO ao Redis para funcionar com várias réplicas do servidor.
 * Cada réplica publica no Redis os eventos que emite, e o Redis entrega-os às outras.
 * Assim, io.to('utilizador:3').emit(...) chega ao utilizador 3 em qualquer réplica.
 * - Não bloqueia o arranque: enquanto o Redis não responde, os eventos ficam só nesta réplica.
 * - Se o Redis cair, o cliente volta a tentar ligar-se sozinho (até 2 s entre tentativas).
 * - Sem REDIS_URL no .env, funciona como antes (só dentro da mesma réplica).
 */
function ligarRedis(io) {
    if (!env.redisUrl) {
        console.log('[socket.io] sem REDIS_URL: os eventos só chegam a quem está nesta réplica');
        return;
    }

    const pub = createClient({
        url: env.redisUrl,
        socket: { reconnectStrategy: (tentativas) => Math.min(tentativas * 200, 2000) }
    });
    const sub = pub.duplicate();

    // Sem este "error", uma falha do Redis faria o servidor terminar.
    // Avisa só uma vez enquanto o Redis estiver em baixo (o cliente continua a tentar ligar-se).
    let emBaixo = false;
    const aoErro = (e) => {
        if (emBaixo) return;
        emBaixo = true;
        const motivo = e.code || e.message || (e.errors && e.errors[0] && e.errors[0].code) || 'sem resposta';
        console.error(`[redis] sem ligação a ${env.redisUrl} (${motivo}); a tentar de novo em segundo plano...`);
    };
    const aoLigar = () => {
        if (emBaixo) console.log('[redis] ligação restabelecida');
        emBaixo = false;
    };
    pub.on('error', aoErro);
    sub.on('error', aoErro);
    pub.on('ready', aoLigar);

    Promise.all([pub.connect(), sub.connect()])
        .then(() => {
            io.adapter(createAdapter(pub, sub));
            console.log(`[socket.io] adaptador Redis ativo (${env.redisUrl})`);
        })
        .catch((e) => console.error('[socket.io] não foi possível ligar ao Redis:', e.message));
}

/**
 * Liga o Socket.IO ao servidor HTTP.
 * Autenticação no handshake (igual à da API REST):
 *   - produção:  io(url, { auth: { token: '<JWT>' } })
 *   - AUTH_MODE=dev (testes):  io(url, { auth: { userId: 2 } })
 * Cada utilizador entra automaticamente na sua sala pessoal "utilizador:<id>".
 */
function iniciarSockets(servidorHttp) {
    const io = new Server(servidorHttp, {
        cors: { origin: env.corsOrigins.includes('*') ? true : env.corsOrigins },
        maxHttpBufferSize: 128 * 1024 // a sinalização é pequena (o serviço limita a 64 KB)
    });

    ligarRedis(io);

    // Só entra quem se identificar; a identidade vem do token, nunca de dados enviados pelo cliente depois
    io.use(async (socket, next) => {
        try {
            const auth = socket.handshake.auth || {};
            socket.utilizador = await identificarUtilizador({
                token: auth.token || null,
                devUserId: auth.userId ?? socket.handshake.headers['x-user-id']
            });
            next();
        } catch (e) {
            next(new Error(e.message || 'Não autenticado.'));
        }
    });

    io.on('connection', (socket) => {
        socket.join(chamadas.sala(socket.utilizador.id));
        socket.emit('ligado', { id_utilizador: socket.utilizador.id, nome: socket.utilizador.nome });
        chamadas.registarHandlers(io, socket);
    });

    // Eventos de chamadas (tocar, entrar, sair, terminar) e notificações em tempo real
    chamadas.ligarEventosDoServico(io);
    notificacaoService.definirEmissor((idUtilizador, notificacao) => {
        io.to(chamadas.sala(idUtilizador)).emit('notificacao:nova', notificacao);
    });

    // Mensagens novas em tempo real: uma só emissão para as salas de todos os membros
    mensagemService.definirEmissor((idsUtilizadores, dados) => {
        io.to(idsUtilizadores.map(chamadas.sala)).emit('mensagem:nova', dados);
    });

    return io;
}

module.exports = { iniciarSockets };
