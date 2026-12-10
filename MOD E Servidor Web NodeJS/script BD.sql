USE tscu;

CREATE TABLE IF NOT EXISTS solucion (
    id INT AUTO_INCREMENT PRIMARY KEY,
    imagen LONGBLOB NOT NULL,
    valor_numerico INT NOT NULL,
    orden_colores JSON NULL,
    estado ENUM('lista', 'activa', 'victoria', 'derrota', 'cancelada') NOT NULL DEFAULT 'lista',
    reglas_version INT NULL,
    motivo_fin VARCHAR(32) NULL,
    vence_en_ms BIGINT NULL,
    creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

    select * from solucion;
    -- delete from solucion where id = 1;
    
    CREATE TABLE IF NOT EXISTS reglas_manual (
    id INT PRIMARY KEY,
    version INT NOT NULL,
    reglas_json LONGTEXT NOT NULL,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

select * from reglas_manual;