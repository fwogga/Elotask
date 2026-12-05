# A fazer no backend

Para as Pessoas 1 e 2. O frontend já chama todas as rotas desta lista. Enquanto uma rota
não existir (o servidor responde 404), a página mostra «Esta funcionalidade ainda não está
disponível no servidor.» em vez de dados falsos. Assim que a rota existir, funciona sem
mexer no frontend.

## Regras comuns

- Sucesso: `{ "sucesso": true, "dados": ... }`, ou os campos diretos, como nas rotas atuais da parte principal.
- Erro: `{ "sucesso": false, "mensagem": "texto para o utilizador" }`. O frontend mostra a `mensagem` tal como vem.
- **Nunca usar 401 para erros de validação.** O frontend trata qualquer 401 como sessão expirada e volta ao login. Para uma palavra-passe atual errada, usar 400.
- Autenticação: `Authorization: Bearer <token>`, com o token `{ id, perfil }` do login atual.
- Datas: `AAAA-MM-DD HH:MM:SS`, em hora local, como já é feito.

---

## 1. Autenticação e perfil

### 1.1 Registo de estudante (alterar `POST /api/auth/registar`)

Corpo que o frontend envia:

```json
{ "nome": "Bruno Teste", "email": "bruno@uni.pt", "telefone": "",
  "numero_estudante": "20231234", "curso": "Engenharia Informática", "palavra": "abc12345" }
```

- Novas colunas em `utilizadores`: `numero_estudante` VARCHAR(12) e `curso` VARCHAR(100).
- Devolver esses dois campos em `/api/utilizadores/eu`, `/api/utilizadores` e `/utilizadores/meu-perfil`.
- **Email repetido: responder 409** com «Já existe uma conta com este email.». Hoje devolve a conta que já existe como se fosse um registo novo.
- Palavra-passe obrigatória: mínimo de 8 caracteres, com pelo menos uma letra e um número. Hoje uma conta sem palavra-passe fica com `DEV_SEM_PALAVRA_PASSE`.
- **Permissões:** um estudante novo fica `colaborador`, e hoje `colaborador` não pode criar equipas nem projetos (403). Num contexto académico qualquer estudante deve poder criar a sua equipa e os projetos dela. Sugestão: permitir a qualquer utilizador autenticado, e dar as permissões de gestão a quem criou (`id_criador`).

### 1.2 Pedir recuperação: `POST /autenticacao/recuperar` (nova)

Corpo: `{ "email": "..." }`

- Gera um token aleatório de uso único, válido durante 1 hora, e guarda só o seu hash (por exemplo, numa tabela `recuperacoes_palavra_passe` com `id_utilizador`, `token_hash`, `expira_em`, `usado`).
- Envia por email a ligação `http://<frontend>/pages/nova-palavra-passe.html?token=<token>`.
- Responde **sempre 200**, exista ou não a conta, para não revelar que emails estão registados.

### 1.3 Nova palavra-passe: `POST /autenticacao/redefinir` (nova)

Corpo: `{ "token": "...", "password": "nova1234" }`

- Responde 200 se o token for válido e ainda não tiver sido usado; marca-o como usado.
- Caso contrário, responde 400 com «A ligação expirou ou já foi usada.».

### 1.4 Alterar palavra-passe com sessão: `PATCH /utilizadores/meu-perfil/palavra-passe` (nova)

Corpo: `{ "password_atual": "...", "password_nova": "..." }`

- Responde 400 (**não 401**) se a palavra-passe atual estiver errada.

### 1.5 Editar perfil (alterar `PATCH /utilizadores/meu-perfil`)

- Já aceita `nome`, `email` e `telefone`. Falta aceitar `numero_estudante` e `curso`.

### 1.6 Foto de perfil: `POST /utilizadores/meu-perfil/foto` (nova)

- `multipart/form-data` com o campo `foto` (PNG, JPEG ou WEBP, até 2 MB).
- Guarda o ficheiro no volume `uploads`, partilhado pelos dois servidores, e grava o URL em `foto_perfil`.
- Devolver `foto_perfil` em `/api/utilizadores/eu`.

---

## 2. Equipas e convites

| Método | Rota | Corpo | Para quê |
|---|---|---|---|
| GET | `/api/convites` | — | Convites **recebidos** pendentes |
| PATCH | `/api/convites/:id` | `{ "estado": "aceite" \| "recusado" }` | Aceitar ou recusar. Ao aceitar, entra em `membros_equipa` |
| DELETE | `/api/convites/:id` | — | O responsável cancela um convite enviado |
| GET | `/equipas/:id/convites` | — | Convites **enviados** pendentes de uma equipa |
| POST | `/equipas/:id/convites` | `{ "email": "colega@uni.pt" }` | Convidar. Só o responsável (`id_criador`) ou o admin |

- Cada convite devolve `{ id_convite, id_equipa, nome_equipa, nome_convidante, email, estado, data_criacao }`.
- Convidar um email que já tem um convite pendente: 409 com «Esta pessoa já tem um convite pendente.».
- Ao criar um convite, enviar a notificação `tipo: "convite"` com `entidade_tipo: "equipa"` e, por Socket.IO, o evento **`convite:novo`** para a pessoa convidada. A página Equipas atualiza-se com este evento.
- Remover membros (`DELETE /equipas/:id/membros/:id_utilizador`) já existe. Falta permitir também ao **criador da equipa**, e não só aos perfis admin/gestor.

---

## 3. Projetos

