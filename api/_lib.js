// SenkuMulti — pustaka bersama API lisensi.
// Kode lisensi & kunci admin TIDAK pernah disimpan utuh: hanya hash SHA-256.
// Hash di bawah aman dipublikasikan (kode aslinya acak entropi tinggi,
// dipegang pemilik). Database: Neon lewat HTTP API, DATABASE_URL dari
// environment Vercel (akun musemulti/ardioutlier, bukan tryoutsenku).
const crypto = require("crypto");

const OWNER_CODE_HASH = "ffeece4dd790683205673478ddeebbbc7234ea33d670fa61abaa14fd4db454c6";
const ADMIN_KEY_HASH = "34ffc8e0bfa872ae7f109b99be35b132bb095079b2243a1d829715d48795f12f";

const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const normalizeCode = (s) => String(s || "").trim().toUpperCase().replace(/\s+/g, "");
const codeHash = (code) => sha256(normalizeCode(code));

function hashEquals(a, b) {
  const ba = Buffer.from(String(a)), bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
const isAdmin = (key) => !!key && hashEquals(sha256(String(key).trim()), ADMIN_KEY_HASH);

// Query Neon lewat HTTP (tanpa driver): POST https://<host>/sql
async function sql(query, params = []) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL belum diatur di server");
  const host = new URL(url).host;
  const r = await fetch(`https://${host}/sql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Neon-Connection-String": url },
    body: JSON.stringify({ query, params }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Database error: " + (data.message || r.status));
  return data.rows || [];
}

let migrated = false;
async function ensureSchema() {
  if (migrated) return;
  await sql(`CREATE TABLE IF NOT EXISTS licenses (
    id BIGSERIAL PRIMARY KEY,
    code_hash TEXT UNIQUE NOT NULL,
    plan TEXT NOT NULL DEFAULT 'pro',
    owner_email TEXT,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await sql(`ALTER TABLE licenses
    ADD COLUMN IF NOT EXISTS device_id TEXT,
    ADD COLUMN IF NOT EXISTS code_hint TEXT,
    ADD COLUMN IF NOT EXISTS note TEXT DEFAULT '',
    ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ`);
  await sql(`CREATE TABLE IF NOT EXISTS license_attempts (
    attempt_key TEXT PRIMARY KEY,
    fails INT NOT NULL DEFAULT 0,
    window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
    locked_until TIMESTAMPTZ)`);
  // Order Lynk SenkuMulti: satu refId = satu lisensi. Kode utuh tidak
  // disimpan; code_ciphertext AES-256-GCM hanya untuk retry/resend kode
  // yang sama, licenses tetap hanya menyimpan hash kode.
  await sql(`CREATE TABLE IF NOT EXISTS license_orders (
    id BIGSERIAL PRIMARY KEY,
    ref_id TEXT UNIQUE NOT NULL,
    message_id TEXT,
    buyer_email TEXT NOT NULL,
    amount TEXT,
    product TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending','config_missing','processing','email_failed','sent')),
    license_id BIGINT REFERENCES licenses(id) ON DELETE SET NULL,
    code_ciphertext TEXT,
    code_hint TEXT,
    email_idempotency_key TEXT,
    email_provider_id TEXT,
    attempts INT NOT NULL DEFAULT 0,
    last_error TEXT,
    processing_started_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  migrated = true;
}

// Rem tebak kode lisensi: kunci gabungan IP+perangkat (di-hash,
// IP mentah tidak disimpan). 10 gagal/15 menit -> kunci 15 menit.
function clientIp(req) {
  const fwd = String((req.headers && (req.headers["x-forwarded-for"] || "")) || "");
  return (fwd.split(",")[0] || "").trim() || "unknown";
}
function attemptKey(req, deviceId) {
  return sha256("senkumulti-attempt:" + clientIp(req) + ":" + String(deviceId || ""));
}
// Bucket per-IP saja (tanpa device): menahan tebak kode yang memutar
// deviceId dari satu IP. Ambang sama, kunci terpisah di tabel yang sama.
function ipAttemptKey(req, scope) {
  return sha256("senkumulti-attempt-ip:" + String(scope || "license") + ":" + clientIp(req));
}
// Bersihkan baris percobaan lama supaya tabel tidak tumbuh tanpa batas.
async function cleanupAttempts() {
  await sql(`DELETE FROM license_attempts
    WHERE window_start < now() - interval '1 day'
      AND (locked_until IS NULL OR locked_until < now())`);
}
async function licenseLocked(key) {
  const rows = await sql(
    `SELECT locked_until FROM license_attempts
      WHERE attempt_key=$1 AND locked_until > now()`, [key]);
  return rows.length > 0;
}
async function recordLicenseFail(key) {
  await sql(
    `INSERT INTO license_attempts (attempt_key, fails, window_start)
     VALUES ($1, 1, now())
     ON CONFLICT (attempt_key) DO UPDATE SET
       fails = CASE WHEN license_attempts.window_start < now() - interval '15 minutes'
                    THEN 1 ELSE license_attempts.fails + 1 END,
       window_start = CASE WHEN license_attempts.window_start < now() - interval '15 minutes'
                    THEN now() ELSE license_attempts.window_start END,
       locked_until = CASE WHEN (CASE WHEN license_attempts.window_start < now() - interval '15 minutes'
                    THEN 1 ELSE license_attempts.fails + 1 END) >= 10
                    THEN now() + interval '15 minutes' ELSE license_attempts.locked_until END`,
    [key]);
}
async function clearLicenseFails(key) {
  await sql(`DELETE FROM license_attempts WHERE attempt_key=$1`, [key]);
}

const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function generateCode() {
  const group = () => [...crypto.randomBytes(4)].map((b) => ALPHA[b % ALPHA.length]).join("");
  return "SM-" + [group(), group(), group(), group()].join("-");
}

// APK memuat dashboard dari file:// (origin "null"), jadi fetch ke API
// ini cross-origin dan browser/WebView mengirim preflight OPTIONS.
// Tanpa header ini aktivasi lisensi di HP gagal sebelum sampai server.
function cors(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");
  if (req.method === "OPTIONS") { res.status(204).end(); return true; }
  return false;
}

function readBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  return req.body;
}

// Sesi aplikasi untuk fitur Pro server (Muse Talk): token pendek
// terikat lisensi + perangkat, diterbitkan setelah kode lisensi lolos.
// Token tidak berisi kode lisensi. Tanda tangan HMAC memakai hash kode
// yang hanya ada di database; verifikasi selalu cek lisensi masih aktif,
// belum kedaluwarsa, dan masih terikat perangkat yang sama.
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const deviceHash = (deviceId) => sha256("senkumulti-device:" + String(deviceId || "")).slice(0, 32);
function issueSessionToken(lic) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = ["v1", String(lic.id), String(exp), deviceHash(lic.device_id)].join(".");
  const sig = crypto.createHmac("sha256", lic.code_hash).update(payload).digest("hex");
  return payload + "." + sig;
}
async function verifySessionToken(token) {
  const parts = String(token || "").trim().split(".");
  if (parts.length !== 5 || parts[0] !== "v1") return null;
  const [, id, expRaw, devHash, sig] = parts;
  if (!/^\d+$/.test(id) || !/^\d+$/.test(expRaw)) return null;
  if (Number(expRaw) < Math.floor(Date.now() / 1000)) return null;
  await ensureSchema();
  const rows = await sql(
    `SELECT id, code_hash, plan, active, device_id, expires_at
       FROM licenses WHERE id=$1`, [Number(id)]);
  if (!rows.length) return null;
  const lic = rows[0];
  if (!lic.active || !lic.device_id) return null;
  if (lic.expires_at && new Date(lic.expires_at) < new Date()) return null;
  if (!hashEquals(deviceHash(lic.device_id), devHash)) return null;
  const payload = parts.slice(0, 4).join(".");
  const expected = crypto.createHmac("sha256", lic.code_hash).update(payload).digest("hex");
  if (!hashEquals(expected, sig)) return null;
  return lic;
}
function bearerToken(req) {
  const h = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || "");
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : "";
}
const randomToken = (prefix) => prefix + crypto.randomBytes(32).toString("base64url");

module.exports = {
  OWNER_CODE_HASH, sha256, normalizeCode, codeHash, isAdmin, sql,
  ensureSchema, generateCode, readBody, cors, hashEquals,
  issueSessionToken, verifySessionToken, bearerToken, randomToken,
  attemptKey, ipAttemptKey, cleanupAttempts, licenseLocked, recordLicenseFail, clearLicenseFails,
};
