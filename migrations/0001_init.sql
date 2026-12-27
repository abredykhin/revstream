-- RevStream initial D1 schema

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  project_slug TEXT NOT NULL,
  project_name TEXT NOT NULL,
  project_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  display_type TEXT NOT NULL,
  app_user_id TEXT NOT NULL,
  original_app_user_id TEXT,
  store TEXT,
  environment TEXT NOT NULL DEFAULT 'PRODUCTION',
  product_id TEXT,
  entitlement_ids TEXT NOT NULL DEFAULT '[]',
  period_type TEXT,
  is_trial_conversion INTEGER NOT NULL DEFAULT 0,
  country_code TEXT,
  currency TEXT,
  price_usd REAL NOT NULL DEFAULT 0,
  price_local REAL,
  takehome_percentage REAL,
  commission_percentage REAL,
  tax_percentage REAL,
  net_usd REAL NOT NULL DEFAULT 0,
  cancel_reason TEXT,
  expiration_reason TEXT,
  transaction_id TEXT,
  original_transaction_id TEXT,
  purchased_at_ms INTEGER NOT NULL,
  expiration_at_ms INTEGER,
  event_timestamp_ms INTEGER NOT NULL,
  received_at_ms INTEGER NOT NULL,
  telegram_notified INTEGER NOT NULL DEFAULT 0,
  raw_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tx_event_ts ON transactions (event_timestamp_ms DESC);
CREATE INDEX IF NOT EXISTS idx_tx_purchased_ts ON transactions (purchased_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_tx_project_ts ON transactions (project_slug, event_timestamp_ms DESC);
CREATE INDEX IF NOT EXISTS idx_tx_display_type ON transactions (display_type, event_timestamp_ms DESC);
CREATE INDEX IF NOT EXISTS idx_tx_app_user ON transactions (app_user_id);
CREATE INDEX IF NOT EXISTS idx_tx_received_at ON transactions (received_at_ms DESC);

CREATE TABLE IF NOT EXISTS passkeys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  device_type TEXT NOT NULL DEFAULT 'multiDevice',
  backed_up INTEGER NOT NULL DEFAULT 0,
  transports TEXT NOT NULL DEFAULT '[]',
  aaguid TEXT,
  name TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL,
  last_used_at_ms INTEGER
);

CREATE TABLE IF NOT EXISTS auth_challenges (
  id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  purpose TEXT NOT NULL,
  expected_uv TEXT NOT NULL DEFAULT 'preferred',
  expires_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_challenges_expires ON auth_challenges (expires_at_ms);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  passkey_id TEXT,
  created_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  last_seen_at_ms INTEGER NOT NULL,
  user_agent TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at_ms);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_metrics (
  date_utc TEXT NOT NULL,
  project_slug TEXT NOT NULL,
  active_users INTEGER NOT NULL DEFAULT 0,
  new_users INTEGER NOT NULL DEFAULT 0,
  active_subs INTEGER NOT NULL DEFAULT 0,
  active_trials INTEGER NOT NULL DEFAULT 0,
  mrr_usd REAL NOT NULL DEFAULT 0,
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (date_utc, project_slug)
);

CREATE INDEX IF NOT EXISTS idx_daily_metrics_date ON daily_metrics (date_utc DESC);
