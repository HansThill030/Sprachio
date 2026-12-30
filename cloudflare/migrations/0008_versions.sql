-- Texts that lost against a version from another device. Kept 30 days, so that a choice can be undone. Only adds, so the version before keeps working.
CREATE TABLE versoes(user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,id TEXT NOT NULL,chave TEXT NOT NULL,texto TEXT NOT NULL,em TEXT NOT NULL,PRIMARY KEY(user_id,id));
CREATE INDEX idx_versoes_chave ON versoes(user_id,chave,em DESC);
ALTER TABLE correcoes ADD COLUMN aparelho TEXT;
-- Read on every start page or correction; without these the database went through the whole table.
CREATE INDEX IF NOT EXISTS idx_pedidos_user ON turma_pedidos(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_delivery ON ai_school_attempts(delivery_id);
