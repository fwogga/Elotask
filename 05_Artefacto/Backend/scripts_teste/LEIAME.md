# Scripts de teste

Scripts para Windows. Correm-se com duplo clique, a partir de qualquer pasta. Precisam do Docker Desktop aberto e do ficheiro `Backend/.env`.

**Primeira vez, PC novo ou depois de um pull:** basta `Backend/iniciar.bat`. Ele abre o Docker Desktop se estiver fechado, cria o `.env` com chaves aleatórias se não existir, constrói e arranca os contentores, espera pela replicação, propõe repor as bases de dados se forem de uma versão antiga e no fim abre o browser. O que aparece no ecrã fica também em `logs/iniciar.log`.

**Mac (ou Linux):** no Terminal, dentro da pasta `Backend`, correr `bash iniciar.sh`. Faz exatamente o mesmo. Nos Mac com chip Apple (M1, M2…) o MySQL 5.7 corre em emulação: convém ter ligado, no Docker Desktop, *Settings → General → Use Rosetta for x86_64/amd64 emulation*. Os outros scripts desta pasta (`.bat`) são só para Windows; no Mac usam-se os comandos `docker compose` equivalentes.

| Script | O que faz |
| --- | --- |
| `testar_falha.bat` | Vê que servidor está a responder, desliga-o à força com 120 pedidos a correr, conta os que falham e mede o tempo até voltar a responder. |
| `repor_dados.bat` | Apaga a base de dados e volta a carregar `01_elotask.sql`, `02_palavras_passe.sql`, `03_dados_apresentacao.sql`, `04_alteracoes.sql`, `05_demonstracao.sql` e `06_cifrar.sql` no db1; a replicação copia para o db2. Antes, guarda uma cópia em `logs/`. |
| `verificar.bat` | Mostra os registos e o estado da replicação do db1 e do db2. |

Para ver as ligações HTTPS sem aviso do browser, o `iniciar.bat` instala no Windows o certificado local do EloTask (gerado em `Backend/certificados/gerados`, fora do GitHub).

Os registos e as cópias ficam em `logs/`, que não vai para o GitHub. As contas de demonstração usam a palavra-passe `elotask123`.
