-- Snapshot of staging application schema; auth tables must be provisioned before use.
CREATE TABLE access_join_attempts(user_id TEXT NOT NULL,day TEXT NOT NULL,attempts INTEGER NOT NULL CHECK(attempts BETWEEN 1 AND 20),PRIMARY KEY(user_id,day));

CREATE TABLE ai_class_allowlist(class_id TEXT PRIMARY KEY NOT NULL,reviewed_by TEXT NOT NULL,expires_at TEXT NOT NULL);

CREATE TABLE ai_global_day(day TEXT PRIMARY KEY NOT NULL,calls INTEGER NOT NULL CHECK(calls BETWEEN 0 AND 400),tokens INTEGER NOT NULL CHECK(tokens BETWEEN 0 AND 1200000));

CREATE TABLE ai_reservations(user_id TEXT NOT NULL,request_id TEXT NOT NULL,day TEXT NOT NULL,operation TEXT NOT NULL CHECK(operation IN('practice','assignment_generation','school_correction')),reserved_tokens INTEGER NOT NULL CHECK(reserved_tokens BETWEEN 128 AND 8000),dispatch_at TEXT,completed_at TEXT,provider TEXT CHECK(provider='mock'),outcome TEXT CHECK(outcome IN('success','failure')),redaction_count INTEGER CHECK(redaction_count BETWEEN 0 AND 40000),PRIMARY KEY(user_id,request_id));

CREATE TABLE ai_school_attempts(request_id TEXT PRIMARY KEY NOT NULL,actor_id TEXT NOT NULL,delivery_id TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN('active','completed','failed','expired')),lease_until TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,closed_at TEXT,recovered_by TEXT);

CREATE TABLE ai_school_review_versions(delivery_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>=0),request_id TEXT NOT NULL UNIQUE,actor_id TEXT NOT NULL,state TEXT NOT NULL CHECK(state IN('ai','draft','approved','rejected','published')),origin TEXT NOT NULL DEFAULT 'ai' CHECK(origin IN('ai','manual')),feedback TEXT NOT NULL CHECK(json_valid(feedback)),reason TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(delivery_id,version));

CREATE TABLE ai_user_day(user_id TEXT NOT NULL,day TEXT NOT NULL,calls INTEGER NOT NULL CHECK(calls BETWEEN 0 AND 40),tokens INTEGER NOT NULL CHECK(tokens BETWEEN 0 AND 120000),PRIMARY KEY(user_id,day));

CREATE TABLE audit_logs(id TEXT PRIMARY KEY NOT NULL,actor_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,action TEXT NOT NULL,target_user_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,metadata TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(metadata)),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE aufgabas_turma(id TEXT PRIMARY KEY NOT NULL,turma_id TEXT NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,niveau TEXT NOT NULL,aufgabenstellung TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE(id,turma_id));

CREATE TABLE entregas_turma(id TEXT PRIMARY KEY NOT NULL,tarefa_id TEXT NOT NULL,turma_id TEXT NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,aluno_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,aluno_email TEXT,texto TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'enviada' CHECK(status IN('enviada','em_correcao_ia','corrigida_ia','corrigida_professora','recusada')),enviado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,corrigido_em TEXT,feedback TEXT CHECK(json_valid(feedback)),UNIQUE(tarefa_id,aluno_id),FOREIGN KEY(tarefa_id,turma_id) REFERENCES aufgabas_turma(id,turma_id) ON DELETE CASCADE);

