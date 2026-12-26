-- Aditivos, ocorrências e histórico apontam para quem os registrou, então a pessoa apagada sai do portal e continua no banco.
ALTER TABLE users ADD COLUMN deleted_at timestamptz;

ALTER TABLE users DROP CONSTRAINT users_email_key;
CREATE UNIQUE INDEX users_email_key ON users (email) WHERE deleted_at IS NULL;
