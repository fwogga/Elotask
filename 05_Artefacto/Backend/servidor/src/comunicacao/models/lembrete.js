const pool = require('../config/database');

const exec = (db) => db || pool;

/** Lembretes pendentes cuja hora já passou (com título da tarefa). */
async function listarPendentesVencidos(limite = 100, db) {
    const [rows] = await exec(db).query(
        `SELECT l.id_lembrete, l.id_tarefa, l.id_utilizador, l.tipo_lembrete, l.data_lembrete, l.mensagem,
                t.titulo AS titulo_tarefa
           FROM lembretes_prazos l JOIN tarefas t ON t.id_tarefa = l.id_tarefa
          WHERE l.estado = 'pendente' AND l.data_lembrete <= NOW()
          ORDER BY l.data_lembrete LIMIT ?`,
        [limite]
    );
    return rows;
}

/**
 * Participantes de reuniões agendadas que começam nos próximos `minutos` e ainda não receberam
 * o lembrete. Quem recusou o convite fica de fora.
 */
async function listarReunioesAProximar(minutos, limite = 100, db) {
    const [rows] = await exec(db).query(
        `SELECT rp.id_reuniao, rp.id_utilizador, r.titulo, r.data_inicio, r.tipo_reuniao,
                r.link_reuniao, r.localizacao
           FROM reuniao_participantes rp
           JOIN reunioes r ON r.id_reuniao = rp.id_reuniao
          WHERE r.estado = 'agendada'
            AND rp.estado_convite <> 'recusado'
            AND rp.lembrete_enviado IS NULL
            AND r.data_inicio > NOW()
            AND r.data_inicio <= DATE_ADD(NOW(), INTERVAL ? MINUTE)
          ORDER BY r.data_inicio LIMIT ?`,
        [minutos, limite]
    );
    return rows;
}

/**
 * "Reserva" o lembrete de um participante: só uma réplica do servidor consegue mudar
 * lembrete_enviado de NULL para a hora atual. Devolve 1 se foi esta, 0 se outra já o fez.
 */
async function reservarLembreteReuniao(idReuniao, idUtilizador, db) {
    const [r] = await exec(db).query(
        `UPDATE reuniao_participantes SET lembrete_enviado = NOW()
          WHERE id_reuniao = ? AND id_utilizador = ? AND lembrete_enviado IS NULL`,
        [idReuniao, idUtilizador]
    );
    return r.affectedRows;
}

/** Se a notificação falhar, liberta a reserva para se tentar de novo no ciclo seguinte. */
async function libertarLembreteReuniao(idReuniao, idUtilizador, db) {
    await exec(db).query(
        'UPDATE reuniao_participantes SET lembrete_enviado = NULL WHERE id_reuniao = ? AND id_utilizador = ?',
        [idReuniao, idUtilizador]
    );
}

/**
 * Cria os lembretes de prazos que ainda não existem, para cada responsável de cada tarefa ativa:
 *  - prazo_proximo: o prazo é amanhã;
 *  - prazo_hoje: o prazo é hoje;
 *  - prazo_ultrapassado: o prazo passou há 7 dias ou menos (para não inundar com tarefas antigas).
 * A chave única (id_tarefa, id_utilizador, tipo_lembrete) e o INSERT IGNORE garantem que cada
 * lembrete só é criado uma vez, mesmo que as duas réplicas corram isto ao mesmo tempo.
 */
async function gerarLembretesPrazos(db) {
    const [r] = await exec(db).query(
        `INSERT IGNORE INTO lembretes_prazos (id_tarefa, id_utilizador, tipo_lembrete, data_lembrete, mensagem)
         SELECT t.id_tarefa, tr.id_utilizador,
                CASE
                  WHEN t.prazo = CURDATE() + INTERVAL 1 DAY THEN 'prazo_proximo'
                  WHEN t.prazo = CURDATE() THEN 'prazo_hoje'
                  ELSE 'prazo_ultrapassado'
                END,
                NOW(),
                CASE
                  WHEN t.prazo = CURDATE() + INTERVAL 1 DAY
                    THEN CONCAT('A tarefa "', t.titulo, '" termina amanhã (', t.prazo, ').')
                  WHEN t.prazo = CURDATE()
                    THEN CONCAT('A tarefa "', t.titulo, '" termina hoje.')
                  ELSE CONCAT('O prazo da tarefa "', t.titulo, '" terminou a ', t.prazo, '.')
                END
           FROM tarefas t
           JOIN tarefa_responsaveis tr ON tr.id_tarefa = t.id_tarefa
          WHERE t.estado_registo = 'ativo'
            AND t.estado IN ('pendente', 'em_curso')
            AND t.prazo BETWEEN CURDATE() - INTERVAL 7 DAY AND CURDATE() + INTERVAL 1 DAY`
    );
    return r.affectedRows;
}

/** Lembretes ainda por enviar de tarefas que entretanto foram concluídas, canceladas ou eliminadas. */
async function cancelarDeTarefasFechadas(db) {
    const [r] = await exec(db).query(
        `UPDATE lembretes_prazos l
           JOIN tarefas t ON t.id_tarefa = l.id_tarefa
            SET l.estado = 'cancelado'
          WHERE l.estado = 'pendente'
            AND (t.estado IN ('concluida', 'cancelada') OR t.estado_registo = 'inativo')`
    );
    return r.affectedRows;
}

/**
 * "Reserva" o envio: passa de pendente para enviado só se ainda estiver pendente.
 * Devolve 1 se foi esta réplica a reservar e 0 se outra já o fez (evita envios duplicados).
 */
async function marcarEnviado(idLembrete, db) {
    const [r] = await exec(db).query(
        `UPDATE lembretes_prazos SET estado = 'enviado', data_envio = NOW()
          WHERE id_lembrete = ? AND estado = 'pendente'`,
        [idLembrete]
    );
    return r.affectedRows;
}

/** A notificação falhou depois de reservada: fica "falhado" para se poder investigar. */
async function marcarFalhado(idLembrete, db) {
    await exec(db).query(
        `UPDATE lembretes_prazos SET estado = 'falhado', data_envio = NULL WHERE id_lembrete = ?`,
        [idLembrete]
    );
}

async function listarPorUtilizador(idUtilizador, db) {
    const [rows] = await exec(db).query(
        `SELECT l.id_lembrete, l.id_tarefa, t.titulo AS titulo_tarefa, l.tipo_lembrete, l.data_lembrete,
                l.mensagem, l.estado, l.data_envio
           FROM lembretes_prazos l JOIN tarefas t ON t.id_tarefa = l.id_tarefa
          WHERE l.id_utilizador = ? ORDER BY l.data_lembrete DESC`,
        [idUtilizador]
    );
    return rows;
}

module.exports = {
    listarPendentesVencidos, marcarEnviado, marcarFalhado, listarPorUtilizador,
    gerarLembretesPrazos, cancelarDeTarefasFechadas,
    listarReunioesAProximar, reservarLembreteReuniao, libertarLembreteReuniao
};