CREATE TABLE erros_aprendizagem(id TEXT PRIMARY KEY NOT NULL,user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,historico_id TEXT REFERENCES historico(id) ON DELETE SET NULL,entrega_id TEXT REFERENCES entregas_turma(id) ON DELETE SET NULL,niveau TEXT,categoria TEXT NOT NULL,subcategoria TEXT,original TEXT NOT NULL,correto TEXT,explicacao TEXT,resolvido INTEGER NOT NULL DEFAULT 0 CHECK(resolvido IN(0,1)),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE historico(id TEXT PRIMARY KEY NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,niveau TEXT NOT NULL,textsorte TEXT NOT NULL,schwierigkeit INTEGER NOT NULL,thema TEXT,texto_aluno TEXT,nivel_atingido TEXT,status TEXT,erfuellung TEXT,aufbau TEXT,sprache TEXT,tipp TEXT,korrekturen TEXT,user_id TEXT REFERENCES "user"(id),aufgabe_id TEXT REFERENCES aufgabas_turma(id) ON DELETE SET NULL);

CREATE TABLE modellsaetze(id TEXT PRIMARY KEY NOT NULL,niveau TEXT NOT NULL,textsorte TEXT NOT NULL,filename TEXT NOT NULL,texto TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE perfis(user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,nome TEXT,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,role TEXT NOT NULL DEFAULT 'student' CHECK(role IN('student','teacher','admin')));

CREATE TABLE privacy_events(request_id TEXT PRIMARY KEY NOT NULL,user_id TEXT NOT NULL,policy_version TEXT NOT NULL,practice_enabled INTEGER NOT NULL CHECK(practice_enabled IN(0,1)),school_enabled INTEGER NOT NULL CHECK(school_enabled IN(0,1)),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE privacy_preferences(user_id TEXT PRIMARY KEY NOT NULL,policy_version TEXT NOT NULL,practice_enabled INTEGER NOT NULL DEFAULT 0 CHECK(practice_enabled IN(0,1)),school_enabled INTEGER NOT NULL DEFAULT 0 CHECK(school_enabled IN(0,1)),changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE privacy_requests(request_id TEXT PRIMARY KEY NOT NULL,user_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('export','delete')),state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN('pending','completed','denied')),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE professores(user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id));

CREATE TABLE progresso_resumos(user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,nivel_atual TEXT,total_atividades INTEGER NOT NULL DEFAULT 0,media_pontos REAL,atividades_30d INTEGER NOT NULL DEFAULT 0,atualizado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE rascunhos(user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id),niveau TEXT NOT NULL,tipo_key TEXT NOT NULL,schwierigkeit INTEGER,aufgaba_obj TEXT NOT NULL CHECK(json_valid(aufgaba_obj)),texto TEXT NOT NULL DEFAULT '',segundos_restantes INTEGER NOT NULL DEFAULT 0,atualizado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE TABLE turma_membros(turma_id TEXT NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES "user"(id),joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(turma_id,user_id));

CREATE TABLE turmas(id TEXT PRIMARY KEY NOT NULL,professor_id TEXT NOT NULL REFERENCES "user"(id),nome TEXT NOT NULL,codigo TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,aberta INTEGER NOT NULL DEFAULT 1 CHECK(aberta IN(0,1)));

CREATE TABLE uso_diario(user_id TEXT NOT NULL REFERENCES "user"(id),dia TEXT NOT NULL DEFAULT CURRENT_DATE,contador INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,dia));

CREATE TABLE vocabulario(id TEXT PRIMARY KEY NOT NULL,user_id TEXT NOT NULL REFERENCES "user"(id),wort TEXT NOT NULL,bedeutung TEXT NOT NULL,beispiel TEXT,niveau TEXT,intervalo_dias INTEGER NOT NULL DEFAULT 1,fator_facilidade REAL NOT NULL DEFAULT 2.5,proxima_revisao TEXT NOT NULL DEFAULT CURRENT_DATE,criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);

CREATE INDEX historico_aufgabe_id_idx ON historico(aufgabe_id);

CREATE INDEX idx_audit_logs_actor_created ON audit_logs(actor_id,created_at DESC);

CREATE INDEX idx_audit_logs_target_created ON audit_logs(target_user_id,created_at DESC);

CREATE INDEX idx_aufgabas_turma_turma_id ON aufgabas_turma(turma_id);

CREATE INDEX idx_entregas_turma_aluno ON entregas_turma(aluno_id);

CREATE INDEX idx_entregas_turma_tarefa ON entregas_turma(tarefa_id);

CREATE INDEX idx_entregas_turma_turma ON entregas_turma(turma_id);

CREATE INDEX idx_erros_aprendizagem_entrega ON erros_aprendizagem(entrega_id);

CREATE INDEX idx_erros_aprendizagem_historico ON erros_aprendizagem(historico_id);

CREATE INDEX idx_erros_aprendizagem_user_category ON erros_aprendizagem(user_id,categoria,subcategoria);

CREATE INDEX idx_erros_aprendizagem_user_created ON erros_aprendizagem(user_id,created_at DESC);

CREATE INDEX idx_historico_user_id ON historico(user_id);

CREATE INDEX idx_perfis_role ON perfis(role);

CREATE INDEX idx_turma_membros_user_id ON turma_membros(user_id);

CREATE INDEX idx_turmas_professor_id ON turmas(professor_id);

CREATE INDEX idx_vocabulario_user_id ON vocabulario(user_id);

CREATE UNIQUE INDEX privacy_one_pending ON privacy_requests(user_id,kind) WHERE state='pending';

CREATE UNIQUE INDEX school_one_active ON ai_school_attempts(delivery_id) WHERE state='active';
