-- Real AI provider: the ledger accepts it and records neurons (Workers AI's billing unit).
CREATE TABLE ai_reservations_new(user_id TEXT NOT NULL,request_id TEXT NOT NULL,day TEXT NOT NULL,operation TEXT NOT NULL CHECK(operation IN('practice','assignment_generation','school_correction')),reserved_tokens INTEGER NOT NULL CHECK(reserved_tokens BETWEEN 128 AND 8000),dispatch_at TEXT,completed_at TEXT,provider TEXT CHECK(provider IN('mock','workers-ai')),outcome TEXT CHECK(outcome IN('success','failure')),redaction_count INTEGER CHECK(redaction_count BETWEEN 0 AND 40000),neurons REAL CHECK(neurons>=0),PRIMARY KEY(user_id,request_id));

INSERT INTO ai_reservations_new(user_id,request_id,day,operation,reserved_tokens,dispatch_at,completed_at,provider,outcome,redaction_count) SELECT user_id,request_id,day,operation,reserved_tokens,dispatch_at,completed_at,provider,outcome,redaction_count FROM ai_reservations;

DROP TABLE ai_reservations;

ALTER TABLE ai_reservations_new RENAME TO ai_reservations;

-- Hard ceiling below the free 10,000 neurons a day; the CHECK holds even if the code is wrong.
CREATE TABLE ai_neurons_day(day TEXT PRIMARY KEY NOT NULL,neurons REAL NOT NULL CHECK(neurons BETWEEN 0 AND 9000));

ALTER TABLE privacy_requests ADD COLUMN closed_by TEXT;

ALTER TABLE privacy_requests ADD COLUMN closed_at TEXT;
