use elotask;


SELECT
    VERSION() AS versao_mysql,
    @@hostname AS servidor,
    @@port AS porta,
    DATABASE() AS base_selecionada;
    
    SELECT COUNT(*) AS total_tabelas
FROM information_schema.tables
WHERE table_schema = 'elotask'
AND table_type = 'BASE TABLE';

SHOW TABLES FROM elotask;

SELECT
    TABLE_NAME,
    ENGINE
FROM information_schema.tables
WHERE TABLE_SCHEMA = 'elotask'
AND TABLE_TYPE = 'BASE TABLE';

select * from utilizadores;

SELECT
    id_tarefa,
    titulo,
    prioridade,
    prazo
FROM tarefas
WHERE id_tarefa = 11;

SELECT
    id_sugestao,
    id_tarefa,
    prioridade_atual,
    prioridade_sugerida,
    estado
FROM sugestoes_organizacao
WHERE id_sugestao = 6;

SHOW COLUMNS FROM utilizadores LIKE 'tipo_utilizador';

ALTER TABLE utilizadores
MODIFY COLUMN tipo_utilizador
ENUM('admin', 'gestor', 'colaborador', 'estudante')
NOT NULL DEFAULT 'colaborador';

SELECT
    r.id_reuniao,
    r.titulo,
    r.data_inicio,
    r.data_fim,
    r.estado,
    rp.id_utilizador,
    rp.estado_convite
FROM reunioes r
INNER JOIN reuniao_participantes rp
    ON rp.id_reuniao = r.id_reuniao
ORDER BY r.data_inicio DESC;

SELECT
    id_evento,
    id_criador,
    tipo_evento,
    data_inicio,
    data_fim
FROM eventos_calendario
ORDER BY data_inicio DESC;

SELECT
    r.id_reuniao,
    r.titulo,
    r.data_inicio,
    r.data_fim,
    r.estado,
    rp.id_utilizador,
    rp.estado_convite
FROM reunioes r
INNER JOIN reuniao_participantes rp
    ON rp.id_reuniao = r.id_reuniao
WHERE r.data_fim > NOW()
  AND r.estado = 'agendada'
ORDER BY r.data_inicio;

SELECT
    id_evento,
    id_criador,
    tipo_evento,
    data_inicio,
    data_fim
FROM eventos_calendario
WHERE data_fim > NOW()
ORDER BY data_inicio;

SELECT
    r.id_reuniao,
    r.titulo,
    r.data_inicio,
    r.data_fim,
    r.estado,
    rp.id_utilizador,
    rp.estado_convite
FROM reunioes r
INNER JOIN reuniao_participantes rp
    ON rp.id_reuniao = r.id_reuniao
WHERE r.data_inicio >= NOW()
ORDER BY r.data_inicio;

SELECT
    r.id_reuniao,
    r.titulo,
    r.data_inicio,
    r.data_fim,
    rp.id_utilizador,
    rp.estado_convite
FROM reunioes r
JOIN reuniao_participantes rp
    ON rp.id_reuniao = r.id_reuniao
WHERE DATE(r.data_inicio) = '2026-12-11'
ORDER BY r.id_reuniao, rp.id_utilizador;

SELECT
    rp.id_utilizador,
    r.id_reuniao,
    r.titulo,
    r.data_inicio,
    r.data_fim,
    rp.estado_convite
FROM reuniao_participantes rp
JOIN reunioes r
    ON r.id_reuniao = rp.id_reuniao
WHERE rp.id_utilizador IN (2, 8)
  AND rp.estado_convite <> 'recusado'
  AND r.estado IN ('agendada', 'em_curso')
  AND r.data_inicio < '2026-12-11 12:00:00'
  AND r.data_fim > '2026-12-11 09:00:00'
ORDER BY rp.id_utilizador, r.data_inicio;

SELECT
    id_reuniao,
    titulo,
    data_inicio,
    data_fim,
    estado
FROM reunioes
WHERE id_reuniao = 5;

SELECT
    rp.id_reuniao,
    rp.id_utilizador,
    u.nome,
    rp.estado_convite
FROM reuniao_participantes rp
JOIN utilizadores u
    ON u.id_utilizador = rp.id_utilizador
WHERE rp.id_reuniao = 5;

SELECT
    id_reuniao,
    titulo,
    data_inicio,
    data_fim,
    estado
FROM reunioes
ORDER BY id_reuniao DESC
LIMIT 5;

SELECT
    r.id_reuniao,
    r.titulo,
    r.data_inicio,
    r.data_fim,
    u.id_utilizador,
    u.nome,
    rp.estado AS estado_participacao
FROM reunioes r
JOIN reuniao_participantes rp
    ON r.id_reuniao = rp.id_reuniao
JOIN utilizadores u
    ON rp.id_utilizador = u.id_utilizador
WHERE r.id_reuniao = (
    SELECT MAX(id_reuniao)
    FROM reunioes
)
ORDER BY u.nome;

USE elotask;

SHOW TABLES;

SELECT
    r.id_reuniao,
    r.titulo,
    r.data_inicio,
    r.data_fim,
    u.id_utilizador,
    u.nome,
    rp.estado_convite AS estado_participacao
FROM reunioes r
JOIN reuniao_participantes rp
    ON r.id_reuniao = rp.id_reuniao
JOIN utilizadores u
    ON rp.id_utilizador = u.id_utilizador
WHERE r.id_reuniao = (
    SELECT MAX(id_reuniao)
    FROM reunioes
)
ORDER BY u.nome;

DESCRIBE reuniao_participantes;

SELECT
    id_tarefa,
    titulo,
    prioridade,
    prazo
FROM tarefas
WHERE id_tarefa = 10;

SELECT id_reuniao, titulo, data_criacao
FROM reunioes
WHERE titulo = 'Reunião de planeamento da Nova Plataforma';

SELECT
    id_decisao,
    id_reuniao,
    descricao,
    id_responsavel,
    estado_validacao
FROM decisoes_reuniao
WHERE id_reuniao = 6
ORDER BY id_decisao;

SELECT
    id_resumo,
    id_reuniao,
    conteudo_resumo,
    modelo_ia
FROM resumos_reunioes
WHERE id_reuniao = 6;

select * from utilizadores;

SELECT id_utilizador, nome, email
FROM utilizadores
WHERE email IN (
    'teste.ia1@elotask.pt',
    'teste.ia2@elotask.pt'
);

SELECT *
FROM reunioes
WHERE id_reuniao = 7;

SELECT *
FROM reuniao_participantes
WHERE id_reuniao = 7;