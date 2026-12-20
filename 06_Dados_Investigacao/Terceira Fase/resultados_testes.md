# Testes da 3.ª fase — resultados

Testes feitos entre 17 e 18 de dezembro de 2026, antes da defesa final. Para cada teste indica-se onde correu: no Docker do computador de demonstração (Windows, Docker Desktop) ou num ambiente local sem Docker (Node.js, Redis e MySQL 8 instalados diretamente).

## 1. Falha de um servidor com pedidos em curso

**Onde:** Docker, computador de demonstração.
**Como:** `scripts_teste/testar_falha.bat`. O script vê que servidor está a responder, desliga-o à força (`docker compose kill`) com 120 pedidos a correr, conta os pedidos que falham e mede o tempo até o servidor voltar a responder depois de ser religado.

| Ensaio | Servidor desligado | Pedidos com resposta | Falhados | Respondidos por cada servidor | Recuperação |
|---|---|---|---|---|---|
| 17/12/2026, 21:47 (HTTP) | servidor2 | 120 de 120 | 0 | servidor1: 103, servidor2: 17 | 4 s |
| 18/12/2026, 07:47 (HTTPS) | servidor1 | 120 de 120 | 0 | servidor1: 16, servidor2: 104 | 4,5 s |

Os pedidos respondidos pelo servidor que caiu são os que chegaram antes da falha; os restantes passaram para o outro servidor sem erro, porque o balanceador repete o pedido na outra réplica (`proxy_next_upstream`). O registo completo do segundo ensaio está em `testar_falha_2026-12-18.log`.

## 2. Mensagens em tempo real entre réplicas (Redis)

**Onde:** ambiente local, dois servidores ligados ao mesmo Redis.
**Como:** um cliente Socket.IO ligado ao servidor da porta 8082; a mensagem foi enviada através do servidor da porta 8081.
**Resultado:** o cliente recebeu o evento `mensagem:nova`. Sem o adaptador Redis, o evento ficava só no servidor que recebeu a mensagem.

## 3. Lembretes com as duas réplicas ativas

**Onde:** ambiente local, dois servidores com os lembretes ligados (verificação a cada 5 s).
**Resultado:** 10 lembretes enviados, 10 diferentes, nenhuma notificação repetida. Cada lembrete é reservado com um `UPDATE … WHERE lembrete_enviado IS NULL` e protegido por uma chave única, por isso só uma réplica o envia.

## 4. Cifra em repouso

**Onde:** ambiente local, MySQL 8 com o plugin `keyring_file`, depois de carregar os scripts `01` a `06`.
**Resultado:** 35 de 35 tabelas da base `elotask` com `ENCRYPTION='Y'`. No ficheiro da tabela de utilizadores no disco (`utilizadores.ibd`) não aparece nenhum email legível (0 ocorrências de `elotask.pt`).
**No Docker:** `scripts_teste/verificar.bat` mostra a linha `tabelas cifradas` para o db1 e o db2.

## 5. HTTPS nos balanceadores

**Onde:** ambiente local, nginx com a configuração dos dois balanceadores e o certificado gerado por `certificados/gerar.sh`.

| Verificação | Resultado |
|---|---|
| Pedido em HTTP | Redirecionado (301) para o mesmo endereço em HTTPS |
| Certificado validado com a autoridade local | Aceite |
| Ligação com TLS 1.1 | Recusada |
| Certificado com um nome diferente | Recusado |

## 6. Monitor com um contentor parado

**Onde:** ambiente local, com um servidor de nomes de teste que demora 5 s a responder pelos componentes "parados".
**Resultado:** o estado de todos os componentes chegou em cerca de 1,1 s; os componentes ativos apareceram a verde e os parados como "Parado". Antes da correção, um nome que demorava a falhar atrasava as outras verificações e o painel ficava todo vermelho.

## 7. Paragem do db1

**Onde:** Docker, computador de demonstração, no ensaio da demonstração.
**Como:** `docker compose stop db1`; criar uma tarefa na aplicação; `docker compose start db1`; esperar cerca de 20 s e correr `scripts_teste/verificar.bat`.
**Resultado:** com o db1 parado, a aplicação continuou a funcionar e a tarefa ficou gravada no db2 (o balanceador passa as ligações MySQL para a reserva). Depois de religar o db1, a replicação GTID pô-lo em dia e o `verificar.bat` mostrou a replicação a correr e o mesmo número de tarefas nas duas bases.

## 8. Revisão automática da aplicação

**Onde:** ambiente local, base de dados reposta antes de cada execução.

- Verificações automáticas à API (autenticação, permissões, tarefas, reuniões, mensagens e documentos): todas passaram depois das correções.
- Percurso por todas as páginas com cinco contas (três de teste e duas de demonstração): sem erros de JavaScript, além de dois erros esperados ao abrir páginas fora do fluxo normal.
- Fluxos no browser: criar, editar e arrastar tarefas; criar eventos; marcar uma reunião com sugestões da IA; enviar mensagens; perguntar ao assistente; ver o progresso e as equipas.

Falhas encontradas e corrigidas nesta revisão: membros removidos continuavam a ver o chat e o histórico; mensagens enviadas em duplicado; o assistente respondia sempre sem dados; sugestões de reunião no passado; erro ao editar uma tarefa; estilos perdidos na página de administração; resumo do Início diferente da página de projetos; botões cortados na janela dos eventos.
