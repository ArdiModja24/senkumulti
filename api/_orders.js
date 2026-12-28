// SenkuMulti — otomatisasi lisensi dari webhook Lynk.
//
// Alur: pembayaran Lynk lunas -> signature v1 diverifikasi -> order
// idempoten per refId di Neon -> satu lisensi Pro (database hanya hash)
// -> kode yang sama disimpan sebagai ciphertext AES-256-GCM untuk retry
// -> email transaksi Resend ke pembeli.
//
// Kode utuh TIDAK pernah masuk log, respons HTTP, atau database plaintext.
// Ciphertext hanya bisa dibuka server dengan kunci enkripsi env; bila
// LICENSE_CODE_ENCRYPTION_KEY kosong, kunci diturunkan dari Merchant Key
// Lynk di env agar tidak ada secret tambahan yang harus disalin manual.
const crypto = require("crypto");

const PRODUCT_SLUG = "py7d0zyz8gn0";
const PRODUCT_NAME = "SenkuMulti Pro — Lisensi Selamanya (1 Perangkat)";
const SUPPORT_EMAIL = "senku@senkustudio.my.id";
const EXPECTED_EMAIL_FROM = "SenkuMulti <senku@senkustudio.my.id>";
const PAID = new Set([
  "paid", "success", "successful", "settlement", "completed",
  "complete", "lunas", "succeeded",
]);

function* objects(value, depth = 0) {
  if (!value || typeof value !== "object" || depth > 4) return;
  yield value;
  for (const child of Object.values(value)) yield* objects(child, depth + 1);
}

function pick(body, keys) {
  for (const obj of objects(body)) {
    for (const key of keys) {
      const value = obj[key];
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        return value;
      }
    }
  }
  return null;
}

function pickAll(body, keys) {
  const out = [];
  for (const obj of objects(body)) {
    for (const key of keys) {
      const value = obj[key];
      if (value !== undefined && value !== null && String(value).trim() !== "") {
        out.push(String(value));
      }
    }
  }
  return out;
}

const validEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());

function isSenkuMultiProduct(body, env = process.env) {
  const ids = pickAll(body, [
    "product_id", "productId", "item_id", "sku", "uuid",
    "product_slug", "slug", "product_url", "url",
  ]);
  const configuredSlug = String(env.LYNK_SENKUMULTI_PRODUCT_SLUG || PRODUCT_SLUG).trim();
  const configuredId = String(env.LYNK_SENKUMULTI_PRODUCT_ID || "").trim();
  if (configuredId && ids.includes(configuredId)) return true;
  if (configuredSlug && ids.some((id) => id.includes(configuredSlug))) return true;
  const names = pickAll(body, [
    "product_name", "productName", "item_name", "title", "name", "produk",
  ]).map((name) => name.toLowerCase());
  return names.some((name) => /senkumulti\s+pro/.test(name));
}

function isTestPayload(body) {
  const event = String(pick(body, ["event", "event_type", "type"]) || "").toLowerCase();
  if (/(^|[._\-\s])(test|ping|uji|dummy|sample)([._\-\s]|$)/.test(event)) return true;
  for (const obj of objects(body)) {
    for (const key of ["test", "is_test", "isTest", "testing", "sandbox"]) {
      if (obj[key] === true || String(obj[key]).toLowerCase() === "true") return true;
    }
  }
  const ref = String(
    pick(body, ["refId", "ref_id", "message_id", "messageId"]) || "",
  ).toLowerCase();
  if (/(test|dummy|sample|example|ping)/.test(ref)) return true;
  const status = String(
    pick(body, ["status", "payment_status", "transaction_status", "state"]) || "",
  ).toLowerCase();
  if (/^(test|dummy|sample|ping)$/.test(status)) return true;
  const email = String(
    pick(body, ["buyer_email", "customer_email", "payer_email", "email"]) || "",
  ).toLowerCase();
  if (/^(test|dummy|sample|example)@/.test(email)) return true;
  if (/@(example\.[a-z]+|test\.[a-z]+|dummy\.[a-z]+|[^@]+\.test)$/.test(email)) return true;
  const paymentFields = pick(body, [
    "refId", "ref_id", "grandTotal", "grand_total",
    "buyer_email", "customer_email", "email", "items", "event", "event_type",
  ]);
  return paymentFields === null;
}

