// POST /api/webhook-lynk — pembayaran SenkuMulti Pro dari Lynk.
// URL webhook global Lynk tetap masuk TryoutSenku; handler Tryout
// meneruskan event produk SenkuMulti yang signature-nya valid ke sini
// dengan body + header X-Lynk-Signature asli. Endpoint ini memverifikasi
// ulang signature, membuat satu lisensi per refId, lalu mengirim kode
// otomatis ke email pembeli lewat Resend.
const { createOrderService } = require("./_orders");

module.exports = async (req, res) => createOrderService().handleWebhook(req, res);
