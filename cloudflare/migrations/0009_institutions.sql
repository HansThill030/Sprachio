-- Institutions, and the ties of people to them. Only adds: no account and no class that exists is tied to anything here.
-- Studying needs no tie. Teaching and administering an institution happen only inside one.
CREATE TABLE instituicoes(id TEXT PRIMARY KEY NOT NULL,nome TEXT NOT NULL CHECK(length(trim(nome)) BETWEEN 1 AND 120),tipo TEXT NOT NULL CHECK(tipo IN('escola','curso','particular')),criado_em TEXT NOT NULL);

-- `ate` empty: the tie is alive. One that ended is never opened again; a new row tells the new time.
CREATE TABLE vinculos(id TEXT PRIMARY KEY NOT NULL DEFAULT(lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-a'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))),user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,instituicao_id TEXT NOT NULL REFERENCES instituicoes(id),papel TEXT NOT NULL CHECK(papel IN('student','teacher','admin')),desde TEXT NOT NULL,ate TEXT,CHECK(ate IS NULL OR ate>=desde));
CREATE UNIQUE INDEX idx_vinculos_vivo ON vinculos(user_id,instituicao_id,papel) WHERE ate IS NULL;
CREATE INDEX idx_vinculos_instituicao ON vinculos(instituicao_id,papel) WHERE ate IS NULL;

ALTER TABLE turmas ADD COLUMN instituicao_id TEXT REFERENCES instituicoes(id);
ALTER TABLE convites ADD COLUMN instituicao_id TEXT REFERENCES instituicoes(id);
CREATE INDEX idx_turmas_instituicao ON turmas(instituicao_id);

-- The rules live in the database, so that they also hold for the code of an older version put back in a hurry:
-- whoever owns a class of an institution has a living tie as its teacher, and whoever sits in it has one as its pupil.
-- A class without institution works as it always did.
CREATE TRIGGER turma_nova BEFORE INSERT ON turmas
WHEN CASE WHEN NEW.instituicao_id IS NULL THEN EXISTS(SELECT 1 FROM vinculos WHERE user_id=NEW.professor_id AND papel='teacher' AND ate IS NULL)
  ELSE NOT EXISTS(SELECT 1 FROM vinculos WHERE user_id=NEW.professor_id AND instituicao_id=NEW.instituicao_id AND papel='teacher' AND ate IS NULL) END
BEGIN SELECT RAISE(ABORT,'class outside the institutions of its teacher'); END;

CREATE TRIGGER turma_professor BEFORE UPDATE OF professor_id ON turmas
WHEN NEW.professor_id<>OLD.professor_id AND CASE WHEN NEW.instituicao_id IS NULL THEN EXISTS(SELECT 1 FROM vinculos WHERE user_id=NEW.professor_id AND papel='teacher' AND ate IS NULL)
  ELSE NOT EXISTS(SELECT 1 FROM vinculos WHERE user_id=NEW.professor_id AND instituicao_id=NEW.instituicao_id AND papel='teacher' AND ate IS NULL) END
BEGIN SELECT RAISE(ABORT,'class outside the institutions of its teacher'); END;

CREATE TRIGGER turma_fica BEFORE UPDATE OF instituicao_id ON turmas WHEN NEW.instituicao_id IS NOT OLD.instituicao_id
BEGIN SELECT RAISE(ABORT,'a class stays in its institution'); END;

-- Notices name pupils. The teacher before keeps none about a class of an institution.
CREATE TRIGGER turma_avisos AFTER UPDATE OF professor_id ON turmas WHEN NEW.professor_id<>OLD.professor_id AND NEW.instituicao_id IS NOT NULL
BEGIN DELETE FROM avisos WHERE user_id=OLD.professor_id AND (rota='#/turma/'||NEW.id||'/pedidos' OR rota IN(SELECT '#/correcao/'||id FROM entregas_turma WHERE turma_id=NEW.id)); END;

-- The seat is given by the teacher of the class: that is the proof of the tie.
CREATE TRIGGER lugar_vinculo BEFORE INSERT ON turma_membros
WHEN EXISTS(SELECT 1 FROM turmas t WHERE t.id=NEW.turma_id AND t.instituicao_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM vinculos v WHERE v.user_id=NEW.user_id AND v.instituicao_id=t.instituicao_id AND v.papel='student' AND v.ate IS NULL))
BEGIN INSERT INTO vinculos(user_id,instituicao_id,papel,desde) SELECT NEW.user_id,instituicao_id,'student',NEW.joined_at FROM turmas WHERE id=NEW.turma_id; END;

CREATE TRIGGER vinculo_papel BEFORE INSERT ON vinculos
WHEN NEW.papel<>'student' AND NEW.ate IS NULL AND NOT EXISTS(SELECT 1 FROM perfis WHERE user_id=NEW.user_id AND role<>'student')
BEGIN SELECT RAISE(ABORT,'only a staff account, which has a second factor'); END;

CREATE TRIGGER perfil_papel BEFORE UPDATE OF role ON perfis
WHEN NEW.role='student' AND OLD.role<>'student' AND EXISTS(SELECT 1 FROM vinculos WHERE user_id=NEW.user_id AND papel<>'student' AND ate IS NULL)
BEGIN SELECT RAISE(ABORT,'ties as staff end first'); END;

CREATE TRIGGER vinculo_fixo BEFORE UPDATE ON vinculos
WHEN OLD.ate IS NOT NULL OR NEW.user_id<>OLD.user_id OR NEW.instituicao_id<>OLD.instituicao_id OR NEW.papel<>OLD.papel
BEGIN SELECT RAISE(ABORT,'a tie only ends'); END;

CREATE TRIGGER vinculo_turmas BEFORE UPDATE OF ate ON vinculos
WHEN NEW.ate IS NOT NULL AND OLD.papel='teacher' AND EXISTS(SELECT 1 FROM turmas WHERE professor_id=OLD.user_id AND instituicao_id=OLD.instituicao_id)
BEGIN SELECT RAISE(ABORT,'the classes change hands first'); END;

-- A pupil who leaves the institution leaves its classes in the same moment. Texts handed in stay.
CREATE TRIGGER vinculo_lugares AFTER UPDATE OF ate ON vinculos WHEN NEW.ate IS NOT NULL AND NEW.papel='student'
BEGIN
  DELETE FROM turma_membros WHERE user_id=NEW.user_id AND turma_id IN(SELECT id FROM turmas WHERE instituicao_id=NEW.instituicao_id);
  DELETE FROM turma_pedidos WHERE user_id=NEW.user_id AND turma_id IN(SELECT id FROM turmas WHERE instituicao_id=NEW.instituicao_id);
END;

CREATE TRIGGER vinculo_apagado BEFORE DELETE ON vinculos
WHEN OLD.ate IS NULL AND (OLD.papel='teacher' AND EXISTS(SELECT 1 FROM turmas WHERE professor_id=OLD.user_id AND instituicao_id=OLD.instituicao_id)
  OR OLD.papel='student' AND EXISTS(SELECT 1 FROM turma_membros m JOIN turmas t ON t.id=m.turma_id WHERE m.user_id=OLD.user_id AND t.instituicao_id=OLD.instituicao_id))
BEGIN SELECT RAISE(ABORT,'the tie is in use'); END;
