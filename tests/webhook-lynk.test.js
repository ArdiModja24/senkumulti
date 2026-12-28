const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const {
  createOrderService,
  buildLicenseEmail,
  EXPECTED_EMAIL_FROM,
} = require("../api/_orders");

const MERCHANT_KEY = "merchant-test-key";
const ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

function completeEnv(overrides = {}) {
  return {
    LYNK_WEBHOOK_SECRET: MERCHANT_KEY,
    LICENSE_CODE_ENCRYPTION_KEY: ENCRYPTION_KEY,
    RESEND_API_KEY: "resend-test-key",
    EMAIL_FROM: EXPECTED_EMAIL_FROM,
    EMAIL_REPLY_TO: "senku@senkustudio.my.id",
    ...overrides,
  };
}

class MockDb {
  constructor() {
    this.orders = new Map();
    this.licenses = [];
    this.nextLicenseId = 1;
    this.nextOrderId = 1;
  }

  async sql(query, params = []) {
    const q = query.replace(/\s+/g, " ").trim();
    if (q.startsWith("INSERT INTO license_orders")) {
      const [refId, messageId, buyerEmail, amount, product] = params;
      if (this.orders.has(refId)) return [];
      const order = {
        id: this.nextOrderId++,
        ref_id: refId,
        message_id: messageId,
        buyer_email: buyerEmail,
        amount,
        product,
        status: "pending",
        license_id: null,
        code_ciphertext: null,
        code_hint: null,
        email_idempotency_key: null,
        email_provider_id: null,
        attempts: 0,
        last_error: null,
        processing_started_at: null,
        sent_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      this.orders.set(refId, order);
      return [{ ...order }];
    }
    if (q.startsWith("SELECT * FROM license_orders WHERE ref_id=")) {
      const order = this.orders.get(params[0]);
      return order ? [{ ...order }] : [];
    }
    if (q.includes("SET status='config_missing'")) {
      const order = this.orders.get(params[0]);
      if (!order || order.status === "sent") return [];
      order.status = "config_missing";
      order.last_error = params[1];
      order.updated_at = new Date().toISOString();
      return [{ ...order }];
    }
    if (q.includes("SET status='processing'") && q.includes("attempts=attempts+1")) {
      const [refId, forceResend, idempotencyKey] = params;
      const order = this.orders.get(refId);
      if (!order) return [];
      const stale = !order.processing_started_at ||
        Date.now() - new Date(order.processing_started_at).getTime() > 2 * 60 * 1000;
      if (order.status === "processing" && !stale) return [];
      if (order.status === "sent" && !forceResend) return [];
      if (forceResend && order.status === "sent") {
        order.email_idempotency_key = idempotencyKey;
      } else if (!order.email_idempotency_key) {
        order.email_idempotency_key = idempotencyKey;
      }
      order.status = "processing";
      order.attempts += 1;
      order.processing_started_at = new Date().toISOString();
      order.updated_at = new Date().toISOString();
      return [{ ...order }];
    }
    if (q.startsWith("WITH new_license AS")) {
      const [hash, ownerEmail, hint, note, ciphertext, refId] = params;
      const order = this.orders.get(refId);
      if (!order || order.license_id) return [];
      const license = {
        id: this.nextLicenseId++,
        code_hash: hash,
        plan: "pro",
        owner_email: ownerEmail,
        code_hint: hint,
        note,
      };
      this.licenses.push(license);
      order.license_id = license.id;
      order.code_ciphertext = ciphertext;
      order.code_hint = hint;
      order.status = "processing";
      order.updated_at = new Date().toISOString();
      return [{ ...order }];
    }
    if (q.includes("SET status='email_failed'")) {
      const order = this.orders.get(params[0]);
      if (!order) return [];
      order.status = "email_failed";
      order.last_error = params[1];
      order.updated_at = new Date().toISOString();
      return [{ ...order }];
    }
    if (q.includes("SET status='sent'")) {
      const order = this.orders.get(params[0]);
      if (!order) return [];
      order.status = "sent";
      order.email_provider_id = params[1];
      order.last_error = null;
      order.sent_at = new Date().toISOString();
      order.updated_at = new Date().toISOString();
      return [{ ...order }];
    }
    if (q.startsWith("SELECT * FROM license_orders WHERE status=")) {
      return [...this.orders.values()]
        .filter((order) => order.status === params[0])
        .slice(0, params[1])
        .map((order) => ({ ...order }));
    }
    if (q.startsWith("SELECT * FROM license_orders ORDER BY")) {
      return [...this.orders.values()]
        .slice(0, params[0])
        .map((order) => ({ ...order }));
    }
    throw new Error("Query mock tidak dikenal: " + q);
  }
}

function makeService({ env = completeEnv(), fetchImpl } = {}) {
  const db = new MockDb();
  const emails = [];
  let codeSeq = 0;
  const service = createOrderService({
    sql: db.sql.bind(db),
    ensureSchema: async () => {},
    generateCode: () => "SM-TEST-CODE-000" + (++codeSeq),
    codeHash: (code) => crypto.createHash("sha256").update(code).digest("hex"),
    env,
    fetchImpl: fetchImpl || (async (url, options) => {
      emails.push({ url, options, body: JSON.parse(options.body) });
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: "email-" + emails.length }),
      };
    }),
  });
  return { db, emails, service, env };
}

