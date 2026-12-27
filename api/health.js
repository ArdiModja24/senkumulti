// GET /api/health — cek server + database lisensi (tanpa membocorkan rahasia)
const { sql, ensureSchema, cors } = require("./_lib");

module.exports = async (req, res) => {
  if (cors(req, res)) return;
  let database = false, licenses = null;
  try {
    await ensureSchema();
    const rows = await sql(`SELECT count(*)::int AS n FROM licenses WHERE active`);
    database = true; licenses = rows[0].n;
  } catch {}
  res.status(database ? 200 : 500).json({
    ok: database,
    app: "SenkuMulti",
    version: "1.5.8",
    monitorTokenAuto: true,
    talkRelay: true,
    databaseConfigured: Boolean(process.env.DATABASE_URL),
    database,
    activeLicenses: licenses,
    time: new Date().toISOString(),
  });
};
