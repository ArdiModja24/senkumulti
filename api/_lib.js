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
  migrated = true;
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
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
  if (req.method === "OPTIONS") { res.status(204).end(); return true; }
  return false;
}

function readBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  return req.body;
}

module.exports = { OWNER_CODE_HASH, sha256, normalizeCode, codeHash, isAdmin, sql, ensureSchema, generateCode, readBody, cors };