function payload(overrides = {}) {
  return {
    event: "payment.received",
    grandTotal: 49000,
    refId: "11111111-2222-3333-4444-555555555555",
    message_id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    buyer_email: "pembeli@contoh.id",
    items: [{
      product_slug: "py7d0zyz8gn0",
      product_name: "SenkuMulti Pro — Lisensi Selamanya (1 Perangkat)",
    }],
    ...overrides,
  };
}

function signedReq(body, merchantKey = MERCHANT_KEY) {
  const signature = crypto.createHash("sha256")
    .update(String(body.grandTotal) + body.refId + body.message_id + merchantKey)
    .digest("hex");
  return {
    method: "POST",
    headers: { "x-lynk-signature": signature },
    body,
  };
}

function mockRes() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

async function callWebhook(service, req) {
  const res = mockRes();
  await service.handleWebhook(req, res);
  return res;
}

function codeFromEmail(email) {
  const match = email.body.text.match(/SM-[A-Z0-9-]+/);
  return match && match[0];
}

test("order baru valid: satu lisensi, email otomatis, respons tanpa kode", async () => {
  const { db, emails, service } = makeService();
  const res = await callWebhook(service, signedReq(payload()));

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, "sent");
  assert.equal(db.licenses.length, 1);
  assert.equal(emails.length, 1);
  assert.equal(emails[0].url, "https://api.resend.com/emails");
  assert.equal(emails[0].body.from, "SenkuMulti <senku@senkustudio.my.id>");
  assert.equal(emails[0].body.reply_to, "senku@senkustudio.my.id");
  assert.deepEqual(emails[0].body.to, ["pembeli@contoh.id"]);
  const code = codeFromEmail(emails[0]);
  assert.ok(code);
  assert.equal(JSON.stringify(res.body).includes(code), false);
  const order = [...db.orders.values()][0];
  assert.equal(order.code_ciphertext.includes(code), false);
  assert.equal(db.licenses[0].code_hash.includes(code), false);
  assert.equal(order.code_hint, code.slice(-4));
});

test("webhook duplikat tidak membuat lisensi/email kedua", async () => {
  const { db, emails, service } = makeService();
  const body = payload();
  const first = await callWebhook(service, signedReq(body));
  const second = await callWebhook(service, signedReq(body));

  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200);
  assert.equal(second.body.duplicate, true);
  assert.equal(db.licenses.length, 1);
  assert.equal(emails.length, 1);
});

test("signature salah produk SenkuMulti ditolak 401 tanpa DB/email", async () => {
  const { db, emails, service } = makeService();
  const res = await callWebhook(service, signedReq(payload(), "kunci-salah"));

  assert.equal(res.statusCode, 401);
  assert.equal(db.orders.size, 0);
  assert.equal(db.licenses.length, 0);
  assert.equal(emails.length, 0);
});

