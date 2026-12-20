# Memória Descritiva – EloTask

## Contexto

O EloTask é uma plataforma web para estudantes organizarem trabalhos de grupo. Nasce de um problema que nós próprios vivemos: a informação de cada trabalho fica espalhada pelo WhatsApp, pelo Drive e pelo calendário de cada um, os prazos esquecem-se e as decisões das reuniões perdem-se. O projeto integra Projeto de Desenvolvimento de Software, Engenharia de Software, Sistemas Distribuídos, Segurança Informática e Inteligência Artificial.

## Processo

Na primeira fase analisámos ferramentas existentes, fizemos um questionário e uma entrevista com o protótipo em Figma. A proposta inicial servia estudantes, empresas e gestão de turnos; as entrevistas e o MVP mostraram que o âmbito era largo demais, e na terceira fase concentrámo-nos nos estudantes e retirámos os turnos. O trabalho foi organizado no ClickUp e no GitHub, com uma branch por membro.

## Solução

O frontend é feito em HTML, CSS e JavaScript; o backend em Node.js com API REST e Socket.IO; os dados em MySQL. O estudante gere equipas e projetos, tarefas num quadro com responsáveis e prazos, um calendário com aulas, exames e entregas, reuniões, mensagens e documentos.

Tudo corre em Docker, com duas réplicas de cada camada. Dois balanceadores nginx com HTTPS repartem os pedidos pelos frontends e pelos servidores. As duas bases de dados replicam-se nos dois sentidos com GTID, com IDs ímpares numa e pares na outra; as escritas vão para o db1 e o db2 assume se ele falhar. O Redis entrega os eventos em tempo real às duas réplicas, e os lembretes são reservados de forma atómica para nunca saírem duplicados. Um monitor mostra o estado de cada componente.

A Inteligência Artificial, em Python com FastAPI, sugere horários de reunião como um Problema de Satisfação de Restrições: as variáveis são as reuniões, os domínios as horas de início e as restrições a disponibilidade dos participantes. A pesquisa usa AC-3, backtracking, MRV e forward checking. Há ainda um assistente por projeto e resumos de reuniões.

A segurança assenta em JWT, bcrypt, autorização verificada em cada rota, registo de auditoria, HTTPS e tabelas cifradas em repouso.

## Resultados

Em dois ensaios, com 120 pedidos em curso, desligámos à força o servidor que estava a responder: nenhum pedido falhou e o servidor voltou a responder em 4 e 4,5 segundos. Uma mensagem enviada a um servidor chegou, através do Redis, a um cliente ligado ao outro, e com as duas réplicas a enviar lembretes cada um saiu uma única vez. A revisão final percorreu todas as páginas com cinco contas e corrigiu falhas reais, como membros removidos que ainda viam o chat.

## Reflexão

Cortar o âmbito deu-nos tempo para fazer bem a parte distribuída. Ficam limitações: os balanceadores e o Redis são instâncias únicas, cada servidor usa só o seu serviço de IA, os binlogs e os anexos não estão cifrados e o assistente funciona por regras, embora preparado para um modelo de linguagem.
