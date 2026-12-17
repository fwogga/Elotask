-- =====================================================================
-- EloTask — alterações da 3.ª fase (corre depois de 01, 02 e 03)
--  * estudantes: número de estudante e curso
--  * projetos ligados a uma equipa e projetos arquivados
--  * membros responsáveis por equipas e projetos
--  * convites para equipas
--  * recuperação da palavra-passe por email
--  * documentos de exemplo sem ficheiro retirados
--  * remoção da funcionalidade de turnos
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- --- Estudantes --------------------------------------------------------
ALTER TABLE `utilizadores`
  ADD COLUMN `numero_estudante` VARCHAR(12) NULL DEFAULT NULL AFTER `telefone`,
  ADD COLUMN `curso` VARCHAR(100) NULL DEFAULT NULL AFTER `numero_estudante`,
  ADD UNIQUE KEY `uk_utilizadores_numero_estudante` (`numero_estudante`);

-- --- Projetos: equipa e arquivo -------------------------------------------
ALTER TABLE `projetos`
  ADD COLUMN `id_equipa` INT(10) UNSIGNED NULL DEFAULT NULL AFTER `id_criador`,
  ADD COLUMN `arquivado` TINYINT(1) NOT NULL DEFAULT 0 AFTER `estado`,
  ADD KEY `fk_projetos_equipa` (`id_equipa`),
  ADD CONSTRAINT `fk_projetos_equipa` FOREIGN KEY (`id_equipa`)
    REFERENCES `equipas` (`id_equipa`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Projetos de exemplo ligados à respetiva equipa
UPDATE `projetos` p JOIN `equipas` e ON e.`nome` = 'Desenvolvimento'
   SET p.`id_equipa` = e.`id_equipa` WHERE p.`nome` = 'Plataforma EloTask';
UPDATE `projetos` p JOIN `equipas` e ON e.`nome` = 'Design e Experiência'
   SET p.`id_equipa` = e.`id_equipa` WHERE p.`nome` = 'Redesign da Interface';
UPDATE `projetos` p JOIN `equipas` e ON e.`nome` = 'Sistemas Distribuídos'
   SET p.`id_equipa` = e.`id_equipa` WHERE p.`nome` = 'Trabalho de Sistemas Distribuídos';

-- --- Membros responsáveis --------------------------------------------------
-- Um membro marcado como responsável (com perfil de gestor) também pode gerir a equipa/projeto
ALTER TABLE `membros_equipa`
  ADD COLUMN `responsavel` TINYINT(1) NOT NULL DEFAULT 0 AFTER `funcao`;
ALTER TABLE `projeto_membros`
  ADD COLUMN `responsavel` TINYINT(1) NOT NULL DEFAULT 0 AFTER `funcao`;

-- --- Convites para equipas --------------------------------------------------
CREATE TABLE IF NOT EXISTS `convites` (
  `id_convite` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_equipa` INT(10) UNSIGNED NOT NULL,
  `id_convidante` INT(10) UNSIGNED NOT NULL,
  `email` VARCHAR(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `id_convidado` INT(10) UNSIGNED NULL DEFAULT NULL,
  `estado` ENUM('pendente','aceite','recusado','cancelado') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pendente',
  `data_criacao` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `data_resposta` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id_convite`),
  KEY `idx_convites_email_estado` (`email`, `estado`),
  KEY `fk_convites_equipa` (`id_equipa`),
  KEY `fk_convites_convidante` (`id_convidante`),
  KEY `fk_convites_convidado` (`id_convidado`),
  CONSTRAINT `fk_convites_equipa` FOREIGN KEY (`id_equipa`) REFERENCES `equipas` (`id_equipa`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_convites_convidante` FOREIGN KEY (`id_convidante`) REFERENCES `utilizadores` (`id_utilizador`) ON UPDATE CASCADE,
  CONSTRAINT `fk_convites_convidado` FOREIGN KEY (`id_convidado`) REFERENCES `utilizadores` (`id_utilizador`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --- Recuperação da palavra-passe -----------------------------------------
-- Só se guarda o hash do token; o token em claro vai apenas no email
CREATE TABLE IF NOT EXISTS `recuperacoes_palavra_passe` (
  `id_recuperacao` INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_utilizador` INT(10) UNSIGNED NOT NULL,
  `token_hash` CHAR(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expira_em` DATETIME NOT NULL,
  `usado` TINYINT(1) NOT NULL DEFAULT 0,
  `data_criacao` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_recuperacao`),
  UNIQUE KEY `uk_recuperacoes_token` (`token_hash`),
  KEY `fk_recuperacoes_utilizador` (`id_utilizador`),
  CONSTRAINT `fk_recuperacoes_utilizador` FOREIGN KEY (`id_utilizador`) REFERENCES `utilizadores` (`id_utilizador`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --- Documentos ---------------------------------------------------------------
-- Os dois documentos de exemplo de 01_elotask.sql não têm ficheiro em disco;
-- os documentos passam a ser carregados pela página Documentos
DELETE FROM `documentos` WHERE `caminho_ficheiro` IN ('uploads/documentos/plano_projeto.txt', 'uploads/documentos/notas_prototipo.txt');

-- --- Calendário e reuniões por projeto (Marlinda) ------------------------------
-- Eventos e reuniões podem pertencer a um projeto (NULL = pessoal)
ALTER TABLE `eventos_calendario`
  ADD COLUMN `id_projeto` INT UNSIGNED NULL DEFAULT NULL AFTER `id_criador`,
  ADD CONSTRAINT `fk_eventos_calendario_projeto` FOREIGN KEY (`id_projeto`) REFERENCES `projetos` (`id_projeto`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `reunioes`
  ADD COLUMN `id_projeto` INT UNSIGNED NULL DEFAULT NULL AFTER `id_criador`,
  ADD CONSTRAINT `fk_reunioes_projeto` FOREIGN KEY (`id_projeto`) REFERENCES `projetos` (`id_projeto`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Quando cada participante recebeu o lembrete da reunião (evita envios a dobrar entre os dois servidores)
ALTER TABLE `reuniao_participantes`
  ADD COLUMN `lembrete_enviado` DATETIME NULL DEFAULT NULL;

-- No máximo um lembrete de cada tipo por tarefa e utilizador
ALTER TABLE `lembretes_prazos`
  ADD UNIQUE KEY `uk_lembrete_tarefa_utilizador_tipo` (`id_tarefa`, `id_utilizador`, `tipo_lembrete`);

-- --- Remoção dos turnos ----------------------------------------------------
DROP TABLE IF EXISTS `pedidos_troca_turno`;
DROP TABLE IF EXISTS `controlo_concorrencia_turnos`;
DROP TABLE IF EXISTS `turno_colaboradores`;
DROP TABLE IF EXISTS `disponibilidades_colaborador`;
DROP TABLE IF EXISTS `pedidos_ausencia`;
DROP TABLE IF EXISTS `turnos`;

SET FOREIGN_KEY_CHECKS = 1;
