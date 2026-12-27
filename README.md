# SenkuMulti v1.3.3 — siap audit bos

Aplikasi multi-slot Muse buatan Kerajaan Sains. Dijual **Free / Pro** saja di tampilan. Default **Free**; Pro hanya
aktif lewat kode lisensi server. Tier internal bos tersembunyi
(env `BOS_LICENSE_CODES`), tampil sebagai Pro.
Kode, aset, dan branding orisinal — tidak menyalin aplikasi lain.

## Fitur
| Fitur | Free | Pro |
|---|---|---|
| Slot Muse (sesi terpisah per slot) | 10 | **20** |
| Broadcast | ✅ | ✅ |
| Muse Talk antar slot | 🔒 | ✅ |
| Auto Approve + pagar keras | 🔒 | ✅ |
| Bank API Key lokal terenkripsi AES-GCM | 🔒 | ✅ |
| Monitor Token mingguan + bonus | 🔒 | ✅ |
| Tema (Mint/Violet/Amber/Terang) | ✅ | ✅ |
| PWA install + offline shell | ✅ | ✅ |

**Pagar keras Auto Approve (tidak bisa dibuka Pro sekalipun):**
pembayaran/checkout, hapus data, password & OTP, transfer crystal,
login akun baru, ubah aturan keamanan — selalu manual.

**Bank API Key:** tersimpan hanya di perangkat (localStorage),
terenkripsi AES-GCM, kunci diturunkan PBKDF2 120rb iterasi dari
passphrase bos. Tidak ada tabel key di database, tidak dikirim ke server.

**Sesi slot:** versi web membuka tiap sesi di tab/profil terpisah
(situs Muse memblokir iframe — placeholder WebView ditampilkan jujur).
Paket APK nanti memakai profil WebView terpisah per slot.

## Cara audit (5 menit)
```bash
cd ~/workspace/senkumulti-app
python3 -m http.server 4173   # buka http://localhost:4173
```
Checklist bos:
1. Install baru **kosong + Free**: header **FREE · 10 slot + Broadcast**,
   slot "Slot 1–20" status **Belum login** (11–20 terkunci Pro),
   0 akun aktif, Talk kosong, Monitor Token semua 100%. Tanpa akun contoh.
2. Tidak ada pilihan paket bebas di Pengaturan — paket hanya tampil Free/Pro.
3. Pro aktif hanya dengan kode lisensi valid dari server (`LICENSE_CODES`).
4. Muse Talk: kosong saat install baru; kirim pesan sebagai Saya / nama slot.
5. Broadcast: tulis perintah → "Siapkan broadcast" → tercatat + jumlah slot aktif.
6. Auto Approve: nyalakan kategori aman; pagar keras tetap 🔒 SELALU MANUAL.
7. Bank API Key: buat passphrase ≥6 → simpan key contoh → Lihat (passphrase benar
   membuka, salah ditolak) → refresh halaman, key tetap ada tapi terkunci.
8. Monitor Token: geser slider, di bawah 25% muncul ⚠ istirahat + bar merah di slot.
9. Tema: ganti Mint/Violet/Amber/Terang. Tidak ada kode demo.

Uji otomatis yang sudah dijalankan Senku:
`node --check` semua JS ✅ · JSON valid ✅ · HTTP lokal 200 ✅ ·
`/api/health` 200 ✅ · `/api/license` kode salah 401 / benar 200 ✅.

## File
```
index.html  style.css  app.js        aplikasi (tanpa framework, tanpa build)
manifest.webmanifest  sw.js  icon.svg  PWA
api/health.js     GET  cek server + kesiapan DB/lisensi
api/license.js    POST validasi kode Pro dari env LICENSE_CODES
api/talk.js       GET/POST Muse Talk ke Neon (501 jujur bila DB belum dipasang)
schema.sql        skema Neon: users, licenses, slots, talk, broadcast
vercel.json  package.json
```

