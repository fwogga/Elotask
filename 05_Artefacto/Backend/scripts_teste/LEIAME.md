# Scripts de teste

Scripts para Windows. Correm-se com duplo clique, a partir de qualquer pasta. Precisam do Docker Desktop aberto e do ficheiro `Backend/.env`.

| Script | O que faz |
| --- | --- |
| `arrancar_tudo.bat` | Arranca os contentores todos (o mesmo que `Backend/iniciar.bat`). |
| `testar_falha.bat` | Vê que servidor está a responder, desliga-o à força com 120 pedidos a correr, conta os que falham e mede o tempo até voltar a responder. |
| `repor_dados.bat` | Apaga a base de dados e volta a carregar `01_elotask.sql`, `02_palavras_passe.sql` e `03_dados_apresentacao.sql` no db1; a replicação copia para o db2. Antes, guarda uma cópia em `logs/`. |
| `verificar.bat` | Mostra os registos e o estado da replicação do db1 e do db2. |

Os registos e as cópias ficam em `logs/`, que não vai para o GitHub. As contas de demonstração usam a palavra-passe `elotask123`.
