-- A code only asks. The teacher of the class lets the student in.
CREATE TABLE turma_pedidos(turma_id TEXT NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,created_at TEXT NOT NULL,PRIMARY KEY(turma_id,user_id));
