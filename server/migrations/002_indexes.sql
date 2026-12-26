CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX contracts_list_idx ON contracts ((closed_at IS NOT NULL), end_date, id);
CREATE INDEX contracts_inspector_idx ON contracts (inspector_id, (closed_at IS NOT NULL), end_date, id);
CREATE INDEX contracts_supplier_idx ON contracts (supplier_id);
CREATE INDEX contracts_open_idx ON contracts (end_date) INCLUDE (value_in_cents) WHERE closed_at IS NULL;
CREATE INDEX contracts_search_idx ON contracts USING gin (search_text gin_trgm_ops);
CREATE INDEX suppliers_search_idx ON suppliers USING gin (search_text gin_trgm_ops);

CREATE INDEX sign_in_attempts_email_idx ON sign_in_attempts (email);
CREATE INDEX sign_in_attempts_ip_idx ON sign_in_attempts (ip);
