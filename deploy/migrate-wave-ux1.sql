-- Волна 1: ключи повтора тренировки, воды и веса и общие UI-настройки.
-- Только добавление колонок и уникальных индексов. NULL у старых строк не сталкиваются.

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS `_add_column_if_not_exists`;
DELIMITER //
CREATE PROCEDURE `_add_column_if_not_exists`(
  IN p_table VARCHAR(64),
  IN p_column VARCHAR(64),
  IN p_ddl TEXT
)
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = p_table
      AND COLUMN_NAME = p_column
  ) THEN
    SET @sql = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_column, '` ', p_ddl);
    PREPARE stmt FROM @sql;
    EXECUTE stmt;
    DEALLOCATE PREPARE stmt;
  END IF;
END //
DELIMITER ;

CALL `_add_column_if_not_exists`('WorkoutSession', 'clientRequestId', 'VARCHAR(64) NULL');
CALL `_add_column_if_not_exists`('WorkoutExercise', 'clientRequestId', 'VARCHAR(64) NULL');
CALL `_add_column_if_not_exists`('WorkoutSet', 'clientRequestId', 'VARCHAR(64) NULL');
CALL `_add_column_if_not_exists`('WaterEntry', 'clientRequestId', 'VARCHAR(64) NULL');
CALL `_add_column_if_not_exists`('WeightEntry', 'clientRequestId', 'VARCHAR(64) NULL');
CALL `_add_column_if_not_exists`('User', 'uiPrefsJson', 'JSON NULL');
DROP PROCEDURE IF EXISTS `_add_column_if_not_exists`;

-- Уникальные индексы. Повтор процедуры через INFORMATION_SCHEMA, без падения если индекс уже есть.

SET @idx_exists := (
  SELECT COUNT(1)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'WorkoutSession'
    AND INDEX_NAME = 'WorkoutSession_userId_clientRequestId_key'
);
SET @sql := IF(
  @idx_exists = 0,
  'ALTER TABLE `WorkoutSession` ADD UNIQUE INDEX `WorkoutSession_userId_clientRequestId_key` (`userId`, `clientRequestId`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_exists := (
  SELECT COUNT(1)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'WorkoutExercise'
    AND INDEX_NAME = 'WorkoutExercise_sessionId_clientRequestId_key'
);
SET @sql := IF(
  @idx_exists = 0,
  'ALTER TABLE `WorkoutExercise` ADD UNIQUE INDEX `WorkoutExercise_sessionId_clientRequestId_key` (`sessionId`, `clientRequestId`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_exists := (
  SELECT COUNT(1)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'WorkoutSet'
    AND INDEX_NAME = 'WorkoutSet_exerciseId_clientRequestId_key'
);
SET @sql := IF(
  @idx_exists = 0,
  'ALTER TABLE `WorkoutSet` ADD UNIQUE INDEX `WorkoutSet_exerciseId_clientRequestId_key` (`exerciseId`, `clientRequestId`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_exists := (
  SELECT COUNT(1)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'WaterEntry'
    AND INDEX_NAME = 'WaterEntry_userId_clientRequestId_key'
);
SET @sql := IF(
  @idx_exists = 0,
  'ALTER TABLE `WaterEntry` ADD UNIQUE INDEX `WaterEntry_userId_clientRequestId_key` (`userId`, `clientRequestId`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_exists := (
  SELECT COUNT(1)
  FROM INFORMATION_SCHEMA.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'WeightEntry'
    AND INDEX_NAME = 'WeightEntry_userId_clientRequestId_key'
);
SET @sql := IF(
  @idx_exists = 0,
  'ALTER TABLE `WeightEntry` ADD UNIQUE INDEX `WeightEntry_userId_clientRequestId_key` (`userId`, `clientRequestId`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SELECT 'migrate-wave-ux1: ok' AS status;
