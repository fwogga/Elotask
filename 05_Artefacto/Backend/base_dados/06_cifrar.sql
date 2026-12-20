-- Cifra em repouso: as tabelas da base elotask passam a ser guardadas cifradas no disco (AES-256).
-- A chave mestra vem do plugin keyring_file e fica num volume próprio (chaves1/chaves2), fora dos dados.
-- O db2 recebe as tabelas já cifradas na cópia inicial (ver replicacao.sh).
-- Se o plugin não estiver ativo, avisa e não cifra, para não impedir o arranque da base de dados.

DELIMITER $$

DROP PROCEDURE IF EXISTS cifrar_tabelas $$
CREATE PROCEDURE cifrar_tabelas()
BEGIN
  DECLARE fim INT DEFAULT 0;
  DECLARE tabela VARCHAR(64);
  DECLARE tabelas CURSOR FOR
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'elotask' AND table_type = 'BASE TABLE' AND engine = 'InnoDB';
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET fim = 1;

  IF (SELECT COUNT(*) FROM information_schema.plugins
      WHERE plugin_name = 'keyring_file' AND plugin_status = 'ACTIVE') = 0 THEN
    SELECT 'Aviso: o plugin keyring_file não está ativo; as tabelas ficam sem cifra' AS aviso;
  ELSE
    OPEN tabelas;
    ciclo: LOOP
      FETCH tabelas INTO tabela;
      IF fim THEN
        LEAVE ciclo;
      END IF;
      SET @sql = CONCAT('ALTER TABLE `elotask`.`', tabela, '` ENCRYPTION = ''Y''');
      PREPARE alterar FROM @sql;
      EXECUTE alterar;
      DEALLOCATE PREPARE alterar;
    END LOOP;
    CLOSE tabelas;
  END IF;
END $$

DELIMITER ;

CALL cifrar_tabelas();
DROP PROCEDURE cifrar_tabelas;

INSERT IGNORE INTO `versao_bd` (`versao`) VALUES (6);