- **Ligar projeto a equipa:** nova coluna `projetos.id_equipa`. `POST /projetos` passa a receber `id_equipa`, e as listagens devolvem `id_equipa` e `nome_equipa`. Enquanto isto não existe, o frontend junta os membros da equipa ao projeto um a um.
- **Arquivar:** `PUT /projetos/:id/arquivo` (nova) com o corpo `{ "arquivado": true | false }`. Nova coluna `projetos.arquivado` TINYINT, devolvida nas listagens.
- Ao criar um projeto, juntar logo o criador aos membros.

---

## 4. Reuniões

- Nova coluna `reunioes.id_projeto`. `POST /api/reunioes` já recebe `id_projeto` do frontend, e falta guardar e devolver esse valor.
- `POST /api/reunioes/horarios-sugeridos` (IA com CSP) **já funciona**, e o frontend usa-o no botão «Sugerir horário livre para todos». Quando houver limite de pedidos, responder 429 com uma mensagem.
- Ao editar ou cancelar uma reunião, notificar os participantes (`entidade_tipo: "reuniao"`, `entidade_id`).

---

## 5. Documentos (prioritário)

| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| GET | `/api/documentos` | — | Lista de documentos a que o utilizador tem acesso |
| POST | `/api/documentos` | `multipart/form-data`: `ficheiro`, `id_projeto` (opcional) | O documento criado, 201 |
| GET | `/api/documentos/:id/download` | — | O ficheiro, com `Content-Disposition` |
| PATCH | `/api/documentos/:id` | `{ "nome_ficheiro": "..." }` | O documento atualizado |
| DELETE | `/api/documentos/:id` | — | 200 |

- Cada documento devolve `{ id_documento, nome_ficheiro, tamanho_bytes, tipo_mime, id_projeto, id_autor, nome_autor, data_envio }`.
- Sem `id_projeto`, o documento é pessoal: só o autor o vê.
- Limite de 20 MB por ficheiro (o frontend já verifica antes de enviar). Acima disso, responder 413 com uma mensagem.
- **Permissões:** vê quem é membro do projeto. Muda o nome ou apaga o autor, o criador do projeto ou o admin.
- **Guardar no volume `uploads`**, que no `docker-compose.yml` já é partilhado por `servidor1` e `servidor2`. Assim, um ficheiro enviado para um servidor pode ser descarregado pelo outro (teste entre réplicas).
- Ao carregar um documento num projeto, notificar os membros (`entidade_tipo: "documento"`).

---

## 6. Chat em tempo real (entre réplicas)

- Emitir **`mensagem:nova`** por Socket.IO para todos os membros da conversa ou do canal quando chega uma mensagem, com `{ id_conversa | id_canal, mensagem }`. O frontend já ouve este evento. Até lá, a conversa aberta é relida a cada 5 s.
- **Duas réplicas:** com o `ip_hash`, duas pessoas podem estar ligadas a servidores diferentes. Os eventos de um servidor não chegam aos clientes do outro. Solução: o adaptador Redis do Socket.IO (`@socket.io/redis-adapter`) mais um contentor `redis` no compose, ou um adaptador MySQL. Sem isto, o tempo real só funciona entre pessoas ligadas ao mesmo servidor (a leitura a cada 5 s cobre o resto).
- O download de anexos (`GET /api/anexos/:id/download`) já existe e o frontend já o usa. Os anexos também têm de ficar no volume partilhado `uploads`.

---

## 7. Notificações

O sino e o Início já mostram, marcam como lidas e abrem a página certa a partir de `entidade_tipo` e `entidade_id`. Falta o backend **gerar** notificações para:

- tarefa atribuída a alguém (`entidade_tipo: "tarefa"`);
- convite para equipa (`"equipa"`);
- reunião marcada, alterada ou cancelada (`"reuniao"`);
- mensagem nova (`"conversa"` ou `"canal"`);
- documento novo num projeto (`"documento"`);
- mudança de estado de um projeto (`"projeto"`).

Todas devem ser enviadas também em tempo real com o evento `notificacao:nova`, que já existe.

---

## 8. Assistente de IA

- `POST /api/ia/conversas/:id/mensagens` já funciona. O frontend põe o contexto escolhido no início da pergunta (`[Sobre o projeto «X»] ...`). Se preferirem, aceitem `id_projeto` no corpo e filtrem os dados por esse projeto.
- Limite de pedidos: responder **429** com `mensagem`. O frontend mostra «Fizeste muitas perguntas seguidas. Espera um minuto e tenta outra vez.».
- Serviço de IA em baixo: responder **503**. O frontend mostra «O serviço de IA está indisponível neste momento.».

---

## 9. Remover os turnos

A funcionalidade foi retirada do frontend. No backend falta apagar:

- **Rotas e controllers:** `turnosRoutes.js`, `turnoColaboradoresRoutes.js`, `pedidosTrocaTurnoRoutes.js` e `pedidosAusenciaRoutes.js`.
- **Tabelas:** `turnos`, `turno_colaboradores`, `disponibilidades_colaborador`, `pedidos_troca_turno`, `controlo_concorrencia_turnos` e `pedidos_ausencia`.
- **Atenção, antes de apagar as tabelas:** `servidor/src/comunicacao/models/reuniao.js` (por volta da linha 77) usa `pedidos_ausencia`, `turnos` e `turno_colaboradores` para saber quando cada pessoa está ocupada nos horários sugeridos. É preciso retirar esses dois `UNION` da consulta, ficando só reuniões e eventos do calendário. Se não, os horários sugeridos deixam de funcionar.
- **IA:** `csp_turnos.py` e a rota que gera a escala. Ficam `csp.py` e `csp_reunioes.py`, que são usados pelos horários sugeridos.
- **Dados de demonstração:** a parte de turnos e ausências em `03_dados_apresentacao.sql`.
