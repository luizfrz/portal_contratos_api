-- Quem cadastra uma pessoa conhece a senha dela, então essa senha só serve para criar outra.
ALTER TABLE users ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;
