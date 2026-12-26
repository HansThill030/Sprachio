-- Independent audit, December 2026: AI budget per person, suspended accounts, removed pupils stay out.
ALTER TABLE ai_user_day ADD COLUMN neurons REAL NOT NULL DEFAULT 0 CHECK(neurons>=0);

ALTER TABLE perfis ADD COLUMN suspended_at TEXT;

CREATE TABLE turma_bloqueios(turma_id TEXT NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(turma_id,user_id));
