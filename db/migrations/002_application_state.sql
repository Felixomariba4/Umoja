-- Durable application snapshot used by the current Store adapter. No demo or seed data.
CREATE TABLE application_state (
  id varchar(20) PRIMARY KEY CHECK (id = 'main'),
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
