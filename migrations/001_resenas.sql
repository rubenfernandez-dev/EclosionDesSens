CREATE TABLE IF NOT EXISTS resenas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  autor VARCHAR(60) NOT NULL,
  texto VARCHAR(1500) NOT NULL,
  estrellas TINYINT UNSIGNED NULL,
  estado ENUM('pendiente', 'aprobada', 'rechazada') NOT NULL DEFAULT 'pendiente',
  creada_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_resenas_estado_id (estado, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
