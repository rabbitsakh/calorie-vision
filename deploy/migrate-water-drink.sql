-- Тип напитка в водном балансе. NULL = вода.
-- Файл по алфавиту может запуститься раньше создания таблицы WaterEntry:
-- тогда колонка пропускается, а prisma db push дописывает её из схемы.

SET NAMES utf8mb4;

DROP PROCEDURE IF EXISTS `_add_water_drink_if_ready`;
DELIMITER //
CREATE PROCEDURE `_add_water_drink_if_ready`()
BEGIN
  IF EXISTS (
    SELECT 1
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'WaterEntry'
  ) AND NOT EXISTS (
    SELECT 1
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'WaterEntry'
      AND COLUMN_NAME = 'drink'
  ) THEN
    ALTER TABLE `WaterEntry` ADD COLUMN `drink` VARCHAR(16) NULL;
  END IF;
END //
DELIMITER ;

CALL `_add_water_drink_if_ready`();
DROP PROCEDURE IF EXISTS `_add_water_drink_if_ready`;

SELECT 'migrate-water-drink: ok' AS status;
