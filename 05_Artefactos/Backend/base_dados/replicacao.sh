#!/bin/sh
# Liga as duas bases de dados do Docker (db1 e db2), cada uma a copiar a outra.
# Na primeira vez copia o db1 (que carregou 01, 02 e 03) para o db2. Pode correr outra vez sem estragar nada.
set -e
export MYSQL_PWD="$DB_PASSWORD"

# Utilizadores da aplicação e da replicação (fora do binlog: cada base de dados cria os seus)
for h in db1 db2; do
  mysql -h "$h" -uroot -e "
    SET SESSION sql_log_bin = 0;
    CREATE USER IF NOT EXISTS 'elotask'@'%' IDENTIFIED BY '$DB_APP_PASSWORD';
    GRANT ALL ON elotask.* TO 'elotask'@'%';
    CREATE USER IF NOT EXISTS 'replicacao'@'%' IDENTIFIED BY '$REPLICACAO_PASSWORD';
    GRANT REPLICATION SLAVE ON *.* TO 'replicacao'@'%';"
done

if [ -z "$(mysql -h db2 -uroot -N -e "SHOW DATABASES LIKE 'elotask'")" ]; then
  echo "A copiar o db1 para o db2..."
  mysql -h db2 -uroot -e "RESET MASTER;"
  mysqldump -h db1 -uroot --databases elotask --single-transaction --no-tablespaces \
    --set-gtid-purged=ON --triggers --routines --events | mysql -h db2 -uroot
fi

ligar() {  # ligar <réplica> <origem>
  if [ -z "$(mysql -h "$1" -uroot -N -e 'SHOW SLAVE STATUS')" ]; then
    mysql -h "$1" -uroot -e "
      CHANGE MASTER TO MASTER_HOST='$2', MASTER_PORT=3306, MASTER_USER='replicacao',
        MASTER_PASSWORD='$REPLICACAO_PASSWORD', MASTER_AUTO_POSITION=1;
      START SLAVE;"
    echo "O $1 passa a copiar as alterações do $2"
  else
    echo "O $1 já copia as alterações do $2"
  fi
}
ligar db2 db1
ligar db1 db2