test("payload test dan produk lain diabaikan 200 tanpa DB", async () => {
  const { db, emails, service } = makeService();
  const testRes = await callWebhook(service, {
    method: "POST",
    headers: {},
    body: { event: "payment.test", test: true },
  });
  const other = payload({
    items: [{ product_slug: "produk-lain", product_name: "Produk Lain" }],
  });
  const otherRes = await callWebhook(service, signedReq(other));

  assert.equal(testRes.statusCode, 200);
  assert.equal(testRes.body.test, true);
  assert.equal(otherRes.statusCode, 200);
  assert.equal(otherRes.body.ignored, true);
  assert.equal(db.orders.size, 0);
  assert.equal(emails.length, 0);
});

test("belum lunas dan email invalid ditolak setelah signature valid", async () => {
  const first = makeService();
  const unpaid = payload({ event: "payment.pending", status: "pending" });
  const unpaidRes = await callWebhook(first.service, signedReq(unpaid));
  assert.equal(unpaidRes.statusCode, 400);
  assert.equal(first.db.orders.size, 0);

  const second = makeService();
  const invalid = payload({ buyer_email: "bukan-email" });
  const invalidRes = await callWebhook(second.service, signedReq(invalid));
  assert.equal(invalidRes.statusCode, 400);
  assert.equal(second.db.orders.size, 0);
});

test("email gagal lalu retry admin mengirim kode yang sama", async () => {
  const emails = [];
  let attempt = 0;
  const { db, service } = makeService({
    fetchImpl: async (url, options) => {
      attempt += 1;
      emails.push({ url, options, body: JSON.parse(options.body) });
      if (attempt === 1) {
        return { ok: false, status: 403, json: async () => ({ message: "domain belum siap" }) };
      }
      return { ok: true, status: 200, json: async () => ({ id: "email-retry" }) };
    },
  });
  const body = payload();
  const first = await callWebhook(service, signedReq(body));
  assert.equal(first.statusCode, 502);
  assert.equal(first.body.status, "email_failed");
  assert.equal(db.licenses.length, 1);

  const retry = await service.processOrder(body.refId, { fromAdmin: true });
  assert.equal(retry.ok, true);
  assert.equal(retry.order.status, "sent");
  assert.equal(db.licenses.length, 1);
  assert.equal(emails.length, 2);
  assert.equal(codeFromEmail(emails[0]), codeFromEmail(emails[1]));
  assert.equal(
    emails[0].options.headers["Idempotency-Key"],
    emails[1].options.headers["Idempotency-Key"],
  );
  assert.equal(JSON.stringify(retry).includes(codeFromEmail(emails[1])), false);
});

test("config email hilang: order tercatat, lisensi dibuat, retry setelah config siap", async () => {
  const env = completeEnv({ RESEND_API_KEY: "" });
  const { db, emails, service } = makeService({ env });
  const body = payload();
  const first = await callWebhook(service, signedReq(body));

  assert.equal(first.statusCode, 503);
  assert.equal(first.body.error, "config_missing");
  assert.deepEqual(first.body.missing, ["RESEND_API_KEY"]);
  assert.equal([...db.orders.values()][0].status, "config_missing");
  assert.equal(db.licenses.length, 1);
  assert.equal(emails.length, 0);

  env.RESEND_API_KEY = "resend-test-key";
  const retry = await service.processOrder(body.refId, { fromAdmin: true });
  assert.equal(retry.ok, true);
  assert.equal(retry.order.status, "sent");
  assert.equal(db.licenses.length, 1);
  assert.equal(emails.length, 1);
});

test("kunci enkripsi eksplisit kosong: diturunkan dari Merchant Key env", async () => {
  const env = completeEnv({ LICENSE_CODE_ENCRYPTION_KEY: "" });
  const { db, emails, service } = makeService({ env });
  const body = payload();
  const first = await callWebhook(service, signedReq(body));

  assert.equal(first.statusCode, 200);
  assert.equal([...db.orders.values()][0].status, "sent");
  assert.equal(db.licenses.length, 1);
  assert.equal(emails.length, 1);

  const resend = await service.processOrder(body.refId, {
    fromAdmin: true,
    forceResend: true,
  });
  assert.equal(resend.ok, true);
  assert.equal(db.licenses.length, 1);
  assert.equal(emails.length, 2);
  assert.equal(codeFromEmail(emails[0]), codeFromEmail(emails[1]));
});

