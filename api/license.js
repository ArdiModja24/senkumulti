// POST /api/license {code, deviceId} — aktivasi/verifikasi Pro nyata.
// Aturan: 1 lisensi = 1 perangkat. Install ulang di perangkat yang sama
// boleh aktif lagi (deviceId APK dari Android ID, stabil). Pindah perangkat
// harus reset oleh admin. Tidak bisa dipakai 2 HP bersamaan.
const { OWNER_CODE_HASH, codeHash, normalizeCode, sql, ensureSchema, readBody, cors, issueSessionToken, attemptKey, ipAttemptKey, cleanupAttempts, licenseLocked, recordLicenseFail, clearLicenseFails, hashEquals } = require("./_lib");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (cors(req, res)) return;
  if (req.method !== "POST") return res.status(405).json({ pro: false, error: "POST saja" });
  const body = readBody(req);
  const code = normalizeCode(body.code);
  const deviceId = String(body.deviceId || "").trim().slice(0, 128);
  const legacyDeviceId = String(body.legacyDeviceId || "").trim().slice(0, 128);
  if (!code) return res.status(400).json({ pro: false, error: "Kode lisensi kosong." });
  if (!deviceId) return res.status(400).json({ pro: false, error: "Perangkat tidak dikenali. Perbarui aplikasi lalu coba lagi." });
  try {
    await ensureSchema();
    const aKey = attemptKey(req, deviceId);
    const ipKey = ipAttemptKey(req, "license");
    cleanupAttempts().catch(() => {});
    if ((await licenseLocked(aKey)) || (await licenseLocked(ipKey)))
      return res.status(429).json({ pro: false, error: "Terlalu banyak percobaan kode salah. Tunggu 15 menit lalu coba lagi." });
    const hash = codeHash(code);
    // Kode pemilik: baris dibuat sekali saat aktivasi pertama,
    // sesudah itu aturan ikat-perangkat yang sama berlaku.
    if (hashEquals(hash, OWNER_CODE_HASH)) {
      await sql(
        `INSERT INTO licenses (code_hash, plan, owner_email, code_hint, note)
         VALUES ($1,'pro','owner',$2,'Lisensi pemilik')
         ON CONFLICT (code_hash) DO NOTHING`,
        [hash, code.slice(-4)]);
    }
    const rows = await sql(
      `SELECT id, code_hash, plan, active, device_id, expires_at FROM licenses WHERE code_hash=$1`, [hash]);
    const fail = async (status, error) => {
      if (status === 401) {
        await recordLicenseFail(aKey).catch(() => {});
        await recordLicenseFail(ipKey).catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 300)); // rem tebak kode
      return res.status(status).json({ pro: false, error });
    };
    if (!rows.length) return fail(401, "Kode lisensi tidak dikenal.");
    const lic = rows[0];
    if (lic.plan !== "pro") return fail(403, "Lisensi ini bukan paket Pro. Hubungi admin SenkuMulti.");
    if (!lic.active) return fail(403, "Lisensi ini sudah dinonaktifkan. Hubungi admin SenkuMulti.");
    if (lic.expires_at && new Date(lic.expires_at) < new Date())
      return fail(403, "Lisensi ini sudah kedaluwarsa. Hubungi admin SenkuMulti untuk perpanjang.");
    if (lic.device_id && lic.device_id !== deviceId) {
      // Migrasi update: versi lama bisa mengikat ID acak web- dari
      // localStorage; versi baru memakai ID APK stabil. Bila aplikasi
      // membuktikan memegang ID lama persis (tersimpan di instalasi
      // yang sama), ikatan dipindah atomik ke ID baru — bukan HP lain.
      const canMigrate = legacyDeviceId && legacyDeviceId === lic.device_id
        && legacyDeviceId.startsWith("web-") && deviceId.startsWith("apk-");
      if (canMigrate) {
        const moved = await sql(
          `UPDATE licenses SET device_id=$2
           WHERE code_hash=$1 AND device_id=$3 RETURNING device_id`,
          [hash, deviceId, legacyDeviceId]);
        if (moved.length) lic.device_id = deviceId;
      }
      if (lic.device_id !== deviceId)
        return fail(409, "Lisensi sudah dipakai di perangkat lain. Satu lisensi hanya untuk satu perangkat — minta reset ke admin kalau pindah HP.");
    }
    if (!lic.device_id) {
      // Ikat perangkat pertama secara atomik (anti balapan 2 HP).
      const bound = await sql(
        `UPDATE licenses SET device_id=$2, activated_at=now()
         WHERE code_hash=$1 AND device_id IS NULL RETURNING device_id`,
        [hash, deviceId]);
      if (!bound.length) {
        const again = await sql(`SELECT device_id FROM licenses WHERE code_hash=$1`, [hash]);
        if (!again.length || again[0].device_id !== deviceId)
          return fail(409, "Lisensi sudah dipakai di perangkat lain. Satu lisensi hanya untuk satu perangkat — minta reset ke admin kalau pindah HP.");
      }
    }
    lic.device_id = deviceId;
    await clearLicenseFails(aKey).catch(() => {});
    await clearLicenseFails(ipKey).catch(() => {});
    return res.status(200).json({
      pro: true, plan: "pro",
      sessionToken: issueSessionToken(lic),
      message: "Pro aktif di perangkat ini. Satu lisensi hanya untuk satu perangkat.",
    });
  } catch (e) {
    return res.status(500).json({ pro: false, error: "Server lisensi bermasalah, coba lagi sebentar." });
  }
};
