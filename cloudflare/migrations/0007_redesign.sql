-- What the new screens need. Only adds columns and tables, so the version before this one keeps working on the same database.
ALTER TABLE perfis ADD COLUMN nivel TEXT CHECK(nivel IN('A2','B1','C1'));
ALTER TABLE perfis ADD COLUMN ultima_entrada TEXT;
ALTER TABLE perfis ADD COLUMN faixa TEXT CHECK(faixa IN('adulto','menor'));
ALTER TABLE perfis ADD COLUMN autorizacao TEXT;

ALTER TABLE turmas ADD COLUMN nivel TEXT CHECK(nivel IN('A2','B1','C1'));
ALTER TABLE turmas ADD COLUMN arquivada_em TEXT;

ALTER TABLE aufgabas_turma ADD COLUMN titulo TEXT;
ALTER TABLE aufgabas_turma ADD COLUMN prazo TEXT;
ALTER TABLE aufgabas_turma ADD COLUMN min_palavras INTEGER CHECK(min_palavras BETWEEN 0 AND 2000);
ALTER TABLE aufgabas_turma ADD COLUMN aceita_atraso INTEGER NOT NULL DEFAULT 1 CHECK(aceita_atraso IN(0,1));
ALTER TABLE aufgabas_turma ADD COLUMN encerrada_em TEXT;
ALTER TABLE aufgabas_turma ADD COLUMN prova_min INTEGER CHECK(prova_min BETWEEN 1 AND 600);
ALTER TABLE aufgabas_turma ADD COLUMN tempo_extra INTEGER NOT NULL DEFAULT 0 CHECK(tempo_extra IN(0,1));
-- A pupil's own mock exam, sent to the teacher for an opinion: nobody else in the class sees it.
ALTER TABLE aufgabas_turma ADD COLUMN so_para TEXT REFERENCES "user"(id) ON DELETE CASCADE;

-- Status 'recusada' means: the teacher gave the text back, with a message.
ALTER TABLE entregas_turma ADD COLUMN recado TEXT;
ALTER TABLE entregas_turma ADD COLUMN devolvida_em TEXT;
ALTER TABLE entregas_turma ADD COLUMN atrasada INTEGER NOT NULL DEFAULT 0 CHECK(atrasada IN(0,1));
ALTER TABLE entregas_turma ADD COLUMN lido_em TEXT;

ALTER TABLE historico ADD COLUMN autoavaliacao TEXT CHECK(json_valid(autoavaliacao));
ALTER TABLE historico ADD COLUMN min_palavras INTEGER;
ALTER TABLE historico ADD COLUMN prova_min INTEGER;

ALTER TABLE privacy_preferences ADD COLUMN photos_enabled INTEGER NOT NULL DEFAULT 0 CHECK(photos_enabled IN(0,1));
ALTER TABLE privacy_events ADD COLUMN photos_enabled INTEGER NOT NULL DEFAULT 0 CHECK(photos_enabled IN(0,1));
ALTER TABLE privacy_requests ADD COLUMN motivo TEXT;

ALTER TABLE auth_totp ADD COLUMN novo TEXT;
ALTER TABLE auth_totp ADD COLUMN novo_em TEXT;
ALTER TABLE auth_totp ADD COLUMN confirmado_em TEXT;

-- The teacher's unfinished feedback. What is published goes to ai_school_review_versions, as before.
CREATE TABLE correcoes(entrega_id TEXT PRIMARY KEY NOT NULL REFERENCES entregas_turma(id) ON DELETE CASCADE,autor_id TEXT NOT NULL,rascunho TEXT NOT NULL CHECK(json_valid(rascunho)),atualizado_em TEXT NOT NULL);

-- Unfinished texts, one per task or exercise. The old table rascunhos holds a single one per person.
CREATE TABLE escritos(user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,chave TEXT NOT NULL,titulo TEXT NOT NULL,dados TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(dados)),texto TEXT NOT NULL,atualizado_em TEXT NOT NULL,PRIMARY KEY(user_id,chave));

CREATE TABLE avisos(id TEXT PRIMARY KEY NOT NULL,user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,tipo TEXT NOT NULL,titulo TEXT NOT NULL,texto TEXT NOT NULL DEFAULT '',rota TEXT NOT NULL DEFAULT '',criado_em TEXT NOT NULL,visto_em TEXT);
CREATE INDEX idx_avisos_user ON avisos(user_id,criado_em DESC);

-- The account is created only when the person accepts.
CREATE TABLE convites(id TEXT PRIMARY KEY NOT NULL,email TEXT NOT NULL,papel TEXT NOT NULL CHECK(papel IN('student','teacher')),criado_por TEXT,criado_em TEXT NOT NULL,vence_em TEXT NOT NULL,aceito_em TEXT,cancelado_em TEXT,autorizado_por TEXT,autorizado_em TEXT);
CREATE INDEX idx_convites_email ON convites(email);
