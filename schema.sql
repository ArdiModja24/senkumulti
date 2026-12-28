-- SenkuMulti — skema Neon (akun musemulti = ardioutlier)
-- Jalankan di Neon SQL Editor project SenkuMulti. JANGAN di project tryoutsenku (dexter).

CREATE TABLE IF NOT EXISTS users (
  id          BIGSERIAL PRIMARY KEY,
  email       TEXT UNIQUE NOT NULL,
  plan        TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro','pro-bos')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS licenses (
  id          BIGSERIAL PRIMARY KEY,
  code_hash   TEXT UNIQUE NOT NULL,           -- simpan hash, bukan kode asli
  plan        TEXT NOT NULL DEFAULT 'pro',
  owner_email TEXT,
  active      BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE licenses
  ADD COLUMN IF NOT EXISTS device_id TEXT,
  ADD COLUMN IF NOT EXISTS code_hint TEXT,
  ADD COLUMN IF NOT EXISTS note TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

-- Order Lynk SenkuMulti Pro: satu ref_id = satu lisensi.
-- licenses hanya hash; code_ciphertext AES-256-GCM untuk retry/resend
-- kode yang sama, bukan plaintext.
CREATE TABLE IF NOT EXISTS license_orders (
  id                      BIGSERIAL PRIMARY KEY,
  ref_id                  TEXT UNIQUE NOT NULL,
  message_id              TEXT,
  buyer_email             TEXT NOT NULL,
  amount                  TEXT,
  product                 TEXT NOT NULL,
  status                  TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','config_missing','processing','email_failed','sent')),
  license_id              BIGINT REFERENCES licenses(id) ON DELETE SET NULL,
  code_ciphertext         TEXT,
  code_hint               TEXT,
  email_idempotency_key   TEXT,
  email_provider_id       TEXT,
  attempts                INT NOT NULL DEFAULT 0,
  last_error              TEXT,
  processing_started_at   TIMESTAMPTZ,
  sent_at                 TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS slots (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT REFERENCES users(id) ON DELETE CASCADE,
  slot_no     INT NOT NULL CHECK (slot_no BETWEEN 1 AND 20),
  name        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'Belum login',
  mana_weekly INT NOT NULL DEFAULT 100 CHECK (mana_weekly BETWEEN 0 AND 100),
  mana_bonus  INT NOT NULL DEFAULT 100 CHECK (mana_bonus BETWEEN 0 AND 100),
  note        TEXT DEFAULT '',
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, slot_no)
);

-- Muse Talk Pro Relay: ruang terpisah per lisensi. Kunci peserta dan
-- lease job hanya disimpan sebagai hash; riwayat server retensi 90 hari.
CREATE TABLE IF NOT EXISTS talk_participants (
  id          BIGSERIAL PRIMARY KEY,
  license_id  BIGINT NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  role_prompt TEXT NOT NULL DEFAULT '',
  is_owner    BOOLEAN NOT NULL DEFAULT false,
  key_hash    TEXT UNIQUE NOT NULL,
  signal_id   TEXT UNIQUE NOT NULL,
  enabled     BOOLEAN NOT NULL DEFAULT true,
  deleted_at  TIMESTAMPTZ,
  last_poll_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS talk_messages (
  id                BIGSERIAL PRIMARY KEY,
  license_id        BIGINT NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
  root_id           BIGINT,
  sender_type       TEXT NOT NULL CHECK (sender_type IN ('user','muse','system')),
  participant_id    BIGINT REFERENCES talk_participants(id) ON DELETE SET NULL,
  sender_name       TEXT NOT NULL,
  body              TEXT NOT NULL,
  mode              TEXT NOT NULL DEFAULT 'all',
  participant_order JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_turns       INT NOT NULL DEFAULT 1,
  turn_no           INT NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS talk_jobs (
  id                 BIGSERIAL PRIMARY KEY,
  license_id         BIGINT NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
  participant_id     BIGINT NOT NULL REFERENCES talk_participants(id) ON DELETE CASCADE,
  root_id            BIGINT NOT NULL REFERENCES talk_messages(id) ON DELETE CASCADE,
  trigger_message_id BIGINT REFERENCES talk_messages(id) ON DELETE SET NULL,
  mode               TEXT NOT NULL DEFAULT 'all',
  participant_order  JSONB NOT NULL DEFAULT '[]'::jsonb,
  turn_no            INT NOT NULL DEFAULT 1,
  total_turns        INT NOT NULL DEFAULT 1,
  status             TEXT NOT NULL DEFAULT 'queued'
                     CHECK (status IN ('queued','processing','done','skipped','failed')),
  lease_hash         TEXT,
  lease_expires_at   TIMESTAMPTZ,
  attempts           INT NOT NULL DEFAULT 0,
  last_seq           INT NOT NULL DEFAULT 0,
  progress_text      TEXT NOT NULL DEFAULT '',
  result_message_id  BIGINT REFERENCES talk_messages(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at       TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS broadcast_log (
  id         BIGSERIAL PRIMARY KEY,
  body       TEXT NOT NULL,
  targets    INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Catatan: Bank API Key TIDAK ada tabelnya — key hanya terenkripsi lokal di perangkat.
