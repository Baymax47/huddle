-- Huddle database schema (Postgres / Neon). Run once on an empty database:
--   psql "$DATABASE_URL" -f schema.sql

CREATE TABLE IF NOT EXISTS huddles (
  id text NOT NULL,
  title text NOT NULL,
  kind text NOT NULL DEFAULT 'plan'::text,
  stage text NOT NULL DEFAULT 'planning'::text,
  plan jsonb NOT NULL DEFAULT '{}'::jsonb,
  plan_ui text,
  host_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  tz text NOT NULL DEFAULT 'Asia/Kolkata'::text,
  planned_through bigint NOT NULL DEFAULT 0,
  planning_until timestamptz,
  plan_error text,
  locked_at timestamptz,
  approved text[] NOT NULL DEFAULT '{}'::text[],
  version integer NOT NULL DEFAULT 1,
  locked_plan jsonb,
  reopened jsonb,
  changes jsonb,
  PRIMARY KEY (id),
  CHECK (stage IN ('planning', 'locked', 'burned'))
);

CREATE TABLE IF NOT EXISTS members (
  id text NOT NULL,
  huddle_id text NOT NULL,
  name text NOT NULL,
  color text NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  claimed boolean NOT NULL DEFAULT true,
  PRIMARY KEY (id),
  FOREIGN KEY (huddle_id) REFERENCES huddles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
  id bigserial NOT NULL,
  huddle_id text NOT NULL,
  member_id text,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL DEFAULT 'chat'::text,
  PRIMARY KEY (id),
  FOREIGN KEY (huddle_id) REFERENCES huddles(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id text NOT NULL,
  huddle_id text NOT NULL,
  member_id text,
  body text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  FOREIGN KEY (huddle_id) REFERENCES huddles(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS expenses (
  id text NOT NULL,
  huddle_id text NOT NULL,
  paid_by text NOT NULL,
  amount_minor integer NOT NULL,
  label text NOT NULL,
  split_between text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  currency text NOT NULL DEFAULT 'INR'::text,
  source text NOT NULL DEFAULT 'chat'::text,
  PRIMARY KEY (id),
  CHECK (amount_minor >= 0),
  FOREIGN KEY (huddle_id) REFERENCES huddles(id) ON DELETE CASCADE,
  FOREIGN KEY (paid_by) REFERENCES members(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS monid_cache (
  key text NOT NULL,
  endpoint text NOT NULL,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (key)
);

CREATE TABLE IF NOT EXISTS monid_calls (
  id bigserial NOT NULL,
  huddle_id text,
  endpoint text NOT NULL,
  cost_usd numeric NOT NULL DEFAULT 0,
  cached boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id),
  FOREIGN KEY (huddle_id) REFERENCES huddles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS push_subs (
  endpoint text NOT NULL,
  huddle_id text NOT NULL,
  member_id text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (endpoint, huddle_id),
  FOREIGN KEY (huddle_id) REFERENCES huddles(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS members_huddle_idx ON members (huddle_id);
CREATE INDEX IF NOT EXISTS messages_huddle_idx ON messages (huddle_id, id);
CREATE INDEX IF NOT EXISTS tasks_huddle_idx ON tasks (huddle_id);
CREATE INDEX IF NOT EXISTS expenses_huddle_idx ON expenses (huddle_id);
CREATE INDEX IF NOT EXISTS monid_calls_huddle_idx ON monid_calls (huddle_id);
CREATE INDEX IF NOT EXISTS push_subs_huddle ON push_subs (huddle_id);
