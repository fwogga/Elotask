export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
mysql -uroot -N elotask -e "SELECT 'utilizadores', COUNT(*) FROM utilizadores UNION ALL SELECT 'tarefas', COUNT(*) FROM tarefas UNION ALL SELECT 'mensagens', COUNT(*) FROM mensagens UNION ALL SELECT 'projetos', COUNT(*) FROM projetos UNION ALL SELECT 'convites_pendentes', COUNT(*) FROM convites WHERE estado='pendente'" 2>/dev/null
mysql -uroot -e "SHOW SLAVE STATUS\G" 2>/dev/null | grep -E "Slave_IO_Running:|Slave_SQL_Running:|Last_Error"
mysql -uroot -N -e "SELECT 'tabelas cifradas', CONCAT(SUM(create_options LIKE '%ENCRYPTION%'), ' de ', COUNT(*)) FROM information_schema.tables WHERE table_schema = 'elotask' AND table_type = 'BASE TABLE'" 2>/dev/null
