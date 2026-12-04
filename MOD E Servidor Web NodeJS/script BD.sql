USE tscu;

CREATE TABLE IF NOT EXISTS solucion (
    id INT AUTO_INCREMENT PRIMARY KEY,
    imagen LONGBLOB NOT NULL,
    valor_numerico INT NOT NULL
);

select * from solucion;