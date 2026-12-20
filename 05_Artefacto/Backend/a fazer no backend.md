# A fazer no backend

Quase tudo o que estava nesta lista já foi feito (convites, recuperação da palavra-passe,
perfil do estudante, foto, projetos com equipa e arquivo, documentos, remoção dos turnos).
O que ainda falta:

## 1. Tempo real entre as duas réplicas

O Socket.IO de cada servidor só conhece os clientes ligados a ele. Com o `ip_hash`, duas
pessoas podem estar em servidores diferentes, e então os eventos (`notificacao:nova`,
`mensagem:nova`, chamadas) não passam de um servidor para o outro.

Solução: o adaptador Redis do Socket.IO (`@socket.io/redis-adapter`) e um contentor `redis`
no `docker-compose.yml`. Até lá, a conversa aberta no chat é relida a cada 5 s, por isso
nenhuma mensagem se perde; só chega com um pequeno atraso.

## 2. Envio de emails

A recuperação da palavra-passe já gera o token e a ligação, mas o email só sai se
`SMTP_USER` e `SMTP_PASS` estiverem no `.env` (no Gmail, uma «palavra-passe de aplicação").
Sem isso, o pedido responde na mesma e o erro fica no log do servidor.

## 3. Permissões das listagens

As rotas `GET /projetos/:id/tarefas` (e as checklists e responsáveis) só pedem sessão
iniciada; não verificam se a pessoa é membro do projeto. Convém juntar
`autorizarRecurso("projeto", "consultar")`, como já existe nas rotas de gestão.
