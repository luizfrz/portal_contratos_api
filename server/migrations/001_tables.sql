CREATE TABLE users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  role text NOT NULL CHECK (role IN ('manager', 'inspector')),
  password_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE activations (
  token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
  user_id integer NOT NULL REFERENCES users,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE TABLE sessions (
  token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
  user_id integer NOT NULL REFERENCES users,
  expires_at timestamptz NOT NULL
);

CREATE TABLE sign_in_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL,
  ip inet NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE suppliers (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL,
  cnpj text NOT NULL UNIQUE CHECK (cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$'),
  search_text text NOT NULL
);

CREATE TABLE contracts (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number text NOT NULL,
  subject text NOT NULL,
  supplier_id integer NOT NULL REFERENCES suppliers,
  inspector_id integer NOT NULL REFERENCES users,
  value_in_cents bigint NOT NULL CHECK (value_in_cents > 0),
  initial_value_in_cents bigint NOT NULL CHECK (initial_value_in_cents > 0),
  start_date date NOT NULL,
  end_date date NOT NULL,
  initial_end_date date NOT NULL,
  closed_at timestamptz,
  closure_reason text,
  version integer NOT NULL DEFAULT 1,
  search_text text NOT NULL,
  CONSTRAINT contracts_term_check CHECK (end_date > start_date AND initial_end_date > start_date),
  CONSTRAINT contracts_closure_check CHECK ((closed_at IS NULL) = (closure_reason IS NULL))
);

-- A regra ICU trata "Ç" e "ç" como iguais em qualquer configuração regional do servidor.
CREATE UNIQUE INDEX contracts_number_key ON contracts (lower(number COLLATE "pt-BR-x-icu"));

CREATE TABLE documents (
  contract_id integer PRIMARY KEY REFERENCES contracts,
  name text NOT NULL,
  content bytea NOT NULL,
  size_in_bytes integer NOT NULL GENERATED ALWAYS AS (octet_length(content)) STORED
);

CREATE TABLE amendments (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contract_id integer NOT NULL REFERENCES contracts,
  sequence integer NOT NULL,
  type text NOT NULL CHECK (type IN ('term', 'value', 'adjustment')),
  percentage numeric(8, 4),
  previous_value_in_cents bigint NOT NULL,
  new_value_in_cents bigint NOT NULL CHECK (new_value_in_cents > 0),
  previous_end_date date NOT NULL,
  new_end_date date NOT NULL,
  justification text NOT NULL,
  author_id integer NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL,
  UNIQUE (contract_id, sequence),
  CONSTRAINT amendments_percentage_check CHECK ((type = 'adjustment') = (percentage IS NOT NULL))
);

CREATE TABLE occurrences (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contract_id integer NOT NULL REFERENCES contracts,
  severity text NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  occurred_on date NOT NULL,
  description text NOT NULL,
  author_id integer NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL
);
CREATE INDEX occurrences_contract_id_idx ON occurrences (contract_id);

CREATE TABLE history_entries (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  contract_id integer NOT NULL REFERENCES contracts,
  action text NOT NULL,
  detail text NOT NULL,
  author_id integer NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL
);
CREATE INDEX history_entries_contract_id_idx ON history_entries (contract_id);

CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'A tabela % só aceita inclusão.', TG_TABLE_NAME;
END
$$;

CREATE TRIGGER amendments_insert_only BEFORE UPDATE OR DELETE OR TRUNCATE ON amendments
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER occurrences_insert_only BEFORE UPDATE OR DELETE OR TRUNCATE ON occurrences
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER history_entries_insert_only BEFORE UPDATE OR DELETE OR TRUNCATE ON history_entries
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
