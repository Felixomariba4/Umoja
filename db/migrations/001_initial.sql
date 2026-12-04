-- Umoja initial PostgreSQL schema. Schema-only migration: deliberately no seed data.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('organizer', 'contributor', 'admin');
CREATE TYPE campaign_status AS ENUM ('draft', 'published', 'hidden', 'suspended');
CREATE TYPE campaign_visibility AS ENUM ('public', 'unlisted');
CREATE TYPE contribution_status AS ENUM ('pending', 'paid', 'failed');
CREATE TYPE report_status AS ENUM ('open', 'reviewed', 'dismissed');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  email varchar(254) NOT NULL UNIQUE,
  password_hash text,
  phone varchar(24),
  gender varchar(40),
  roles user_role[] NOT NULL DEFAULT ARRAY['contributor']::user_role[],
  suspended boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (gender IS NULL OR gender IN ('woman', 'man', 'non_binary', 'self_described', 'prefer_not_to_say'))
);
CREATE TABLE verified_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind varchar(10) NOT NULL CHECK (kind IN ('email', 'phone')),
  value varchar(254) NOT NULL,
  verified_at timestamptz,
  UNIQUE (kind, value),
  UNIQUE (user_id, kind)
);
CREATE TABLE oauth_accounts (
  provider varchar(32) NOT NULL,
  provider_subject varchar(255) NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, provider_subject)
);
CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);

CREATE TABLE campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizer_id uuid NOT NULL REFERENCES users(id),
  title varchar(120) NOT NULL,
  description text NOT NULL,
  category varchar(80) NOT NULL,
  custom_category varchar(80),
  target_minor bigint NOT NULL CHECK (target_minor > 0),
  currency char(3) NOT NULL DEFAULT 'KES' CHECK (currency = 'KES'),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  event_date date,
  event_location varchar(200),
  recipient_type varchar(20) NOT NULL CHECK (recipient_type IN ('organizer', 'beneficiary', 'organization')),
  recipient_name varchar(120) NOT NULL,
  cover_image text,
  visibility campaign_visibility NOT NULL DEFAULT 'public',
  status campaign_status NOT NULL DEFAULT 'draft',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on)
);
CREATE INDEX campaigns_discovery_idx ON campaigns(status, visibility, created_at DESC);
CREATE INDEX campaigns_organizer_idx ON campaigns(organizer_id, created_at DESC);
CREATE TABLE campaign_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  caption varchar(200) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE campaign_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  message varchar(2000) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE campaign_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  display_name varchar(80) NOT NULL,
  message varchar(500) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE pledges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  display_name varchar(80) NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  note varchar(300) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE contributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  display_name varchar(80),
  anonymous boolean NOT NULL DEFAULT false,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL DEFAULT 'KES' CHECK (currency = 'KES'),
  tribute varchar(500) NOT NULL DEFAULT '',
  status contribution_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX contributions_paid_total_idx ON contributions(campaign_id) WHERE status = 'paid';
CREATE TABLE payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contribution_id uuid NOT NULL UNIQUE REFERENCES contributions(id),
  provider varchar(32) NOT NULL,
  reference varchar(128) NOT NULL UNIQUE,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL CHECK (currency = 'KES'),
  provider_status varchar(40),
  created_at timestamptz NOT NULL DEFAULT now(),
  reconciled_at timestamptz
);
CREATE TABLE webhook_events (
  provider varchar(32) NOT NULL,
  provider_event_id varchar(128) NOT NULL,
  event_type varchar(100) NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  processing_error text,
  PRIMARY KEY (provider, provider_event_id)
);
CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id),
  reporter_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  reporter_email varchar(254),
  reason varchar(1000) NOT NULL,
  status report_status NOT NULL DEFAULT 'open',
  reviewed_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE TABLE audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action varchar(100) NOT NULL,
  target_type varchar(40) NOT NULL,
  target_id varchar(128) NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_recent_idx ON audit_log(created_at DESC);
