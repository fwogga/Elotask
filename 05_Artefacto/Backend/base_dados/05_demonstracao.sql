-- Dados para a defesa final (18/12/2026): o Grupo 09 a usar o EloTask para fazer o próprio EloTask.
-- As datas são relativas ao dia em que a base de dados é criada (CURDATE()), por isso a
-- demonstração tem sempre tarefas atrasadas, para hoje, para amanhã e reuniões a seguir.
-- Corre depois de 01 a 04. Palavra-passe de todos: elotask123.
-- Se a equipa "Grupo 09" já existir, não faz nada.

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS dados_demonstracao;

DELIMITER $$
CREATE PROCEDURE dados_demonstracao()
proc: BEGIN
  IF EXISTS (SELECT 1 FROM equipas WHERE nome = 'Grupo 09') THEN
    SELECT 'Os dados da demonstração já existem: nada a fazer.' AS resultado;
    LEAVE proc;
  END IF;

  START TRANSACTION;

  SET @hash = '$2b$10$uI7sdOSTE6vAh11J.UOJuOcnoRni8XnDaRGwAqZG9wconHdIT9J5q';
  SET @hoje = CURDATE();

  -- --- Pessoas -----------------------------------------------------------------
  INSERT INTO utilizadores (nome, email, password_hash, tipo_utilizador, telefone, numero_estudante, curso, cargo, estado, data_criacao)
  VALUES ('Miguel Almeida', 'miguel.almeida@elotask.pt', @hash, 'colaborador', '914567890', '20240206', 'Engenharia Informática', 'Frontend', 'ativo', @hoje - INTERVAL 60 DAY);
  SET @miguel = LAST_INSERT_ID();
  INSERT INTO utilizadores (nome, email, password_hash, tipo_utilizador, telefone, numero_estudante, curso, cargo, estado, data_criacao)
  VALUES ('Cássia Baptista', 'cassia.baptista@elotask.pt', @hash, 'colaborador', '912345678', '20231704', 'Engenharia Informática', 'Frontend', 'ativo', @hoje - INTERVAL 60 DAY);
  SET @cassia = LAST_INSERT_ID();
  INSERT INTO utilizadores (nome, email, password_hash, tipo_utilizador, telefone, numero_estudante, curso, cargo, estado, data_criacao)
  VALUES ('Marlinda Congo', 'marlinda.congo@elotask.pt', @hash, 'colaborador', '913456789', '20241718', 'Engenharia Informática', 'Backend', 'ativo', @hoje - INTERVAL 60 DAY);
  SET @marlinda = LAST_INSERT_ID();
  INSERT INTO utilizadores (nome, email, password_hash, tipo_utilizador, telefone, numero_estudante, curso, cargo, estado, data_criacao)
  VALUES ('Deuwer Rabelais', 'deuwer.rabelais@elotask.pt', @hash, 'colaborador', '915678901', '20241521', 'Engenharia Informática', 'Backend', 'ativo', @hoje - INTERVAL 60 DAY);
  SET @deuwer = LAST_INSERT_ID();

  -- --- Equipa (criada pelo Miguel, por isso é ele o gestor) ----------------------
  INSERT INTO equipas (nome, descricao, id_criador, data_criacao)
  VALUES ('Grupo 09', 'Projeto de Desenvolvimento de Software 2026/2027: a plataforma EloTask.', @miguel, @hoje - INTERVAL 58 DAY);
  SET @equipa = LAST_INSERT_ID();
  INSERT INTO membros_equipa (id_equipa, id_utilizador, funcao, responsavel, data_entrada) VALUES
    (@equipa, @miguel, 'Gestor', 1, @hoje - INTERVAL 58 DAY),
    (@equipa, @cassia, 'Frontend', 0, @hoje - INTERVAL 57 DAY),
    (@equipa, @marlinda, 'Backend', 0, @hoje - INTERVAL 57 DAY),
    (@equipa, @deuwer, 'Backend', 0, @hoje - INTERVAL 57 DAY);

  -- Convite por responder, para mostrar o fluxo de convites
  INSERT INTO convites (id_equipa, id_convidante, email, estado, data_criacao)
  VALUES (@equipa, @miguel, 'joao.costa@elotask.pt', 'pendente', NOW() - INTERVAL 2 HOUR);

  -- --- Projetos ----------------------------------------------------------------------
  INSERT INTO projetos (nome, descricao, id_criador, id_equipa, data_inicio, data_fim, estado, data_criacao)
  VALUES ('EloTask — Entrega final',
          'Versão final: sistema distribuído tolerante a faltas, segurança, IA integrada e documentação consolidada.',
          @miguel, @equipa, @hoje - INTERVAL 30 DAY, @hoje + INTERVAL 1 DAY, 'em_curso', @hoje - INTERVAL 30 DAY);
  SET @final = LAST_INSERT_ID();
  INSERT INTO projetos (nome, descricao, id_criador, id_equipa, data_inicio, data_fim, estado, data_criacao)
  VALUES ('Relatório e arquivo documental',
          'Relatório final em PDF, memória descritiva, 10 imagens, vídeos e estrutura de pastas do briefing.',
          @miguel, @equipa, @hoje - INTERVAL 20 DAY, @hoje + INTERVAL 1 DAY, 'em_curso', @hoje - INTERVAL 20 DAY);
  SET @relatorio = LAST_INSERT_ID();
  INSERT INTO projetos (nome, descricao, id_criador, id_equipa, data_inicio, data_fim, estado, arquivado, data_criacao)
  VALUES ('MVP — 2.ª entrega', 'Protótipo da 2.ª entrega: replicação, dados de demonstração e scripts de teste.',
          @miguel, @equipa, @hoje - INTERVAL 58 DAY, @hoje - INTERVAL 35 DAY, 'concluido', 1, @hoje - INTERVAL 58 DAY);
  SET @mvp = LAST_INSERT_ID();

  INSERT INTO projeto_membros (id_projeto, id_utilizador, funcao, responsavel, data_adicao) VALUES
    (@final, @miguel, 'Gestor', 1, @hoje - INTERVAL 30 DAY),
    (@final, @cassia, 'Frontend', 0, @hoje - INTERVAL 30 DAY),
    (@final, @marlinda, 'Backend', 0, @hoje - INTERVAL 30 DAY),
    (@final, @deuwer, 'Backend', 0, @hoje - INTERVAL 30 DAY),
    (@relatorio, @miguel, 'Gestor', 1, @hoje - INTERVAL 20 DAY),
    (@relatorio, @cassia, 'Redação', 0, @hoje - INTERVAL 20 DAY),
    (@relatorio, @marlinda, 'Redação', 0, @hoje - INTERVAL 20 DAY),
    (@relatorio, @deuwer, 'Diagramas', 0, @hoje - INTERVAL 20 DAY),
    (@mvp, @miguel, 'Gestor', 1, @hoje - INTERVAL 58 DAY),
    (@mvp, @cassia, 'Frontend', 0, @hoje - INTERVAL 58 DAY),
    (@mvp, @marlinda, 'Backend', 0, @hoje - INTERVAL 58 DAY),
    (@mvp, @deuwer, 'Backend', 0, @hoje - INTERVAL 58 DAY);

  -- --- Tarefas da entrega final -------------------------------------------------------
  -- Há de tudo: concluídas, em curso, atrasadas, para hoje e amanhã, e uma sem responsável
  -- e outra urgente sem prazo (a IA aponta-as nas sugestões).
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo, data_conclusao) VALUES
    (@final, @miguel, 'Replicação GTID entre db1 e db2', 'Replicação mestre-mestre com IDs ímpares no db1 e pares no db2.', 'alta', 'concluida', @hoje - INTERVAL 28 DAY, @hoje - INTERVAL 28 DAY, @hoje - INTERVAL 14 DAY, @hoje - INTERVAL 15 DAY);
  SET @t_gtid = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo, data_conclusao) VALUES
    (@final, @miguel, 'Adaptador Redis para o Socket.IO', 'Mensagens e notificações em tempo real entre os dois servidores.', 'alta', 'concluida', @hoje - INTERVAL 12 DAY, @hoje - INTERVAL 12 DAY, @hoje - INTERVAL 6 DAY, @hoje - INTERVAL 6 DAY);
  SET @t_redis = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo, data_conclusao) VALUES
    (@final, @miguel, 'Lembretes sem duplicados nas duas réplicas', 'Reservar cada lembrete na base de dados antes de o enviar.', 'media', 'concluida', @hoje - INTERVAL 10 DAY, @hoje - INTERVAL 10 DAY, @hoje - INTERVAL 5 DAY, @hoje - INTERVAL 5 DAY);
  SET @t_lemb = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@final, @miguel, 'Commit do back-end da entrega final', 'Juntar as rotas de tarefas, calendário e notificações e fazer o commit.', 'urgente', 'em_curso', @hoje - INTERVAL 9 DAY, @hoje - INTERVAL 9 DAY, @hoje - INTERVAL 2 DAY);
  SET @t_commit = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@final, @miguel, 'Testes de falha: derrubar servidor1, db1 e frontend1', 'Registar tempos de recuperação e o que o utilizador vê em cada falha.', 'alta', 'em_curso', @hoje - INTERVAL 7 DAY, @hoje - INTERVAL 5 DAY, @hoje);
  SET @t_falhas = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@final, @miguel, 'CSP de horários de reunião', 'Consistência de nós, AC-3 e backtracking com MRV para sugerir horários livres.', 'alta', 'concluida', @hoje - INTERVAL 20 DAY, @hoje - INTERVAL 20 DAY, @hoje - INTERVAL 8 DAY);
  SET @t_csp = LAST_INSERT_ID();
  UPDATE tarefas SET data_conclusao = @hoje - INTERVAL 8 DAY WHERE id_tarefa = @t_csp;
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@final, @miguel, 'Rever autenticação JWT e palavras-passe (bcrypt)', 'Confirmar expiração do token, perfis e respostas 401/403.', 'media', 'pendente', @hoje - INTERVAL 6 DAY, NULL, @hoje + INTERVAL 1 DAY);
  SET @t_jwt = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@final, @miguel, 'Slides da defesa final', 'Enquadramento, arquitetura, demonstração com falhas, IA e conclusões.', 'media', 'em_curso', @hoje - INTERVAL 4 DAY, @hoje - INTERVAL 2 DAY, @hoje + INTERVAL 1 DAY);
  SET @t_slides = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@final, @miguel, 'Ensaiar a demonstração ao vivo', 'Seguir o roteiro com os tempos de cada pessoa.', 'alta', 'pendente', @hoje - INTERVAL 3 DAY, NULL, @hoje + INTERVAL 1 DAY);
  SET @t_ensaio = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@final, @miguel, 'HTTPS no balanceador', 'Certificado e redirecionamento de HTTP para HTTPS.', 'urgente', 'concluida', @hoje - INTERVAL 2 DAY, @hoje - INTERVAL 1 DAY, @hoje);
  SET @t_https = LAST_INSERT_ID();
  UPDATE tarefas SET data_conclusao = @hoje WHERE id_tarefa = @t_https;
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@final, @miguel, 'Vídeo de demonstração (máx. 3 min)', 'Montagem do vídeo com a história do Deuwer.', 'baixa', 'pendente', @hoje - INTERVAL 2 DAY, NULL, @hoje + INTERVAL 1 DAY);
  SET @t_video = LAST_INSERT_ID();

  INSERT INTO tarefa_responsaveis (id_tarefa, id_utilizador, data_atribuicao) VALUES
    (@t_gtid, @marlinda, @hoje - INTERVAL 28 DAY), (@t_gtid, @deuwer, @hoje - INTERVAL 28 DAY),
    (@t_redis, @marlinda, @hoje - INTERVAL 12 DAY),
    (@t_lemb, @marlinda, @hoje - INTERVAL 10 DAY),
    (@t_commit, @miguel, @hoje - INTERVAL 9 DAY),
    (@t_commit, @deuwer, @hoje - INTERVAL 9 DAY),
    (@t_falhas, @deuwer, @hoje - INTERVAL 7 DAY), (@t_falhas, @miguel, @hoje - INTERVAL 7 DAY),
    (@t_csp, @marlinda, @hoje - INTERVAL 20 DAY),
    (@t_jwt, @cassia, @hoje - INTERVAL 6 DAY),
    (@t_slides, @miguel, @hoje - INTERVAL 4 DAY), (@t_slides, @cassia, @hoje - INTERVAL 4 DAY),
    (@t_ensaio, @miguel, @hoje - INTERVAL 3 DAY), (@t_ensaio, @cassia, @hoje - INTERVAL 3 DAY),
    (@t_ensaio, @marlinda, @hoje - INTERVAL 3 DAY), (@t_ensaio, @deuwer, @hoje - INTERVAL 3 DAY),
    (@t_https, @deuwer, @hoje - INTERVAL 2 DAY);
  -- (o vídeo fica sem responsável de propósito)

  -- Checklist da tarefa dos testes de falha
  INSERT INTO checklists (id_tarefa, titulo) VALUES (@t_falhas, 'Cenários a demonstrar');
  SET @chk = LAST_INSERT_ID();
  INSERT INTO itens_checklist (id_checklist, descricao, estado, ordem, data_conclusao) VALUES
    (@chk, 'Parar o servidor1: o balanceador passa tudo para o servidor2', 'feito', 1, @hoje - INTERVAL 1 DAY),
    (@chk, 'Parar o db1: o balanceador passa a usar o db2', 'feito', 2, @hoje - INTERVAL 1 DAY),
    (@chk, 'Parar o frontend1: as páginas continuam a abrir', 'feito', 3, @hoje - INTERVAL 1 DAY),
    (@chk, 'Voltar a ligar tudo e confirmar que a replicação recupera', 'por_fazer', 4, NULL),
    (@chk, 'Mensagem enviada num servidor chega a quem está no outro (Redis)', 'por_fazer', 5, NULL);

  -- --- Tarefas do relatório --------------------------------------------------------------
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo, data_conclusao) VALUES
    (@relatorio, @miguel, 'Diagramas UML finais (classes e casos de uso)', 'Sincronizar com o código da entrega final.', 'alta', 'concluida', @hoje - INTERVAL 18 DAY, @hoje - INTERVAL 18 DAY, @hoje - INTERVAL 4 DAY, @hoje - INTERVAL 4 DAY);
  SET @r_uml = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@relatorio, @miguel, 'Memória descritiva (300–500 palavras)', 'Resumo, contexto, processo, resultados e reflexão.', 'media', 'em_curso', @hoje - INTERVAL 10 DAY, @hoje - INTERVAL 3 DAY, @hoje);
  SET @r_memoria = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@relatorio, @miguel, '10 imagens com pelo menos 3000 px', 'Capturas do sistema e da arquitetura, sem marcas de água.', 'media', 'pendente', @hoje - INTERVAL 8 DAY, NULL, @hoje + INTERVAL 1 DAY);
  SET @r_imagens = LAST_INSERT_ID();
  INSERT INTO tarefas (id_projeto, id_criador, titulo, descricao, prioridade, estado, data_criacao, data_inicio, prazo) VALUES
    (@relatorio, @miguel, 'Relatório final em PDF', 'Arquitetura, implementação, testes de falha e resultados.', 'urgente', 'em_curso', @hoje - INTERVAL 12 DAY, @hoje - INTERVAL 6 DAY, @hoje - INTERVAL 1 DAY);
  SET @r_pdf = LAST_INSERT_ID();
  INSERT INTO tarefa_responsaveis (id_tarefa, id_utilizador, data_atribuicao) VALUES
    (@r_uml, @deuwer, @hoje - INTERVAL 18 DAY),
    (@r_memoria, @cassia, @hoje - INTERVAL 10 DAY),
    (@r_imagens, @miguel, @hoje - INTERVAL 8 DAY),
    (@r_pdf, @marlinda, @hoje - INTERVAL 12 DAY), (@r_pdf, @cassia, @hoje - INTERVAL 12 DAY);

  -- Tarefas do projeto arquivado
  INSERT INTO tarefas (id_projeto, id_criador, titulo, prioridade, estado, data_criacao, prazo, data_conclusao) VALUES
    (@mvp, @miguel, 'Scripts de teste da replicação', 'media', 'concluida', @hoje - INTERVAL 50 DAY, @hoje - INTERVAL 36 DAY, @hoje - INTERVAL 36 DAY),
    (@mvp, @miguel, 'Dados de demonstração da 2.ª entrega', 'media', 'concluida', @hoje - INTERVAL 45 DAY, @hoje - INTERVAL 36 DAY, @hoje - INTERVAL 36 DAY);

  -- --- Calendário ----------------------------------------------------------------------
  -- A defesa e a entrega têm data fixa; o resto é relativo a hoje.
  -- Os compromissos pessoais de amanhã ocupam a agenda: a sugestão de horários (CSP) tem de os evitar
  INSERT INTO eventos_calendario (id_criador, id_projeto, titulo, descricao, data_inicio, data_fim, tipo_evento) VALUES
    (@miguel, @final, 'Defesa final do projeto', 'Apresentação ao painel de docentes (12 min + perguntas).', '2026-12-18 14:00:00', '2026-12-18 15:00:00', 'apresentacao'),
    (@miguel, @relatorio, 'Entrega no Canvas: relatório e slides', 'Relatório final e slides em PDF.', '2026-12-18 09:00:00', '2026-12-18 09:30:00', 'entrega'),
    (@marlinda, NULL, 'Aula de Inteligência Artificial', NULL, TIMESTAMP(@hoje + INTERVAL 1 DAY, '10:00:00'), TIMESTAMP(@hoje + INTERVAL 1 DAY, '12:00:00'), 'aula'),
    (@deuwer, NULL, 'Exame de Segurança Informática', NULL, TIMESTAMP(@hoje + INTERVAL 2 DAY, '09:00:00'), TIMESTAMP(@hoje + INTERVAL 2 DAY, '11:00:00'), 'exame'),
    (@cassia, NULL, 'Sessão de estudo: replicação', NULL, TIMESTAMP(@hoje, '18:00:00'), TIMESTAMP(@hoje, '19:30:00'), 'estudo'),
    (@miguel, NULL, 'Ensaio pessoal da apresentação', NULL, TIMESTAMP(@hoje, '21:00:00'), TIMESTAMP(@hoje, '22:00:00'), 'estudo');

  -- --- Reuniões --------------------------------------------------------------------------
  INSERT INTO reunioes (titulo, descricao, id_criador, id_projeto, data_inicio, data_fim, tipo_reuniao, localizacao, estado, data_criacao)
  VALUES ('Planeamento da entrega final', 'Dividir o trabalho da 3.ª entrega e definir prazos.', @miguel, @final,
          TIMESTAMP(@hoje - INTERVAL 7 DAY, '10:00:00'), TIMESTAMP(@hoje - INTERVAL 7 DAY, '11:00:00'), 'presencial', 'Sala 2.04', 'concluida', @hoje - INTERVAL 9 DAY);
  SET @r_plan = LAST_INSERT_ID();
  INSERT INTO reunioes (titulo, descricao, id_criador, id_projeto, data_inicio, data_fim, tipo_reuniao, link_reuniao, estado, data_criacao)
  VALUES ('Revisão dos testes de falha', 'Ver os resultados de cada cenário e o que falta para a defesa.', @miguel, @final,
          TIMESTAMP(@hoje - INTERVAL 1 DAY, '17:00:00'), TIMESTAMP(@hoje - INTERVAL 1 DAY, '17:45:00'), 'online', 'https://meet.elotask.pt/grupo09', 'concluida', @hoje - INTERVAL 3 DAY);
  SET @r_falhas = LAST_INSERT_ID();
  INSERT INTO reunioes (titulo, descricao, id_criador, id_projeto, data_inicio, data_fim, tipo_reuniao, localizacao, estado, data_criacao)
  VALUES ('Ensaio geral da apresentação', 'Ensaio cronometrado com a demonstração ao vivo.', @miguel, @final,
          '2026-12-18 12:30:00', '2026-12-18 13:30:00', 'presencial', 'Sala 2.04', 'agendada', @hoje - INTERVAL 1 DAY);
  SET @r_ensaio = LAST_INSERT_ID();

  INSERT INTO reuniao_participantes (id_reuniao, id_utilizador, estado_convite, data_resposta) VALUES
    (@r_plan, @miguel, 'aceite', @hoje - INTERVAL 9 DAY), (@r_plan, @cassia, 'aceite', @hoje - INTERVAL 9 DAY),
    (@r_plan, @marlinda, 'aceite', @hoje - INTERVAL 8 DAY), (@r_plan, @deuwer, 'aceite', @hoje - INTERVAL 8 DAY),
    (@r_falhas, @miguel, 'aceite', @hoje - INTERVAL 3 DAY), (@r_falhas, @marlinda, 'aceite', @hoje - INTERVAL 3 DAY),
    (@r_falhas, @deuwer, 'aceite', @hoje - INTERVAL 2 DAY),
    (@r_ensaio, @miguel, 'aceite', @hoje - INTERVAL 1 DAY), (@r_ensaio, @cassia, 'aceite', @hoje - INTERVAL 1 DAY),
    (@r_ensaio, @marlinda, 'pendente', NULL), (@r_ensaio, @deuwer, 'aceite', @hoje - INTERVAL 1 DAY);

  -- A reunião de planeamento já tem resumo e decisões (a de revisão fica para gerar ao vivo)
  INSERT INTO resumos_reunioes (id_reuniao, conteudo_resumo, modelo_ia, data_geracao)
  VALUES (@r_plan, 'Reunião de planeamento da entrega final com Miguel, Cássia, Marlinda e Deuwer. Ficou dividido o trabalho: backend e Redis para a Marlinda, testes de falha para o Deuwer, frontend e relatório para a Cássia e slides e vídeo para o Miguel.', 'simulado-v1', TIMESTAMP(@hoje - INTERVAL 7 DAY, '11:10:00'));
  INSERT INTO decisoes_reuniao (id_reuniao, descricao, id_responsavel, estado_validacao, data_decisao) VALUES
    (@r_plan, 'A Marlinda junta o adaptador Redis ao Socket.IO.', @marlinda, 'confirmada', TIMESTAMP(@hoje - INTERVAL 7 DAY, '10:40:00')),
    (@r_plan, 'O Deuwer prepara os testes de falha para a defesa.', @deuwer, 'confirmada', TIMESTAMP(@hoje - INTERVAL 7 DAY, '10:45:00')),
    (@r_plan, 'O Miguel faz os slides e o vídeo de demonstração.', @miguel, 'pendente', TIMESTAMP(@hoje - INTERVAL 7 DAY, '10:50:00'));

  -- --- Mensagens ----------------------------------------------------------------------------
  INSERT INTO conversas (nome, tipo, id_criador, data_criacao) VALUES ('Grupo 09', 'grupo', @miguel, @hoje - INTERVAL 58 DAY);
  SET @c_grupo = LAST_INSERT_ID();
  INSERT INTO membros_conversa (id_conversa, id_utilizador, data_entrada, papel) VALUES
    (@c_grupo, @miguel, @hoje - INTERVAL 58 DAY, 'administrador'), (@c_grupo, @cassia, @hoje - INTERVAL 58 DAY, 'membro'),
    (@c_grupo, @marlinda, @hoje - INTERVAL 58 DAY, 'membro'), (@c_grupo, @deuwer, @hoje - INTERVAL 58 DAY, 'membro');
  INSERT INTO mensagens (id_conversa, id_remetente, conteudo, tipo_mensagem, data_envio) VALUES
    (@c_grupo, @miguel, 'Pessoal, a defesa é dia 18. Já está tudo no EloTask, vejam as vossas tarefas.', 'texto', NOW() - INTERVAL 26 HOUR),
    (@c_grupo, @marlinda, 'O Redis já está no docker-compose. As mensagens passam entre os dois servidores.', 'texto', NOW() - INTERVAL 25 HOUR),
    (@c_grupo, @cassia, 'Eu acabo a memória descritiva hoje e passo para o relatório.', 'texto', NOW() - INTERVAL 24 HOUR),
    (@c_grupo, @marlinda, 'Deuwer, o commit do back-end? Ainda estamos à espera para fazer o front-end.', 'texto', NOW() - INTERVAL 5 HOUR),
    (@c_grupo, @deuwer, 'Eu trato disso. Vou tratar de tudo.', 'texto', NOW() - INTERVAL 4 HOUR),
    (@c_grupo, @miguel, 'Marquei o ensaio geral pelo EloTask, aceitem o convite.', 'texto', NOW() - INTERVAL 3 HOUR);

  INSERT INTO conversas (nome, tipo, id_criador, data_criacao) VALUES (NULL, 'individual', @miguel, @hoje - INTERVAL 20 DAY);
  SET @c_direta = LAST_INSERT_ID();
  INSERT INTO membros_conversa (id_conversa, id_utilizador, data_entrada, papel) VALUES
    (@c_direta, @miguel, @hoje - INTERVAL 20 DAY, 'membro'), (@c_direta, @deuwer, @hoje - INTERVAL 20 DAY, 'membro');
  INSERT INTO mensagens (id_conversa, id_remetente, conteudo, tipo_mensagem, data_envio) VALUES
    (@c_direta, @miguel, 'Deu, consegues fazer o teste de derrubar o db1 na defesa?', 'texto', NOW() - INTERVAL 2 HOUR),
    (@c_direta, @deuwer, 'Consigo. Paro o db1 e mostro o monitor a passar para o db2.', 'texto', NOW() - INTERVAL 90 MINUTE);

  INSERT INTO canais (id_equipa, nome, descricao, tipo, id_criador, data_criacao)
  VALUES (@equipa, 'geral', 'Avisos do Grupo 09', 'publico', @miguel, @hoje - INTERVAL 58 DAY);
  SET @canal = LAST_INSERT_ID();
  INSERT INTO membros_canal (id_canal, id_utilizador, data_entrada, papel) VALUES
    (@canal, @miguel, @hoje - INTERVAL 58 DAY, 'administrador'), (@canal, @cassia, @hoje - INTERVAL 58 DAY, 'membro'),
    (@canal, @marlinda, @hoje - INTERVAL 58 DAY, 'membro'), (@canal, @deuwer, @hoje - INTERVAL 58 DAY, 'membro');
  INSERT INTO mensagens (id_canal, id_remetente, conteudo, tipo_mensagem, data_envio) VALUES
    (@canal, @miguel, 'Guião da defesa: 1) enquadramento 2) arquitetura e segurança 3) demonstração e falhas 4) IA 5) conclusões.', 'texto', NOW() - INTERVAL 30 HOUR);

  -- --- Notificações e histórico ---------------------------------------------------------------
  INSERT INTO notificacoes (id_utilizador, tipo, titulo, mensagem, entidade_tipo, entidade_id, lida, data_criacao) VALUES
    (@deuwer, 'tarefa_atribuida', 'Nova tarefa atribuída', 'Miguel Almeida atribuiu-lhe a tarefa "HTTPS no balanceador".', 'tarefa', @t_https, 0, NOW() - INTERVAL 2 DAY),
    (@miguel, 'reuniao', 'Convite aceite', 'Deuwer Rabelais aceitou o convite para "Ensaio geral da apresentação".', 'reuniao', @r_ensaio, 0, NOW() - INTERVAL 20 HOUR),
    (@miguel, 'tarefa', 'Estado da tarefa alterado', 'Marlinda Congo mudou a tarefa "Lembretes sem duplicados nas duas réplicas" para "concluída".', 'tarefa', @t_lemb, 1, @hoje - INTERVAL 5 DAY),
    (@marlinda, 'reuniao', 'Convite para reunião', 'Miguel Almeida convidou-a para "Ensaio geral da apresentação".', 'reuniao', @r_ensaio, 0, NOW() - INTERVAL 1 DAY);

  INSERT INTO historico_alteracoes (id_utilizador, id_projeto, id_tarefa, tipo_alteracao, descricao, data_alteracao) VALUES
    (@miguel, @final, NULL, 'criacao_projeto', 'Criou o projeto "EloTask — Entrega final".', @hoje - INTERVAL 30 DAY),
    (@marlinda, @final, @t_gtid, 'alteracao_estado_tarefa', 'Alterou o estado da tarefa para "concluida".', @hoje - INTERVAL 15 DAY),
    (@marlinda, @final, @t_redis, 'alteracao_estado_tarefa', 'Alterou o estado da tarefa para "concluida".', @hoje - INTERVAL 6 DAY),
    (@miguel, @final, @t_https, 'criacao_tarefa', 'Criou a tarefa "HTTPS no balanceador".', @hoje - INTERVAL 2 DAY),
    (@deuwer, @final, @t_falhas, 'alteracao_estado_tarefa', 'Alterou o estado da tarefa para "em_curso".', @hoje - INTERVAL 5 DAY);

  COMMIT;
  SELECT 'Dados da demonstração criados.' AS resultado;
END proc$$
DELIMITER ;

CALL dados_demonstracao();
DROP PROCEDURE dados_demonstracao;

-- Versão da base de dados: o iniciar.bat / iniciar.sh compara este número para saber se tem de repor
CREATE TABLE IF NOT EXISTS `versao_bd` (
  `versao` INT UNSIGNED NOT NULL PRIMARY KEY,
  `aplicada_em` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO `versao_bd` (`versao`) VALUES (5);
