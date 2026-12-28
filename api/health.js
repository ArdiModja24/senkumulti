// GET /api/health — cek server + database lisensi (tanpa membocorkan rahasia)
const { sql, ensureSchema, cors } = require("./_lib");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (cors(req, res)) return;
  let database = false;
  try {
    await ensureSchema();
    await sql(`SELECT 1`);
    database = true;
  } catch {}
  res.status(database ? 200 : 500).json({
    ok: database,
    app: "SenkuMulti",
    version: "1.6.10",
    monitorTokenAuto: true,
    talkRelay: true,
    database,
    time: new Date().toISOString(),
  });
};