function parsePayload(body) {
  const amount = pick(body, ["grandTotal", "grand_total", "amount"]);
  const refId = pick(body, ["refId", "ref_id"]);
  const messageId = pick(body, ["message_id", "messageId"]);
  const email = String(
    pick(body, ["buyer_email", "customer_email", "payer_email", "email"]) || "",
  ).trim().toLowerCase();
  const event = String(pick(body, ["event", "event_type", "type"]) || "").toLowerCase();
  const status = String(
    pick(body, ["status", "payment_status", "transaction_status", "state"]) || "",
  ).toLowerCase();
  const names = pickAll(body, [
    "product_name", "productName", "item_name", "title", "name", "produk",
  ]);
  const product = names.find((name) => /senkumulti\s+pro/i.test(name)) || PRODUCT_NAME;
  return {
    amount: amount === null ? null : String(amount),
    refId: refId === null ? "" : String(refId).trim().slice(0, 200),
    messageId: messageId === null ? "" : String(messageId).trim().slice(0, 200),
    email,
    event,
    status,
    paid: event === "payment.received" || PAID.has(status),
    product: String(product).slice(0, 200),
  };
}

function hashEquals(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && left.length > 0 &&
    crypto.timingSafeEqual(left, right);
}

function validLynkSignature(req, body, merchantKey) {
  const given = String(
    (req.headers && (req.headers["x-lynk-signature"] || req.headers["X-Lynk-Signature"])) || "",
  ).trim().toLowerCase();
  const parsed = parsePayload(body);
  if (!merchantKey || !given || parsed.amount === null || !parsed.refId || !parsed.messageId) {
    return false;
  }
  const expected = crypto.createHash("sha256")
    .update(parsed.amount + parsed.refId + parsed.messageId + merchantKey, "utf8")
    .digest("hex");
  return hashEquals(given, expected);
}

function parseEncryptionKey(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  let key = null;
  if (/^[0-9a-fA-F]{64}$/.test(value)) {
    key = Buffer.from(value, "hex");
  } else {
    try {
      key = Buffer.from(value, "base64url");
    } catch {
      key = null;
    }
  }
  return key && key.length === 32 ? key : null;
}

function encryptionKey(env = process.env) {
  const explicit = parseEncryptionKey(env.LICENSE_CODE_ENCRYPTION_KEY);
  if (explicit) return explicit;
  const merchantKey = String(env.LYNK_WEBHOOK_SECRET || "").trim();
  if (!merchantKey) return null;
  return crypto.createHash("sha256")
    .update("senkumulti-license-encryption:v1:" + merchantKey, "utf8")
    .digest();
}

function configStatus(env = process.env) {
  const missing = [];
  if (!String(env.LYNK_WEBHOOK_SECRET || "").trim()) missing.push("LYNK_WEBHOOK_SECRET");
  if (!encryptionKey(env)) {
    missing.push("LICENSE_CODE_ENCRYPTION_KEY");
  }
  if (!String(env.RESEND_API_KEY || "").trim()) missing.push("RESEND_API_KEY");
  if (String(env.EMAIL_FROM || "").trim() !== EXPECTED_EMAIL_FROM) missing.push("EMAIL_FROM");
  if (String(env.EMAIL_REPLY_TO || "").trim().toLowerCase() !== SUPPORT_EMAIL) {
    missing.push("EMAIL_REPLY_TO");
  }
  return { ok: missing.length === 0, missing };
}

