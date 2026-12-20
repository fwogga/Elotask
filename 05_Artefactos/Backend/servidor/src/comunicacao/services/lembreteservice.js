const lembreteModel = require('../models/lembrete');
const notificacaoService = require('./notificacaoservice');
const env = require('../config/env');

const TITULOS = {
    prazo_proximo: 'Prazo próximo',
    prazo_hoje: 'Prazo hoje',
    prazo_ultrapassado: 'Prazo ultrapassado'
};

const ESTADOS = ['pendente', 'enviado', 'cancelado', 'falhado'];

// ---------------------------------------------------------------------------
// Consulta (API): cada utilizador só vê os SEUS lembretes
// ---------------------------------------------------------------------------

async function listarMeus(idUtilizador, { estado } = {}) {
    const lembretes = await lembreteModel.listarPorUtilizador(idUtilizador);
    return estado ? lembretes.filter((l) => l.estado === estado) : lembretes;
}

// ---------------------------------------------------------------------------
// Envio (processo em segundo plano): transforma lembretes vencidos em notificações
// ---------------------------------------------------------------------------

/**
 * Lembretes de prazos, em três fases:
 * 1. cancela os lembretes pendentes de tarefas que já foram concluídas, canceladas ou eliminadas;
 * 2. cria os lembretes que faltam (prazo amanhã, hoje ou ultrapassado);
 * 3. envia os pendentes. Primeiro reserva o lembrete (pendente -> enviado) e só depois
 *    cria a notificação: se as duas réplicas apanharem o mesmo lembrete, só uma o envia.
 *    Se a notificação falhar, o lembrete fica "falhado" e o ciclo continua com os restantes.
 * Devolve quantos foram enviados e quantos falharam.
 */
async function processarVencidos() {
    await lembreteModel.cancelarDeTarefasFechadas();
    await lembreteModel.gerarLembretesPrazos();

    const vencidos = await lembreteModel.listarPendentesVencidos(100);
    let enviados = 0;
    let falhados = 0;

    for (const l of vencidos) {
        if (!(await lembreteModel.marcarEnviado(l.id_lembrete))) continue; // outra réplica já o enviou
        try {
            await notificacaoService.criar({
                idUtilizador: l.id_utilizador,
                tipo: 'prazo',
                titulo: TITULOS[l.tipo_lembrete] || 'Lembrete de prazo',
                mensagem: l.mensagem,
                entidadeTipo: 'tarefa',
                entidadeId: l.id_tarefa
            });
            enviados += 1;
        } catch (e) {
            console.error(`[lembretes] falha no lembrete ${l.id_lembrete}:`, e.message);
            await lembreteModel.marcarFalhado(l.id_lembrete).catch(() => {});
            falhados += 1;
        }
    }
    return { enviados, falhados };
}

/**
 * Lembretes de reuniões: avisa cada participante X minutos antes do início.
 * Primeiro reserva o lembrete na base de dados (UPDATE ... WHERE lembrete_enviado IS NULL)
 * e só depois cria a notificação. Assim, mesmo que as duas réplicas corram este ciclo
 * ao mesmo tempo, cada participante recebe o lembrete uma única vez.
 */
async function processarReunioes() {
    const minutos = env.lembretes.reuniaoMin;
    const aProximar = await lembreteModel.listarReunioesAProximar(minutos, 100);
    let enviados = 0;
    let falhados = 0;

    for (const r of aProximar) {
        if (!(await lembreteModel.reservarLembreteReuniao(r.id_reuniao, r.id_utilizador))) continue; // outra réplica já enviou

        const hora = String(r.data_inicio).slice(11, 16);
        const onde = r.tipo_reuniao === 'online'
            ? (r.link_reuniao ? ` Ligação: ${r.link_reuniao}` : '')
            : (r.localizacao ? ` Local: ${r.localizacao}` : '');
        try {
            await notificacaoService.criar({
                idUtilizador: r.id_utilizador,
                tipo: 'reuniao',
                titulo: 'Reunião a começar',
                mensagem: `A reunião "${r.titulo}" começa às ${hora}.${onde}`,
                entidadeTipo: 'reuniao',
                entidadeId: r.id_reuniao
            });
            enviados += 1;
        } catch (e) {
            console.error(`[lembretes] falha no lembrete da reunião ${r.id_reuniao}:`, e.message);
            await lembreteModel.libertarLembreteReuniao(r.id_reuniao, r.id_utilizador).catch(() => {});
            falhados += 1;
        }
    }
    return { enviados, falhados };
}

// ---------------------------------------------------------------------------
// Arranque do ciclo (chamado uma vez pelo server.js)
// ---------------------------------------------------------------------------

/** Liga o ciclo periódico. Devolve uma função que o pára (ou null se estiver desligado no .env). */
function iniciar() {
    if (!env.lembretes.ativos) {
        console.log('[lembretes] desativados (LEMBRETES_ATIVOS=false)');
        return null;
    }

    let aCorrer = false; // evita dois ciclos ao mesmo tempo se um demorar mais do que o intervalo
    const ciclo = async () => {
        if (aCorrer) return;
        aCorrer = true;
        try {
            const { enviados, falhados } = await processarVencidos();
            if (enviados || falhados) console.log(`[lembretes] enviados: ${enviados}, falhados: ${falhados}`);
            const reunioes = await processarReunioes();
            if (reunioes.enviados || reunioes.falhados) {
                console.log(`[lembretes] reuniões — enviados: ${reunioes.enviados}, falhados: ${reunioes.falhados}`);
            }
        } catch (e) {
            console.error('[lembretes] erro no ciclo:', e.message);
        } finally {
            aCorrer = false;
        }
    };

    const temporizador = setInterval(ciclo, env.lembretes.intervaloS * 1000);
    temporizador.unref(); // não impede o servidor de terminar
    ciclo(); // primeira verificação logo no arranque
    console.log(`[lembretes] ativos (verificação de ${env.lembretes.intervaloS} em ${env.lembretes.intervaloS} s)`);
    return () => clearInterval(temporizador);
}

module.exports = { ESTADOS, listarMeus, processarVencidos, processarReunioes, iniciar };