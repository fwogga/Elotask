# EloTask

<img width="585" height="165" alt="EloTask" src="https://github.com/user-attachments/assets/21b2b876-836d-489a-adc7-37e4187fb9ea" />

**Licenciatura em Engenharia Informática**  
LEIF01 | 26-27  
**UC:** Projeto de Desenvolvimento de Software  
**Docente:** Rui Pascoal  

**Grupo 9 – Turma D01**

## Equipa

| Nome | Número |
|---|---|
| Cássia Baptista | 20231704 |
| Marlinda Congo | 20241718 |
| Miguel Almeida | 20240206 |
| Deuwer Rabelais | 20241521 |

---

## Índice

- [Introdução](#introdução)
- [Proposta do projeto](#proposta-do-projeto)
- [Público-alvo e âmbito atual](#público-alvo-e-âmbito-atual)
- [Objetivos](#objetivos)
- [Motivação e problema](#motivação-e-problema)
- [Solução proposta](#solução-proposta)
- [Tecnologias](#tecnologias)
- [Arquitetura distribuída](#arquitetura-distribuída)
- [Inteligência Artificial](#inteligência-artificial)
- [Segurança](#segurança)
- [Tolerância a falhas e testes](#tolerância-a-falhas-e-testes)
- [Como executar](#como-executar)
- [Estado e próximos passos](#estado-e-próximos-passos)
- [Links](#links)

---

## Introdução

O **EloTask** é uma plataforma digital de colaboração e gestão de projetos que procura reunir, num único ambiente, ferramentas de comunicação, organização e acompanhamento do trabalho em equipa.

A plataforma pretende facilitar a interação entre os membros de uma equipa, permitindo gerir projetos e tarefas, partilhar documentos, organizar reuniões e acompanhar o progresso das atividades.

O projeto surgiu da necessidade de reduzir a dispersão da informação por diferentes aplicações, que pode dificultar a organização, a comunicação e a coordenação do trabalho.

A terceira entrega apresenta a versão final do sistema: uma plataforma distribuída em Docker, com tolerância a falhas, Inteligência Artificial para sugerir horários de reunião, HTTPS e cifra dos dados em repouso.

## Proposta do projeto

O EloTask pretende centralizar num único espaço as ferramentas necessárias à colaboração e à gestão do trabalho. A solução integra funcionalidades de comunicação, gestão de equipas e projetos, tarefas, documentos, reuniões e calendário.

A proposta inicial considerava vários contextos de utilização, incluindo estudantes, equipas de desenvolvimento, pequenas e médias empresas, gestores de projeto, equipas remotas e associações.

No decorrer da engenharia de requisitos e da validação do MVP, identificámos que este âmbito era demasiado abrangente. Por esse motivo, a equipa decidiu concentrar o desenvolvimento nos estudantes, e a versão final da plataforma destina-se a este público.

## Público-alvo e âmbito atual

**O público-alvo prioritário do EloTask são os estudantes**, em particular os que desenvolvem trabalhos académicos em grupo e precisam de organizar atividades e colaborar com os colegas.

A plataforma procura responder a necessidades como:

- Distribuir tarefas e responsabilidades pelos membros do grupo.
- Acompanhar o progresso dos trabalhos e os respetivos prazos.
- Partilhar documentos e informação relacionada com os projetos.
- Comunicar com os colegas e organizar reuniões.
- Centralizar a informação do projeto, reduzindo a necessidade de utilizar várias aplicações.

A gestão de turnos fez parte da proposta inicial e foi considerada na validação do protótipo. Na terceira fase, os turnos e os pedidos de ausência foram retirados e o serviço de Inteligência Artificial passou a sugerir horários de reunião, em vez de gerar escalas

## Objetivos

O objetivo geral do EloTask é desenvolver uma plataforma centralizada que facilite a colaboração e a gestão de projetos em equipa.

Entre os objetivos específicos encontram-se:

- Centralizar a comunicação e a informação dos projetos.
- Facilitar a criação e organização de equipas e projetos.
- Permitir a criação, atribuição e acompanhamento de tarefas.
- Apoiar a organização de reuniões e eventos.
- Disponibilizar uma arquitetura distribuída com tolerância à falha de uma réplica por camada.
- Integrar um serviço independente de Inteligência Artificial.

## Motivação e problema

Muitas equipas recorrem a diferentes aplicações para comunicar, realizar reuniões, gerir tarefas e partilhar documentos. Esta dispersão pode dificultar a organização da informação e obrigar os utilizadores a alternar entre várias plataformas.

Os principais problemas identificados são:

- Dispersão da informação por diferentes aplicações.
- Separação entre comunicação, documentos e tarefas.
- Dificuldade em acompanhar atividades pendentes e o progresso dos projetos.
- Dificuldade em encontrar um horário comum para reunir.
- Falta de clareza nas responsabilidades e nos prazos.
- Possível perda de informação e decisões tomadas durante a colaboração.

A análise de plataformas existentes, o questionário e os testes do protótipo contribuíram para identificar e validar estas necessidades.

## Solução proposta

O EloTask procura responder a estes problemas através de uma plataforma que reúne funcionalidades de colaboração e gestão de projetos.

A solução contempla:

- Gestão de utilizadores e perfis.
- Criação e gestão de equipas e projetos.
- Gestão de tarefas, responsáveis e checklists.
- Comunicação através de mensagens e canais.
- Partilha de documentos e anexos.
- Organização de reuniões e eventos, com sugestão automática de horários.
- Calendário com aulas e exames, notificações e lembretes.
- Videochamadas entre membros.
- Integração de um serviço independente de Inteligência Artificial.

O sistema foi desenvolvido com uma arquitetura distribuída, organizada em diferentes componentes e serviços, e corre inteiramente em Docker.

## Tecnologias

| Camada / Componente | Tecnologia |
|---|---|
| Frontend | HTML, CSS e JavaScript |
| Backend | Node.js e Express.js |
| API | REST |
| Comunicação em tempo real | Socket.IO |
| Base de dados |MySQL 5.7 com InnoDB e replicação GTID |
| Balanceamento de carga e HTTPS | Nginx |
| Mensagens entre réplicas| Redis |
| Serviço de Inteligência Artificial | Python e FastAPI |
| Algoritmos CSP | Consistência de nó, AC-3, Backtracking, MRV, heurística de grau e Forward Checking|
| Autenticação | JWT |
| Hash de palavras-passe | bcrypt |
| Testes da API | Postman |
| Contentorização | Docker |
| Prototipagem | Figma |
| Gestão do projeto | ClickUp |
| Controlo de versões | GitHub |

## Arquitetura distribuída

O EloTask está organizado em várias camadas, com duas réplicas por camada, procurando reduzir o impacto da falha de uma instância. Todos os componentes correm em contentores Docker.

                    Utilizador (HTTPS)
                        |
              Balanceador do frontend
                  (Nginx, porta 8080)
                        |
              ---------------------
              |                   |
          Frontend 1          Frontend 2
                        |
              Balanceador do backend
                  (Nginx, porta 8081)
                        |
              ---------------------          Redis
              |                   |       (tempo real)
          Servidor 1          Servidor 2
          (Node.js)           (Node.js)
              |                   |
           Serviço IA 1       Serviço IA 2
          (Python/FastAPI)   (Python/FastAPI)
                        |
              ---------------------
              |                   |
             DB1                 DB2
          (principal)          (reserva)
               MySQL, replicação GTID
```

**Responsabilidades dos principais componentes:**

- **Frontend:** disponibiliza a interface e comunica com o backend.
- **Balanceadores Nginx:** terminam o HTTPS, distribuem os pedidos pelas instâncias disponíveis e repetem o pedido na outra réplica se uma falhar. O balanceador do backend encaminha também as ligações MySQL para a DB1, com a DB2 como reserva.
- **Redis:** faz chegar os eventos em tempo real aos clientes ligados a qualquer um dos servidores.
- **Monitor:** mostra ao administrador o estado de cada componente.
- **Backend:** gere a autenticação, as permissões, as regras de negócio e o acesso à base de dados.
- **Base de dados:** armazena os dados do sistema, com replicação bidirecional MySQL (GTID). Só a DB1 recebe escritas em funcionamento normal; se falhar, a DB2 assume em cerca de 10 segundos.
- **Serviço Python:** executa a componente de Inteligência Artificial através de um serviço independente, com um por servidor.

A arquitetura utiliza Docker para executar os diferentes componentes em ambiente contentorizado.

## Inteligência Artificial

O EloTask inclui um serviço independente de Inteligência Artificial desenvolvido em **Python com FastAPI**.

Uma das componentes utiliza o modelo de **Problemas de Satisfação de Restrições (CSP)** para sugerir horários de reunião em que todos os participantes estão livres.

O problema é representado através de:

- **Variáveis:** as reuniões a marcar (até 10 por pedido).
- **Domínios:** as horas de início possíveis dentro da janela pedida e do horário de trabalho.
- **Restrições:** nenhum participante pode ter aula, exame, outra reunião ou evento a essa hora, e duas reuniões com participantes em comum não se podem sobrepor.

Para procurar soluções são utilizadas as seguintes técnicas:

| Técnica | Função |
|---|---|
| Consistencia de nós e AC-3| Retiram dos domínios as horas impossíveis antes da pesquisa.|
| Backtracking | Atribui valores progressivamente e recua quando uma escolha impede completar a solução. |
| Forward Checking | Atualiza os domínios das variáveis futuras após cada atribuição. |
| MRV e heurística de grau | Selecionam primeiro a reunião com menos horas possíveis. |
| Forward Checking | Atualiza os domínios das variáveis futuras após cada atribuição. |

O serviço Python também disponibiliza o assistente de cada projeto, os resumos de reuniões e as sugestões de organização. Estas funções usam regras e expressões regulares, sem modelo de linguagem.

## Segurança

Foram implementadas várias medidas para proteger os dados e controlar o acesso às funcionalidades:

- **Autenticação JWT:** utilização de tokens para autenticar os pedidos.
- **Autorização por perfil:** controlo das operações permitidas a cada tipo de utilizador no servidor.
- **Hash de palavras-passe:** utilização de bcrypt para evitar o armazenamento de palavras-passe em texto simples.
- **Consultas parametrizadas:** redução do risco de SQL Injection.
- **Validação de dados:** validação dos dados recebidos antes do processamento.
- **Variáveis de ambiente:** proteção de credenciais e chaves fora do código-fonte.
- **Transações e bloqueios:** proteção da consistência das operações críticas.
- **Histórico e eliminação lógica:** apoio à rastreabilidade das alterações.
- **HTTPS:** os dois balanceadores só aceitam HTTPS (TLS 1.2 e 1.3); um pedido em HTTP é redirecionado. O certificado é gerado em cada computador.
- **Auditoria:** tabela de histórico de alterações e registos independentes dos balanceadores e dos servidores.
- **Cifra em repouso:** as tabelas das duas bases de dados MySQL ficam cifradas no disco (AES-256, plugin keyring_file). Os binlogs da replicação e os anexos ainda não estão cifrados.

## Tolerância a falhas e testes

A arquitetura foi concebida para tolerar a falha de uma réplica por camada, embora existam limitações.

Foram realizados testes de simulação de falha, nomeadamente através da interrupção de uma instância do backend.

| Ensaio | Servidor desligado | Pedidos falhados | Tempo até oltar a responder|
|---|---|---|---|
| 17/12/2026(HTTP)| servidor2 | 0 em 120 | 4 segundos |
| 18/12/2026 | servidor1 | 0 em 120 | 4,5 segundos |


Os ensaios demonstraram que o sistema continua a responder aos pedidos quando uma das réplicas do backend é desligada.

Existem, contudo, limitações identificadas:

- Os balanceadores de carga e o Redis continuam a ser pontos únicos de falha.
- Cada servidor usa apenas o seu serviço de IA, e o limite de pedidos à IA é guardado na memória de cada servidor.
- A replicação da base de dados é assíncrona e não resolve conflitos.
- As cópias de segurança são manuais.

## Como executar

É preciso o **Docker Desktop** aberto. Todos os scripts estão em 05_Artefactos/Backend.

**Windows:** fazer duplo clique em iniciar.bat (ou correr .\iniciar.bat no PowerShell dentro dessa pasta).
**Mac ou Linux:** no Terminal, dentro dessa pasta, correr bash iniciar.sh.

O script de arranque:

1. abre o Docker Desktop, se estiver fechado;
2. cria o ficheiro `.env` com chaves aleatórias, se ainda não existir;
3. constrói e arranca os contentores (a primeira vez demora alguns minutos);
4. espera pelas duas bases de dados e pela replicação;
5. se as bases de dados forem de uma versão antiga, pergunta se as repõe (responder **S**);
6. instala o certificado HTTPS local (o Windows pede confirmação: responder **Sim**) e abre https://localhost:8080.

Contas de demonstração (palavra-passe elotask123): miguel.almeida@elotask.pt (gestor do Grupo 09), deuwer.rabelais@elotask.pt, cassia.baptista@elotask.pt, marlinda.congo@elotask.pt e admin@elotask.pt (administrador: arquitetura e métricas).

Scripts de teste, em `05_Artefactos/Backend/scripts_teste` (Windows):

| Script | O que faz |
|---|---|
| `testar_falha.bat` | Desliga à força o servidor que está a responder, com 120 pedidos a correr; conta os pedidos falhados e mede o tempo até voltar a responder. |
| `verificar.bat` | Mostra o estado da replicação do db1 e do db2, o número de registos em cada uma e quantas tabelas estão cifradas. |
| `repor_dados.bat` | Apaga a base de dados e volta a carregar os scripts `01` a `06` de `base_dados` no db1 (a replicação copia para o db2). Guarda antes uma cópia em `scripts_teste/logs`. |

Os registos de cada execução ficam em scripts_teste/logs (fora do GitHub). Os restantes scripts correm sozinhos dentro do Docker: base_dados/replicacao.sh liga a replicação entre as duas bases de dados e certificados/gerar.sh gera o certificado HTTPS.

Comandos úteis, dentro de 05_Artefactos/Backend:

```text
docker compose ps                               estado de cada contentor
docker compose logs -f balanceador-backend      pedidos e falhas vistos pelo balanceador
docker compose logs servidor1 servidor2         arranque dos servidores, Redis e lembretes
docker compose down -v                          apaga os contentores e os dados (o iniciar volta a criá-los)
```

## Estado e próximos passos

A terceira entrega concluiu o foco nos estudantes, o sistema distribuído em Docker, o HTTPS, a cifra em repouso, a sugestão de horários de reunião com CSP e uma revisão completa da aplicação.

Como trabalho futuro estão previstos:

- Um segundo balanceador e o Redis Sentinel, para eliminar os pontos únicos de falha.
- Um contador partilhado para o limite de pedidos à IA.
- Ligar o assistente a um modelo de linguagem.
- Cifrar os anexos e os binlogs e automatizar as cópias de segurança.
- Testes automáticos no repositório e testes de intrusão.
- Continuar a validação com utilizadores.
  
A partilha de ecrã nas reuniões foi identificada durante os testes como uma funcionalidade valorizada por um participante. A sua implementação fica dependente da avaliação do backlog, do tempo e dos recursos disponíveis.

## Links

### Design e prototipagem

- **Figma:** (https://www.figma.com/design/ofLMVTGnjMNB202fdbInEd/Untitled?node-id=0-1&t=2F5S4YgS5IztbO42-1)

### Desenvolvimento e documentação

- **ClickUp:** [https://app.clickup.com/90151677947/v/li/901526485764 ](https://app.clickup.com/90151677947/v/l/6-901526485764-1)

- **Questionário google:**  https://docs.google.com/forms/d/e/1FAIpQLScyAI6RmXzD3EmXKJ5bDhA-nyrWAh0YOqo3VT_5mZkq5GklZw/viewform?usp=publish-editor