function encryptCode(code, refId, env = process.env) {
  const key = encryptionKey(env);
  if (!key) throw new Error("config_missing:LICENSE_CODE_ENCRYPTION_KEY");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from("senkumulti-license-order:" + String(refId), "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(String(code), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

function decryptCode(payload, refId, env = process.env) {
  const key = encryptionKey(env);
  if (!key) throw new Error("config_missing:LICENSE_CODE_ENCRYPTION_KEY");
  const parts = String(payload || "").split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("decrypt_failed");
  try {
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(parts[1], "base64url"),
    );
    decipher.setAAD(Buffer.from("senkumulti-license-order:" + String(refId), "utf8"));
    decipher.setAuthTag(Buffer.from(parts[2], "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(parts[3], "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new Error("decrypt_failed");
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildLicenseEmail({ code, refId }) {
  const subject = "Kode Lisensi SenkuMulti Pro Kamu";
  const text = [
    "Halo, terima kasih sudah membeli SenkuMulti Pro.",
    "",
    "Kode lisensimu:",
    code,
    "",
    "Cara aktivasi:",
    "1. Buka SenkuMulti.",
    "2. Masuk ke Pengaturan > Lisensi.",
    "3. Masukkan kode di atas, lalu ketuk Aktifkan.",
    "4. Status berubah menjadi Pro dan fitur Pro terbuka.",
    "",
    "Ketentuan penting:",
    "- Satu lisensi hanya untuk satu perangkat Android.",
    "- Install ulang di HP yang sama dapat memakai kode yang sama.",
    "- Bila pindah HP, hubungi admin untuk reset ikatan perangkat.",
    "- Simpan email ini dan bukti pembayaranmu. Klaim lupa kode wajib menyertakan bukti pembayaran; tanpa bukti pembayaran, klaim hangus.",
    "- Pro tidak menambah Token/limit Muse. VPN bukan fitur bawaan SenkuMulti.",
    "",
    "Butuh bantuan? Balas email ini atau hubungi " + SUPPORT_EMAIL + ".",
    "Nomor order: " + refId,
    "",
    "Selamat memakai SenkuMulti!",
  ].join("\n");
  const safeCode = escapeHtml(code);
  const safeRef = escapeHtml(refId);
  const html = [
    "<p>Halo, terima kasih sudah membeli <strong>SenkuMulti Pro</strong>.</p>",
    "<p>Kode lisensimu:</p>",
    '<p style="font-size:20px;font-weight:700;letter-spacing:1px">' + safeCode + "</p>",
    "<p><strong>Cara aktivasi:</strong></p>",
    "<ol><li>Buka SenkuMulti.</li><li>Masuk ke Pengaturan &gt; Lisensi.</li>",
    "<li>Masukkan kode di atas, lalu ketuk Aktifkan.</li>",
    "<li>Status berubah menjadi Pro dan fitur Pro terbuka.</li></ol>",
    "<p><strong>Ketentuan penting:</strong></p>",
    "<ul><li>Satu lisensi hanya untuk satu perangkat Android.</li>",
    "<li>Install ulang di HP yang sama dapat memakai kode yang sama.</li>",
    "<li>Bila pindah HP, hubungi admin untuk reset ikatan perangkat.</li>",
    "<li>Simpan email ini dan bukti pembayaranmu. Klaim lupa kode wajib menyertakan bukti pembayaran; tanpa bukti pembayaran, klaim hangus.</li>",
    "<li>Pro tidak menambah Token/limit Muse. VPN bukan fitur bawaan SenkuMulti.</li></ul>",
    "<p>Butuh bantuan? Balas email ini atau hubungi " + SUPPORT_EMAIL + ".<br>",
    "Nomor order: " + safeRef + "</p>",
    "<p>Selamat memakai SenkuMulti!</p>",
  ].join("");
  return { subject, text, html };
}

function sanitizeError(error) {
  const message = String((error && error.message) || error || "unknown_error");
  if (/^config_missing:[A-Z0-9_]+$/.test(message)) return message;
  if (/^resend_http_\d{3}$/.test(message)) return message;
  if (message === "resend_network" || message === "resend_timeout") return message;
  if (message === "decrypt_failed") return message;
  if (message === "code_unavailable") return message;
  return "processing_failed";
}

function publicOrder(order) {
  if (!order) return null;
  return {
    refId: order.ref_id,
    buyerEmail: order.buyer_email,
    amount: order.amount,
    product: order.product,
    status: order.status,
    codeHint: order.code_hint || null,
    attempts: Number(order.attempts || 0),
    lastError: order.last_error || null,
    createdAt: order.created_at || null,
    updatedAt: order.updated_at || null,
    sentAt: order.sent_at || null,
  };
}

function createOrderService(deps = {}) {
  const lib = deps.lib || require("./_lib");
  const sql = deps.sql || lib.sql;
  const ensureSchema = deps.ensureSchema || lib.ensureSchema;
  const generateCode = deps.generateCode || lib.generateCode;
  const codeHash = deps.codeHash || lib.codeHash;
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  const env = deps.env || process.env;

  async function selectOrder(refId) {
    const rows = await sql(
      `SELECT * FROM license_orders WHERE ref_id=$1 LIMIT 1`,
      [refId],
    );
    return rows[0] || null;
  }

  async function insertOrder(parsed) {
    const rows = await sql(
      `INSERT INTO license_orders
         (ref_id, message_id, buyer_email, amount, product, status)
       VALUES ($1,$2,$3,$4,$5,'pending')
       ON CONFLICT (ref_id) DO NOTHING
       RETURNING *`,
      [parsed.refId, parsed.messageId, parsed.email, parsed.amount, parsed.product],
    );
    if (rows[0]) return { order: rows[0], duplicate: false };
    return { order: await selectOrder(parsed.refId), duplicate: true };
  }

  async function markConfigMissing(refId, missing) {
    const lastError = "config_missing:" + missing.join(",");
    const rows = await sql(
      `UPDATE license_orders
          SET status='config_missing', last_error=$2, updated_at=now()
        WHERE ref_id=$1 AND status <> 'sent'
          AND (status <> 'processing'
               OR processing_started_at IS NULL
               OR processing_started_at < now() - interval '2 minutes')
        RETURNING *`,
      [refId, lastError.slice(0, 300)],
    );
    return rows[0] || selectOrder(refId);
  }

  async function claimOrder(refId, forceResend) {
    const idempotencyKey = "senkumulti-license-" + crypto.randomUUID();
    const rows = await sql(
      `UPDATE license_orders
          SET status='processing',
              attempts=attempts+1,
              processing_started_at=now(),
              updated_at=now(),
              email_idempotency_key=CASE
                WHEN $2::boolean AND status='sent' THEN $3
                ELSE COALESCE(email_idempotency_key, $3)
              END
        WHERE ref_id=$1
          AND (status <> 'processing'
               OR processing_started_at IS NULL
               OR processing_started_at < now() - interval '2 minutes')
          AND ($2::boolean OR status <> 'sent')
        RETURNING *`,
      [refId, !!forceResend, idempotencyKey],
    );
    return rows[0] || null;
  }

  async function createLicenseForOrder(order) {
    const fresh = await selectOrder(order.ref_id);
    if (fresh && fresh.license_id) return fresh;
    if (fresh) order = fresh;
    const code = generateCode();
    const ciphertext = encryptCode(code, order.ref_id, env);
    const hint = code.slice(-4);
    const rows = await sql(
      `WITH new_license AS (
         INSERT INTO licenses (code_hash, plan, owner_email, code_hint, note)
         VALUES ($1,'pro',$2,$3,$4)
         RETURNING id
       ), updated AS (
         UPDATE license_orders
            SET license_id=(SELECT id FROM new_license),
                code_ciphertext=$5,
                code_hint=$3,
                status='processing',
                updated_at=now()
          WHERE ref_id=$6 AND license_id IS NULL
          RETURNING *
       )
       SELECT * FROM updated`,
      [
        codeHash(code),
        order.buyer_email,
        hint,
        "Lynk " + order.ref_id,
        ciphertext,
        order.ref_id,
      ],
    );
    if (!rows[0]) return selectOrder(order.ref_id);
    return rows[0];
  }

  async function markEmailFailed(refId, error) {
    const lastError = sanitizeError(error);
    const rows = await sql(
      `UPDATE license_orders
          SET status='email_failed', last_error=$2, updated_at=now()
        WHERE ref_id=$1
        RETURNING *`,
      [refId, lastError],
    );
    return rows[0] || selectOrder(refId);
  }

  async function markSent(refId, providerId) {
    const rows = await sql(
      `UPDATE license_orders
          SET status='sent', email_provider_id=$2, last_error=NULL,
              sent_at=now(), updated_at=now()
        WHERE ref_id=$1
        RETURNING *`,
      [refId, providerId || null],
    );
    return rows[0] || selectOrder(refId);
  }

  async function sendLicenseEmail(order, code) {
    const config = configStatus(env);
    if (!config.ok) {
      throw new Error("config_missing:" + config.missing[0]);
    }
    const message = buildLicenseEmail({ code, refId: order.ref_id });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    let response;
    try {
      response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + String(env.RESEND_API_KEY).trim(),
          "Content-Type": "application/json",
          "Idempotency-Key": order.email_idempotency_key ||
            ("senkumulti-license-" + order.ref_id),
        },
        body: JSON.stringify({
          from: EXPECTED_EMAIL_FROM,
          to: [order.buyer_email],
          reply_to: SUPPORT_EMAIL,
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (error && error.name === "AbortError") throw new Error("resend_timeout");
      throw new Error("resend_network");
    } finally {
      clearTimeout(timer);
    }
    if (!response || !response.ok) {
      const status = response && Number(response.status) ? Number(response.status) : 0;
      throw new Error("resend_http_" + (status || 500));
    }
    const data = await response.json().catch(() => ({}));
    return data && data.id ? String(data.id).slice(0, 200) : null;
  }

  async function processOrder(refId, options = {}) {
    await ensureSchema();
    let order = await selectOrder(refId);
    if (!order) return { ok: false, statusCode: 404, error: "order_not_found" };
    if (order.status === "sent" && !options.forceResend) {
      return {
        ok: true, statusCode: 200, duplicate: true,
        order: publicOrder(order),
      };
    }

    const config = configStatus(env);
    const merchantMissing = config.missing.includes("LYNK_WEBHOOK_SECRET");
    // Admin retry tidak membutuhkan Merchant Key karena order sudah
    // terverifikasi saat webhook masuk. Webhook memeriksa signature
    // sebelum memanggil processOrder.
    const blockingMissing = options.fromAdmin
      ? config.missing.filter((name) => name !== "LYNK_WEBHOOK_SECRET")
      : config.missing;
    if (blockingMissing.length) {
      // Bila enkripsi siap tetapi email belum siap, lisensi tetap dibuat
      // dan ciphertext disimpan agar retry nanti memakai kode yang sama.
      const encryptionReady = !blockingMissing.includes("LICENSE_CODE_ENCRYPTION_KEY");
      if (encryptionReady && !order.license_id) {
        const claimed = await claimOrder(refId, !!options.forceResend);
        if (claimed) {
          order = claimed;
          try {
            order = await createLicenseForOrder(order);
          } catch (error) {
            order = await markEmailFailed(refId, error);
            return {
              ok: false, statusCode: 502, error: sanitizeError(error),
              order: publicOrder(order),
            };
          }
        } else {
          order = await selectOrder(refId);
          if (order && order.status === "processing") {
            return {
              ok: false, statusCode: 503, error: "processing",
              order: publicOrder(order),
            };
          }
        }
      }
      order = await markConfigMissing(refId, blockingMissing);
      return {
        ok: false, statusCode: 503, error: "config_missing",
        missing: blockingMissing, order: publicOrder(order),
      };
    }
    void merchantMissing;

    const claimed = await claimOrder(refId, !!options.forceResend);
    if (!claimed) {
      order = await selectOrder(refId);
      if (order && order.status === "sent" && !options.forceResend) {
        return {
          ok: true, statusCode: 200, duplicate: true,
          order: publicOrder(order),
        };
      }
      return {
        ok: false, statusCode: 503, error: "processing",
        order: publicOrder(order),
      };
    }
    order = claimed;

    try {
      if (!order.license_id) order = await createLicenseForOrder(order);
      if (!order.code_ciphertext) throw new Error("code_unavailable");
      const code = decryptCode(order.code_ciphertext, order.ref_id, env);
      const providerId = await sendLicenseEmail(order, code);
      order = await markSent(refId, providerId);
      return {
        ok: true, statusCode: 200, duplicate: false,
        order: publicOrder(order),
      };
    } catch (error) {
      const safe = sanitizeError(error);
      order = safe.startsWith("config_missing:")
        ? await markConfigMissing(refId, [safe.slice("config_missing:".length)])
        : await markEmailFailed(refId, error);
      return {
        ok: false,
        statusCode: safe.startsWith("config_missing:") ? 503 : 502,
        error: safe.startsWith("config_missing:") ? "config_missing" : safe,
        order: publicOrder(order),
      };
    }
  }

  async function handleWebhook(req, res) {
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "GET") return res.status(200).json({ ok: true, test: true });
    if (req.method !== "POST") {
      return res.status(405).json({ ok: false, error: "POST saja" });
    }
    let body = req.body || {};
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
    if (isTestPayload(body)) return res.status(200).json({ ok: true, test: true });
    if (!isSenkuMultiProduct(body, env)) {
      return res.status(200).json({ ok: true, ignored: true });
    }

    const merchantKey = String(env.LYNK_WEBHOOK_SECRET || "").trim();
    if (!merchantKey) {
      // Tanpa Merchant Key signature tidak bisa diverifikasi. Order
      // tidak dicatat agar penyerang tidak bisa mengunci refId pembeli
      // asli; Lynk dapat retry setelah env dipasang.
      return res.status(503).json({
        ok: false, error: "config_missing", missing: ["LYNK_WEBHOOK_SECRET"],
      });
    }
    if (!validLynkSignature(req, body, merchantKey)) {
      return res.status(401).json({ ok: false, error: "Invalid signature" });
    }

    const parsed = parsePayload(body);
    if ((parsed.event && parsed.event !== "payment.received") || !parsed.paid) {
      return res.status(400).json({ ok: false, error: "Pembayaran belum lunas" });
    }
    if (!validEmail(parsed.email)) {
      return res.status(400).json({ ok: false, error: "Email pembeli tidak valid" });
    }
    if (!parsed.refId || !parsed.messageId || parsed.amount === null) {
      return res.status(400).json({ ok: false, error: "Data order tidak lengkap" });
    }

    try {
      await ensureSchema();
      const inserted = await insertOrder(parsed);
      if (!inserted.order) throw new Error("order_insert_failed");
      const result = await processOrder(parsed.refId);
      return res.status(result.statusCode).json({
        ok: result.ok,
        duplicate: !!result.duplicate,
        status: result.order ? result.order.status : undefined,
        refId: parsed.refId,
        codeHint: result.order ? result.order.codeHint : undefined,
        ...(result.error ? { error: result.error } : {}),
        ...(result.missing ? { missing: result.missing } : {}),
      });
    } catch {
      return res.status(500).json({ ok: false, error: "processing_failed" });
    }
  }

  async function listOrders({ limit = 100, status = "" } = {}) {
    await ensureSchema();
    const safeLimit = Math.max(1, Math.min(200, parseInt(limit, 10) || 100));
    const safeStatus = String(status || "").trim().slice(0, 40);
    const rows = safeStatus
      ? await sql(
        `SELECT * FROM license_orders WHERE status=$1
          ORDER BY created_at DESC LIMIT $2::int`,
        [safeStatus, safeLimit],
      )
      : await sql(
        `SELECT * FROM license_orders ORDER BY created_at DESC LIMIT $1::int`,
        [safeLimit],
      );
    return rows.map(publicOrder);
  }

  return {
    handleWebhook,
    processOrder,
    listOrders,
    selectOrder,
    publicOrder,
  };
}

module.exports = {
  PRODUCT_SLUG,
  PRODUCT_NAME,
  SUPPORT_EMAIL,
  EXPECTED_EMAIL_FROM,
  pick,
  pickAll,
  validEmail,
  isSenkuMultiProduct,
  isTestPayload,
  parsePayload,
  validLynkSignature,
  parseEncryptionKey,
  configStatus,
  encryptCode,
  decryptCode,
  buildLicenseEmail,
  sanitizeError,
  publicOrder,
  createOrderService,
};
