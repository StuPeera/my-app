CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  phone VARCHAR(50) NOT NULL DEFAULT '',
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer'
    CHECK (role IN ('admin', 'employee', 'customer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS repair_cases (
  id SERIAL PRIMARY KEY,
  owner_name VARCHAR(120) NOT NULL,
  owner_phone VARCHAR(50) NOT NULL DEFAULT '',
  license_plate VARCHAR(30) NOT NULL,
  make VARCHAR(80) NOT NULL DEFAULT '',
  model VARCHAR(80) NOT NULL DEFAULT '',
  vehicle_year SMALLINT,
  color VARCHAR(50) NOT NULL DEFAULT '',
  vin VARCHAR(40) NOT NULL DEFAULT '',
  mileage INTEGER,
  issue TEXT NOT NULL,
  repair_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  employee VARCHAR(120) NOT NULL DEFAULT '',
  status VARCHAR(30) NOT NULL DEFAULT 'New'
    CHECK (status IN ('New', 'In Progress', 'Awaiting Parts', 'Ready', 'Completed')),
  notes TEXT NOT NULL DEFAULT '',
  customer_id INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE repair_cases
ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS repair_cases_license_plate_idx ON repair_cases (license_plate);
CREATE INDEX IF NOT EXISTS repair_cases_status_idx ON repair_cases (status);
CREATE INDEX IF NOT EXISTS repair_cases_customer_idx ON repair_cases (customer_id);
CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions (user_id);

CREATE OR REPLACE FUNCTION set_repair_case_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS repair_cases_updated_at ON repair_cases;
CREATE TRIGGER repair_cases_updated_at
BEFORE UPDATE ON repair_cases
FOR EACH ROW EXECUTE FUNCTION set_repair_case_updated_at();
