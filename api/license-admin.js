// POST /api/license-admin {adminKey, action, ...} — kelola lisensi (pemilik saja).
// action: create {count, note, days} | reset {code} | revoke {code} | list |
//         list-orders {limit, status} | retry-order {refId} |
//         resend-order {refId}
// Kode manual hanya ditampilkan sekali saat dibuat. Order otomatis tidak
// pernah mengembalikan kode utuh; admin hanya melihat hint dan status.
const { isAdmin, codeHash, sql, ensureSchema, generateCode, readBody, ipAttemptKey, cleanupAttempts, licenseLocked, recordLicenseFail, clearLicenseFails } = require("./_lib");
const { createOrderService } = require("./_orders");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST saja" });
  const body = readBody(req);
  try {
    await ensureSchema();
    // Rem tebak kunci admin per-IP, tabel yang sama dengan lisensi.
    const ipKey = ipAttemptKey(req, "admin");
    cleanupAttempts().catch(() => {});
    if (await licenseLocked(ipKey))
      return res.status(429).json({ ok: false, error: "Terlalu banyak percobaan. Tunggu 15 menit lalu coba lagi." });
    if (!isAdmin(body.adminKey)) {
      await recordLicenseFail(ipKey).catch(() => {});
      await new Promise((r) => setTimeout(r, 500));
      return res.status(401).json({ ok: false, error: "Kunci admin salah." });
    }
    await clearLicenseFails(ipKey).catch(() => {});
    const action = String(body.action || "");
    if (action === "create") {
      const count = Math.max(1, Math.min(50, parseInt(body.count, 10) || 1));
      const note = String(body.note || "").slice(0, 200);
      const daysRaw = parseInt(body.days, 10);
      const days = Number.isFinite(daysRaw) && daysRaw > 0
        ? Math.min(3650, daysRaw) : null;
      const codes = [];
      for (let i = 0; i < count; i++) {
        const code = generateCode();
        await sql(
          `INSERT INTO licenses (code_hash, plan, code_hint, note, expires_at)
           VALUES ($1,'pro',$2,$3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() + ($4::int || ' days')::interval END)`,
          [codeHash(code), code.slice(-4), note, days]);
        codes.push(code);
      }
      return res.status(200).json({ ok: true, codes, note, days });
    }
    if (action === "reset" || action === "revoke") {
      if (!body.code) return res.status(400).json({ ok: false, error: "Kode wajib diisi." });
      const rows = action === "reset"
        ? await sql(`UPDATE licenses SET device_id=NULL, activated_at=NULL WHERE code_hash=$1 RETURNING code_hint`, [codeHash(body.code)])
        : await sql(`UPDATE licenses SET active=false WHERE code_hash=$1 RETURNING code_hint`, [codeHash(body.code)]);
      if (!rows.length) return res.status(404).json({ ok: false, error: "Kode tidak ditemukan." });
      return res.status(200).json({ ok: true, action, hint: rows[0].code_hint,
        message: action === "reset" ? "Ikatan perangkat dilepas; lisensi bisa diaktifkan di HP baru." : "Lisensi dinonaktifkan." });
    }
    if (action === "list") {
      const rows = await sql(
        `SELECT code_hint, note, active, device_id IS NOT NULL AS bound,
                created_at, activated_at, expires_at
         FROM licenses ORDER BY created_at DESC LIMIT 200`);
      return res.status(200).json({ ok: true, licenses: rows });
    }
    if (action === "list-orders") {
      const orders = await createOrderService().listOrders({
        limit: body.limit,
        status: body.status,
      });
      return res.status(200).json({ ok: true, orders });
    }
    if (action === "retry-order" || action === "resend-order") {
      const refId = String(body.refId || body.ref_id || "").trim().slice(0, 200);
      if (!refId) return res.status(400).json({ ok: false, error: "refId wajib diisi." });
      const result = await createOrderService().processOrder(refId, {
        fromAdmin: true,
        forceResend: action === "resend-order",
      });
      return res.status(result.statusCode).json({
        ok: result.ok,
        duplicate: !!result.duplicate,
        order: result.order || null,
        ...(result.error ? { error: result.error } : {}),
        ...(result.missing ? { missing: result.missing } : {}),
      });
    }
    return res.status(400).json({ ok: false, error: "Action tidak dikenal: create/reset/revoke/list/list-orders/retry-order/resend-order." });
  } catch (e) {
    return res.status(500).json({ ok: false, error: "Server bermasalah, coba lagi sebentar." });
  }
};
