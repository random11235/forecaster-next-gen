-- The backend's token store (#543; spec #399's "What the backend stores"): one token record per GitHub user, keyed by
-- their numeric user ID, and one row per session. Applied to D1 by the deploy job (`wrangler d1 migrations apply`), and
-- to Seam E's in-memory SQLite by test/backend/memoryD1.ts. Times are milliseconds since the epoch.
CREATE TABLE users (
  -- the GitHub user ID
  id INTEGER PRIMARY KEY,
  -- the access token, its expiry, the refresh token and its expiry, as JSON encrypted with AES-GCM, base64; and its IV
  tokens TEXT NOT NULL,
  iv TEXT NOT NULL,
  -- the version of the key they were encrypted under
  key_version INTEGER NOT NULL,
  -- a live refresh claim: its random ID and when it expires
  refresh_claim TEXT,
  refresh_claim_until INTEGER,
  last_used INTEGER NOT NULL
);

CREATE TABLE sessions (
  -- the SHA-256 of the session's secret, base64url; the secret itself is only in the EM's cookie
  secret_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  last_used INTEGER NOT NULL
);

CREATE INDEX sessions_by_user ON sessions (user_id);