test("Merchant Key hilang: fail-closed 503 dan order tidak dicatat", async () => {
  const { db, emails, service } = makeService({
    env: completeEnv({ LYNK_WEBHOOK_SECRET: "" }),
  });
  const res = await callWebhook(service, signedReq(payload()));

  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body.missing, ["LYNK_WEBHOOK_SECRET"]);
  assert.equal(db.orders.size, 0);
  assert.equal(emails.length, 0);
});

test("dua webhook bersamaan hanya satu lisensi dan satu email", async () => {
  const emails = [];
  const { db, service } = makeService({
    fetchImpl: async (url, options) => {
      emails.push({ url, options, body: JSON.parse(options.body) });
      await new Promise((resolve) => setTimeout(resolve, 25));
      return { ok: true, status: 200, json: async () => ({ id: "email-concurrent" }) };
    },
  });
  const body = payload();
  const results = await Promise.all([
    callWebhook(service, signedReq(body)),
    callWebhook(service, signedReq(body)),
  ]);

  assert.equal(db.licenses.length, 1);
  assert.equal(emails.length, 1);
  assert.ok(results.some((res) => res.statusCode === 200 && res.body.status === "sent"));
  assert.ok(results.every((res) => [200, 503].includes(res.statusCode)));
});

test("processing basi setelah crash bisa di-retry", async () => {
  const { db, emails, service } = makeService();
  const body = payload();
  await callWebhook(service, signedReq(body));
  const order = db.orders.get(body.refId);
  order.status = "processing";
  order.processing_started_at = new Date(Date.now() - 3 * 60 * 1000).toISOString();
  order.sent_at = null;

  const retry = await service.processOrder(body.refId, { fromAdmin: true });
  assert.equal(retry.ok, true);
  assert.equal(db.licenses.length, 1);
  assert.equal(emails.length, 2);
  assert.equal(codeFromEmail(emails[0]), codeFromEmail(emails[1]));
});

test("list-orders dan resend admin tidak membocorkan kode", async () => {
  const { emails, service } = makeService();
  const body = payload();
  await callWebhook(service, signedReq(body));
  const code = codeFromEmail(emails[0]);

  const orders = await service.listOrders({ limit: 10 });
  assert.equal(orders.length, 1);
  assert.equal(orders[0].codeHint, code.slice(-4));
  assert.equal(JSON.stringify(orders).includes(code), false);

  const retrySent = await service.processOrder(body.refId, { fromAdmin: true });
  assert.equal(retrySent.duplicate, true);
  assert.equal(emails.length, 1);

  const resend = await service.processOrder(body.refId, {
    fromAdmin: true,
    forceResend: true,
  });
  assert.equal(resend.ok, true);
  assert.equal(emails.length, 2);
  assert.equal(codeFromEmail(emails[1]), code);
  assert.notEqual(
    emails[0].options.headers["Idempotency-Key"],
    emails[1].options.headers["Idempotency-Key"],
  );
  assert.equal(JSON.stringify(resend).includes(code), false);
});

test("template email jelas dan tidak menjanjikan fitur yang tidak ada", () => {
  const message = buildLicenseEmail({ code: "SM-AAAA-BBBB-CCCC-DDDD", refId: "ref-1" });
  assert.match(message.text, /Pengaturan > Lisensi/);
  assert.match(message.text, /satu perangkat/);
  assert.match(message.text, /bukti pembayaran/);
  assert.match(message.text, /senku@senkustudio\.my\.id/);
  assert.match(message.text, /tidak menambah Token/);
  assert.match(message.text, /VPN bukan fitur bawaan/);
  assert.doesNotMatch(message.text, /Auto Approve/);
});
