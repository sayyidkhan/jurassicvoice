CREATE TABLE voice_session_quota (
  day TEXT NOT NULL,
  user_id TEXT NOT NULL,
  starts INTEGER NOT NULL,
  last_started_at INTEGER NOT NULL,
  PRIMARY KEY (day, user_id)
) WITHOUT ROWID;
