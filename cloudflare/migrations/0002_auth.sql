-- Auth tables. Core names/columns follow Better Auth (user, session, account, verification)
-- so the library can replace cloudflare/src/auth.mjs later. All timestamps are ISO-8601 UTC TEXT.
-- session.token, verification.id and auth_rate.key hold SHA-256 digests, never the raw value.
CREATE TABLE "user"(id TEXT PRIMARY KEY NOT NULL,name TEXT NOT NULL,email TEXT NOT NULL UNIQUE CHECK(email=lower(email)),emailVerified INTEGER NOT NULL DEFAULT 0 CHECK(emailVerified IN(0,1)),image TEXT,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL);

CREATE TABLE session(id TEXT PRIMARY KEY NOT NULL,userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,token TEXT NOT NULL UNIQUE,expiresAt TEXT NOT NULL,ipAddress TEXT,userAgent TEXT,aal INTEGER NOT NULL DEFAULT 1 CHECK(aal IN(1,2)),createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL);

CREATE TABLE account(id TEXT PRIMARY KEY NOT NULL,accountId TEXT NOT NULL,providerId TEXT NOT NULL,userId TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,accessToken TEXT,refreshToken TEXT,idToken TEXT,accessTokenExpiresAt TEXT,refreshTokenExpiresAt TEXT,scope TEXT,password TEXT,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL,UNIQUE(providerId,accountId));

CREATE TABLE verification(id TEXT PRIMARY KEY NOT NULL,identifier TEXT NOT NULL,value TEXT NOT NULL,expiresAt TEXT NOT NULL,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL);

CREATE TABLE auth_totp(userId TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,secret TEXT NOT NULL,confirmed INTEGER NOT NULL DEFAULT 0 CHECK(confirmed IN(0,1)),lastStep INTEGER NOT NULL DEFAULT 0);

CREATE TABLE auth_rate(key TEXT PRIMARY KEY NOT NULL,slot INTEGER NOT NULL,hits INTEGER NOT NULL);

CREATE INDEX idx_session_user ON session(userId);

CREATE INDEX idx_account_user ON account(userId);

CREATE INDEX idx_verification_identifier ON verification(identifier);
