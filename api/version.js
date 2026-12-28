// GET/POST /api/version — info versi terbaru SenkuMulti.
// Sumber tunggal: version.json di root repo (file yang sama yang
// dibaca updater). Endpoint ini ada karena di HP bos jalur GET
// file statis version.json berulang kali gagal, sedangkan jalur
// POST /api/* (lisensi) terbukti jalan; updater native mencoba
// POST ke sini dulu, lalu GET version.json sebagai cadangan.
// Isinya info versi publik, tanpa data pengguna.
const { cors } = require("./_lib");
const version = require("../version.json");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (cors(req, res)) return;
  res.status(200).json(version);
};
