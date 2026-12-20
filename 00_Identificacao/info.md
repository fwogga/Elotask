# Informação do Projeto

## Título do projeto
EloTask

## Ano letivo
2026-27

## Semestre
5º Semestre

## Curso(s) envolvido(s)
Licenciatura em Engenharia Informática (LEIF01)

## Unidade(s) curricular(es)
- Projeto de Desenvolvimento de Software
- Engenharia de Software
- Sistemas Distribuídos
- Segurança Informática
- Inteligência Artificial

## Docente(s)
Rui Pascoal

## Estudantes participantes
- Cássia Baptista (20231704)
- Marlinda Congo (20241718)
- Miguel Almeida (20240206)
- Deuwer Rabelais (20241521)

## Palavras-chave
Colaboração, trabalho em grupo, gestão de projetos, gestão de tarefas, estudantes, CSP, Inteligência Artificial, Sistemas Distribuídos, tolerância a falhas, Segurança Informática

## Tecnologias utilizadas
HTML, CSS, JavaScript, Node.js (Express, Socket.IO), Python (FastAPI), MySQL 5.7 com replicação GTID, Redis, nginx, Docker, API REST, JWT, bcrypt, HTTPS/TLS, GitHub, Figma, draw.io, MySQL Workbench, ClickUp, Google Forms

## Resumo curto
O EloTask é uma plataforma web para estudantes organizarem trabalhos de grupo. Junta, num único ambiente, equipas, projetos, tarefas num quadro com responsáveis e prazos, calendário com aulas e exames, reuniões, mensagens em tempo real, documentos e notificações. Responde à dispersão da informação por várias aplicações. O sistema é distribuído em Docker, com duas réplicas de cada camada: frontends, servidores Node.js, serviços de Inteligência Artificial em Python e bases de dados MySQL replicadas nos dois sentidos, atrás de balanceadores nginx com HTTPS. O Redis partilha os eventos em tempo real entre réplicas. A Inteligência Artificial resolve um Problema de Satisfação de Restrições para sugerir horários de reunião em que todos estão livres e inclui um assistente por projeto e resumos de reuniões. A segurança assenta em JWT, bcrypt, autorização por recurso, registo de auditoria e tabelas cifradas em repouso.
