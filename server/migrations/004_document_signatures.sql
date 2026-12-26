ALTER TABLE documents ADD COLUMN sha256 bytea NOT NULL GENERATED ALWAYS AS (sha256(content)) STORED;

CREATE TABLE document_signatures (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contract_id integer NOT NULL REFERENCES contracts,
  document_sha256 bytea NOT NULL CHECK (octet_length(document_sha256) = 32),
  author_id integer NOT NULL REFERENCES users,
  author_role text NOT NULL CHECK (author_role IN ('manager', 'inspector')),
  mark_kind text NOT NULL CHECK (mark_kind IN ('drawn', 'typed')),
  mark_content text NOT NULL CHECK (mark_content <> ''),
  created_at timestamptz NOT NULL,
  UNIQUE (contract_id, author_id, document_sha256)
);

CREATE TRIGGER document_signatures_insert_only BEFORE UPDATE OR DELETE OR TRUNCATE ON document_signatures
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