## Paket deploy (belum dijalankan — menunggu perintah bos)
Akun: **Neon/Vercel musemulti = ardioutlier** (Vercel scope `muse-8107`),
GitHub lama **ArdiModja24**. **tryoutsenku = dexter, jangan disentuh.**
1. GitHub: buat repo `senkumulti` di ArdiModja24, push folder ini.
2. Neon (ardioutlier): buat project `senkumulti`, jalankan `schema.sql`
   di SQL Editor, salin connection string.
3. Vercel (muse-8107): Import repo → framework "Other" → env:
   `DATABASE_URL` (Neon musemulti), `LICENSE_CODES` (kode Pro asli, pisah koma)
   → Deploy.
4. Cek `https://<domain>/api/health` → `databaseConfigured:true`.
5. APK: bungkus PWA (mis. PWABuilder/Bubblewrap) setelah domain live;
   WebView per slot = tahap APK, bukan web.

## Yang belum terhubung (jujur)
- **Belum deploy** ke Vercel/Neon/GitHub — paket siap, akses browser akun
  baru ada di sesi bos, Senku tidak push tanpa bukti akses + perintah.
- Muse Talk masih **lokal** sampai `DATABASE_URL` dipasang
  (`/api/talk` sudah siap, membalas 501 sebelum itu).
- Login Muse per slot belum otomatis: web membuka tab/profil terpisah;
  sesi WebView terpisah penuh baru di APK.
- Broadcast menyiapkan + mencatat perintah; penempelan ke tiap sesi
  masih manual per slot (otomatisasi composer = tahap APK).
- Pembayaran lisensi Pro belum ada (kode manual via env dulu).

## v1.1.0 redesign (2026-12-27)
Tampilan mengikuti referensi bos: dark navy biru neon, logo M, splash, daftar akun kartu Aktif, Tambah Akun grid, Detail Akun, Pengaturan, bottom nav Beranda/Statistik/Pengaturan/Lainnya, tombol biru gradien, Premium/Pro kuning. Foto login Google/Email/HP diabaikan — login slot tetap sesi Muse per slot. Fitur lama utuh.

## v1.1.1 (2026-12-27)
Fitur Stok Konten dihapus atas perintah bos (panel, menu, logika, skema, dokumentasi). Fitur lain utuh.

## v1.2.0
Tampilan referensi baru bos: splash M cincin planet + kota malam/bulan, Halo + Total Akun, Akun Aktif grid 2 kolom titik hijau, Tambah Akun Pilih Platform, Manajemen Akun Pro kuning, Detail avatar cincin neon, Pengaturan Pro emas, bottom nav Beranda/Statistik/Keamanan/Pengaturan, gradien biru-ungu. Tanpa Stok Konten.

## v1.3.2 (2026-12-27)
Tema Senku: lab sains mint/teal menggantikan aksen biru-ungu pada tema
default (label "Senku Lab Mint") — latar hijau lab gelap + grid lab halus,
tombol/avatar/cincin/ikon bottom nav futuristik mint, logo kerajaan tetap,
splash siluet Senku bulan/tower tetap. Pro emas tetap. Tema lain
(Violet/Amber/Terang) tidak berubah.

## APK Android (v1.3.3)
- File: `SenkuMulti.apk` (881 KB, signed lokal, minSdk 28 / Android 9+).
- Tiap slot Muse = proses sendiri (`:slot1`–`:slot20`) + `WebView.setDataDirectorySuffix`, jadi cookie/sesi login tiap slot terpisah.
- Build ulang: `android/build-apk.sh` (butuh JDK 17 di `~/jdk17` + SDK di `~/android-sdk`). Keystore: `android/senkumulti.keystore` — simpan baik-baik, update APK berikutnya harus pakai key yang sama.

## v1.3.3 (2026-12-27)
Install baru kosong total + default Free: tanpa akun contoh, semua slot
"Slot 1–20" status Belum login, Talk kosong, Monitor Token 100%.
Pilihan paket bebas dihapus; tampilan hanya Free/Pro, Pro hanya lisensi
server, tier bos tersembunyi tampil sebagai Pro. Update dari versi lama:
data contoh + paket pilihan-bebas lama dibersihkan sekali (slot yang
sudah diisi URL pengguna dan lisensi valid tidak disentuh).
