// POST /api/license-admin {adminKey, action, ...} — kelola lisensi (pemilik saja).
// action: create {count, note, days} | reset {code} | revoke {code} | list
// Kode pembeli hanya ditampilkan sekali saat dibuat; database simpan hash saja.
const { isAdmin, codeHash, sql, ensureSchema, generateCode, readBody } = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "POST saja" });
  const body = readBody(req);
  if (!isAdmin(body.adminKey)) {
    await new Promise((r) => setTimeout(r, 500));
    return res.status(401).json({ ok: false, error: "Kunci admin salah." });
  }
  try {
    await ensureSchema();
    const action = String(body.action || "");
    if (action === "create") {
      const count = Math.max(1, Math.min(50, parseInt(body.count, 10) || 1));
      const note = String(body.note || "").slice(0, 200);
      const days = parseInt(body.days, 10);
      const codes = [];
      for (let i = 0; i < count; i++) {
        const code = generateCode();
        await sql(
          `INSERT INTO licenses (code_hash, plan, code_hint, note, expires_at)
           VALUES ($1,'pro',$2,$3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() + ($4::int || ' days')::interval END)`,
          [codeHash(code), code.slice(-4), note, Number.isFinite(days) && days > 0 ? days : null]);
        codes.push(code);
      }
      return res.status(200).json({ ok: true, codes, note, days: Number.isFinite(days) && days > 0 ? days : null });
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
    return res.status(400).json({ ok: false, error: "Action tidak dikenal: create/reset/revoke/list." });
  } catch (e) {
    return res.status(500).json({ ok: false, error: "Server bermasalah, coba lagi sebentar." });
  }
};
