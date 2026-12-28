# SenkuMulti v1.4.0 — siap audit bos

Aplikasi multi-slot Muse buatan Kerajaan Sains. Dijual **Free / Pro** saja di tampilan. Default **Free**; Pro hanya
aktif lewat kode lisensi server. Tier internal bos tersembunyi
(env `OWNER_LICENSE_CODES`), tampil sebagai Pro.
Kode, aset, dan branding orisinal — tidak menyalin aplikasi lain.

## Fitur
| Fitur | Free | Pro |
|---|---|---|
| Slot Muse (sesi terpisah per slot) | 10 | **20** |
| Broadcast | ✅ | ✅ |
| Muse Talk antar slot | 🔒 | ✅ |
| Bank API Key lokal terenkripsi AES-GCM (hanya simpan key) | 🔒 | ✅ |
| Monitor Token otomatis mingguan + bonus dari halaman Muse slot | 🔒 | ✅ |
| Tema (Mint/Violet/Amber/Terang) | ✅ | ✅ |
| PWA install + offline shell | ✅ | ✅ |

**Bank API Key:** tersimpan hanya di perangkat (localStorage),
terenkripsi AES-GCM, kunci diturunkan PBKDF2 120rb iterasi dari
passphrase kamu. Tidak ada tabel key di database, tidak dikirim ke server.
Fungsinya hanya menyimpan key agar aman dan mudah diambil lagi; SenkuMulti
tidak menjalankan/memakai key secara otomatis dan tidak menambah saldo,
kuota, atau limit layanan. Saat dibutuhkan, pengguna membuka bank, menekan
Lihat, lalu menyalin key ke layanan yang dipakai.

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
   0 akun aktif, Talk kosong, Monitor Token belum terbaca. Tanpa akun contoh.
2. Tidak ada pilihan paket bebas di Pengaturan — paket hanya tampil Free/Pro.
3. Pro aktif hanya dengan kode lisensi valid dari server (`LICENSE_CODES`).
4. Muse Talk: kosong saat install baru; kirim pesan sebagai Saya / nama slot.
5. Broadcast: tulis perintah → "Siapkan broadcast" → tercatat + jumlah slot aktif.
6. Bank API Key: buat passphrase ≥6 → simpan key contoh → Lihat (passphrase benar
   membuka, salah ditolak) → refresh halaman, key tetap ada tapi terkunci.
7. Monitor Token: buka slot Muse; bila belum terbaca, buka Settings → General → Usage, tunggu beberapa detik, lalu kembali. Angka mingguan/bonus terisi otomatis; di bawah 25% muncul ⚠ istirahat + bar merah.
8. Tema: ganti Mint/Violet/Amber/Terang. Tidak ada kode demo.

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

## APK Android (v1.3.5)
- File: `SenkuMulti.apk` (881 KB, signed lokal, minSdk 28 / Android 9+).
- Tiap slot Muse = proses sendiri (`:slot1`–`:slot20`) + `WebView.setDataDirectorySuffix`, jadi cookie/sesi login tiap slot terpisah.
- Build ulang: `android/build-apk.sh` (butuh JDK 17 di `~/jdk17` + SDK di `~/android-sdk`). Keystore: `android/senkumulti.keystore` — simpan baik-baik, update APK berikutnya harus pakai key yang sama.

## v1.3.4 (2026-12-27)
Install baru kosong total + default Free: tanpa akun contoh, semua slot
"Slot 1–20" status Belum login, Talk kosong, Monitor Token 100%.
Pilihan paket bebas dihapus; tampilan hanya Free/Pro, Pro hanya lisensi
server, tier bos tersembunyi tampil sebagai Pro. Update dari versi lama:
data contoh + paket pilihan-bebas lama dibersihkan sekali (slot yang
sudah diisi URL pengguna dan lisensi valid tidak disentuh).

## v1.3.5 (2026-12-27)
Status slot otomatis Aktif setelah login: Buka Akun menyimpan URL tujuan,
APK mengembalikan URL terakhir slot (login berhasil bila kembali ke
muse.ai, bukan auth.muse.ai) lalu dashboard menandai Aktif + menyimpan.
Web menandai Aktif saat dashboard kembali fokus setelah Buka Akun.
Slot lama ber-URL yang masih "Belum login" dimigrasi jadi Aktif.
Label "mana" di UI diganti "Token".

## v1.3.6–v1.3.7 (2026-12-27)
v1.3.6: avatar slot bisa diganti manual dari galeri (256px, tersimpan permanen).
v1.3.7: nama + avatar Muse terdeteksi otomatis dari sesi slot yang sudah
login (APK membaca profil di halaman muse.ai slot itu: cache profil +
area sidebar/header, bukan isi chat; avatar diubah jadi gambar 256px di
dalam sesi slot). Slot "Slot N" otomatis berganti nama Muse-nya dan
avatarnya tampil di dashboard. Nama/avatar yang sudah diatur manual tidak
ditimpah deteksi; hapus avatar manual = tidak dideteksi ulang. Web tidak
bisa membaca sesi slot (cross-origin) jadi deteksi otomatis khusus APK.
Belum terverifikasi di HP bos dengan akun Muse asli.

## v1.3.8 (2026-12-27)

Update Aplikasi di Pengaturan: cek `https://multi.senkustudio.my.id/version.json`,
unduh APK resmi dari server yang sama, verifikasi ukuran + SHA-256, lalu buka
installer Android (izin "Install aplikasi tidak dikenal" sekali + Play Protect
mungkin muncul — dijelaskan jujur di UI). Back dashboard: pertama modal
"Yakin mau keluar?", kedua keluar; di panel lain back kembali ke Beranda.

Deploy wajib menyertakan `version.json` + `SenkuMulti.apk` di root web
(multi.senkustudio.my.id/SenkuMulti.apk) — tanpa itu cek update gagal jujur.
Setiap rilis baru: build APK, perbarui sha256/size/versionCode di version.json,
deploy ketiganya bersama.

## v1.3.9 (2026-12-27)
- Klik kartu slot langsung masuk akun/sesi Muse slot itu; ketuk ⋮ untuk detail saja.
- Auto avatar diperbaiki setelah gagal di HP asli: deteksi polling sampai profil
  SPA termuat (busy-guard lama membatalkan pengulangan), skor posisi sidebar/header
  tanpa penalti <main>, URL avatar relatif/blob/SVG diterima, profil storage di
  bawah auth/user dipindai field nama/avatar saja (token tidak diambil), IndexedDB
  dipindai terbatas, deteksi terakhir saat kembali selalu dijalankan bila belum
  lengkap, dan detail slot menampilkan diagnostik deteksi terakhir.

## v1.4.0 (2026-12-27)
- Nama terdeteksi benar tetapi avatar salah logo generik di HP asli: deteksi
  kini menolak keras SVG/logo/ikon/brand/default/placeholder/monogram dari
  URL, alt, class, dan field storage (`icon_url` tidak lagi dianggap avatar),
  ikon natural <48px ditolak, dan gambar flat 1-2 warna khas logo ditolak
  lalu lanjut ke kandidat berikutnya.
- Avatar asli dicari dari bukti profil: pasangan nama+avatar storage/
  IndexedDB/API profil yang sudah dimuat halaman, alt/aria berisi nama Muse,
  elemen avatar dekat teks nama (sidebar/header/baris pesan), background-image
  avatar, dan URL media/avatar raster. Avatar berpasangan nama lain disaring.
- Migrasi sekali: avatar otomatis lama (bisa logo generik) dibersihkan supaya
  deteksi ulang; avatar manual dan nama otomatis yang benar dipertahankan.
- Diagnostik detail slot kini menyertakan jumlah generik ditolak + sumber avatar.


## v1.5.1 (2026-12-27)
- Monitor Token tidak lagi slider manual. APK membaca usage dari halaman Muse
  slot yang sedang login: teks Settings → General → Usage, progress bar,
  data usage yang sudah dimuat halaman, dan resource usage same-origin.
- Mingguan ditampilkan sebagai sisa + terpakai + reset bila tersedia. Bonus
  ditampilkan sebagai persen bila halaman memberi persen, atau label saldo
  bonus bila halaman hanya memberi label. Nilai manual lama tidak ditampilkan
  sebagai data otomatis; slot yang belum terbaca diberi petunjuk jujur.
- Detector tidak membaca cookie, password, token login, atau isi chat.

## v1.5.2 (2026-12-27)
- Keterangan Bank API Key diperjelas: hanya menyimpan key lokal terenkripsi;
  tidak menjalankan/memakai key otomatis dan tidak menambah saldo/kuota/limit.

## v1.5.3 (2026-12-27)
- Bank API Key user friendly: status bank belum dibuat/terkunci/terbuka
  selalu terlihat, password benar/salah diverifikasi sebelum area key
  ditampilkan, buat password memakai ulangan, ada tombol lihat password,
  kunci bank, serta lihat/salin/hapus key dengan pesan hasil yang jelas.
- Bank lama tanpa penanda verifikasi dicek dari key pertama; password benar
  membuat penanda otomatis, password salah tetap terkunci.

## v1.5.4 (2026-12-27)
- Auto Approve dihapus seluruhnya dari UI, daftar fitur Pro, menu Lainnya,
  dan data lokal lama. Menu bawah Keamanan kini membuka Bank API Key.

## v1.5.5 (2026-12-27)
- Broadcast kini **kirim otomatis** ke slot aktif (APK): tiap slot dibuka
  satu per satu, pesan diisi ke composer Muse slot itu dan tombol kirim
  ditekan otomatis; hasil tiap slot dilaporkan (terkirim / terisi belum
  terkirim / dilewati karena ada draft / belum login / gagal). Draft
  pengguna tidak ditimpa. Di web tetap Salin teks manual.
- Pengaturan menambah kartu **Rekomendasi VPN: Proton VPN** dengan tautan
  resmi Play Store + situs resmi, keterangan jujur bukan VPN bawaan dan
  tidak menambah Token/limit.

## v1.5.6 (2026-12-27)
- Muse Talk kini punya tutorial user friendly paling atas: buat peserta,
  salin panduan, paste ke chat utama Muse pemiliknya (bukan slot login),
  masukkan kunci hanya lewat link aman, tunggu status terhubung, lalu
  centang peserta dan kirim pertanyaan. Dijelaskan login slot saja belum
  cukup, satu peserta/kunci untuk satu Muse, arti status menunggu, dan
  Token yang terpakai.

## v1.5.7 (2026-12-27)
- Domain resmi SenkuMulti: `https://multi.senkustudio.my.id` (subdomain
  Senku Studio). Domain lama `senkumulti.vercel.app` tetap dipertahankan
  sebagai alias/cadangan agar APK lama, updater lama, dan hook Muse Talk
  lama tidak putus.
- APK v1.5.7 mencoba domain utama dulu untuk lisensi, Muse Talk, dan cek
  update; bila domain utama belum terjangkau/404, otomatis memakai domain
  lama. Panduan Muse Talk baru memakai host `multi.senkustudio.my.id`.
- DNS yang dibutuhkan hanya satu record subdomain: CNAME `multi` ke target
  yang ditampilkan Vercel untuk project senkumulti. Record Zoho di domain
  utama (MX, SPF, DKIM, verifikasi) tidak diubah.
- `version.json` transisi tetap memakai URL APK domain lama supaya updater
  APK v1.5.6 ke bawah (yang hanya mengizinkan domain lama) tetap bisa
  mengunduh v1.5.7. APK v1.5.7 sendiri mengizinkan kedua domain resmi.

## v1.5.8 (2026-12-28)
- Semua panduan Muse Talk yang tampil ke pengguna memakai domain resmi
  `https://multi.senkustudio.my.id` saja: teks panduan penghubungan,
  tutorial di aplikasi, dan catatan update tidak lagi menampilkan domain
  lama. Panduan menegaskan jangan memakai domain lain.
- Tutorial Muse Talk dan teks panduan penghubungan kini punya tombol
  ➖ Sembunyikan / ➕ Tampilkan; pilihan tutorial diingat, panduan tetap
  bisa disalin saat tersembunyi dan tampil lagi saat panduan dibuka.
- `version.json` catatan update bersih dari domain lama; URL APK internal
  sementara tetap alias lama (tidak ditampilkan) supaya updater APK
  v1.5.6 ke bawah, yang hanya mengizinkan host lama, tetap bisa naik ke
  v1.5.8. Rilis berikutnya setelah pengguna di v1.5.7+ dapat memindah URL
  APK internal ke domain resmi.

## v1.5.9 (2026-12-28) — anti-bobol
- APK: aset web terobfuscate (app.js stub decode, skrip slot SM1,
  CSS minify inline), Java diobfuscate R8, allowBackup/debuggable mati.
- Native menolak bridge (slot/lisensi/Talk/update) bila sertifikat
  APK bukan sertifikat resmi Senku Studio (APK bongkar + tanda
  tangan ulang ketahuan).
- Pro lokal tanpa kode lisensi hasil aktivasi server tidak diakui
  (edit localStorage tidak membuka Pro).
- Server: rem tebak kode lisensi 10 gagal/15 menit per IP+perangkat,
  pesan error server tidak membocorkan detail internal.
- Password keystore diganti acak, disimpan privat di luar repo;
  sertifikat tetap sama sehingga update tetap bisa dipasang.
- Jujur: obfuscation menaikkan biaya bongkar, bukan mustahil dibongkar.
  Pertahanan utama tetap lisensi + fitur Pro di server. Repo GitHub
  masih publik — pertimbangkan jadikan privat agar sumber tidak
  dibaca bebas.

## v1.6.0 (2026-12-28) — audit keamanan & kejujuran UI
- Domain resmi satu-satunya `multi.senkustudio.my.id`: fallback domain
  lama dihapus dari web + APK; URL APK update memakai domain resmi.
- API: health tanpa data lisensi, `no-store` di semua endpoint,
  rate-limit per-IP (lisensi + admin), nama peserta Talk disanitasi +
  anti-duplikat, lease Talk wajib cocok, job gagal ditandai failed,
  header keamanan (nosniff/referrer/frame deny), file non-web tidak
  ikut ter-deploy (`.vercelignore`).
- Aplikasi: URL slot hanya https muse.ai/auth.muse.ai, Bank khusus
  Pro + kunci otomatis 1 menit saat ditinggal, status Talk "terhubung"
  hanya bila cek <10 menit, hitungan Broadcast jujur (termasuk tidak
  dicoba / belum diketahui), label data Monitor lama >6 jam, wording
  jujur (avatar manual, Akun Aktif, Hapus dari Slot).
- Android: kamera/mikrofon hanya origin muse.ai, akses file/content
  WebView mati, dashboard terkunci di aset lokal, update wajib
  SHA-256+ukuran dan verifikasi paket/versi/penandatangan sebelum
  installer, hapus slot/reset membersihkan sesi slot itu, tanpa
  izin ACCESS_NETWORK_STATE, data tidak ikut backup/transfer.

## v1.6.1 (2026-12-28) — darurat Pro hilang setelah update
- Penyebab: jalur anti-Pro-palsu/cek tanda tangan v1.5.9 bisa menurunkan plan lokal, lalu verifikasi server yang sukses tidak menaikkan plan lagi.
- Perbaikan: verifikasi server sukses wajib memulihkan Pro; kegagalan sementara/cek lokal tidak menghapus lisensi; kode lisensi disimpan juga di penyimpanan privat native APK agar tidak hilang bila localStorage WebView berubah saat update; cek sertifikat menerima sertifikat resmi di penandatangan isi maupun riwayat.
- Ikatan perangkat lisensi pemilik dilepas admin agar aktivasi ulang di HP pemilik pasti diterima.

## v1.6.2 (2026-12-28) — tombol Cek Update tidak bisa diklik
- Penyebab: tombol dinonaktifkan saat mengecek dan hanya hidup lagi bila
  callback native membalas; jalur sibuk native diam tanpa callback dan
  pesan hasil tampil jauh di bawah tombol, jadi klik terasa tidak bereaksi.
- Perbaikan: status hasil tampil tepat di bawah tombol, tombol kedua besar
  di kartu Update Aplikasi, watchdog 25 detik menghidupkan tombol lagi bila
  native tidak membalas, native selalu membalas (termasuk saat sibuk),
  cek versi memakai cache-buster, URL APK alias resmi lama diterima lagi
  untuk transisi updater lama. SHA-256/ukuran/tanda tangan tetap wajib.

## v1.6.3 (2026-12-28) — tombol Unduh Proton VPN tidak bereaksi
- Penyebab: klik tidak memberi umpan balik apa pun dan kegagalan
  membuka tautan di native ditelan diam-diam (exception diabaikan,
  tanpa hasil balik ke JS), jadi tombol terasa mati.
- Perbaikan: status hasil tampil tepat di bawah tombol setiap klik;
  handler delegasi didaftarkan paling awal; native membalas
  sukses/gagal sungguhan, tautan Play Store dicoba lewat market://
  (langsung aplikasi Play Store) lalu https sebagai cadangan, dan
  bila semua gagal alamat resmi ditampilkan untuk disalin manual.
  Di web, popup yang diblokir diganti navigasi langsung.

## v1.6.4 (2026-12-28) — gerbang bug sebelum jual
- Pro setelah upgrade: lisensi native + verifikasi server memulihkan
  Pro; pembeli lama tanpa kode native dipulihkan server lalu kode
  disimpan native. Label plan mengikuti keadaan Pro sungguhan.
- Gerbang Free diperketat di APK: Pro terikat kode lisensi native
  (hanya tersimpan setelah server menerima aktivasi), edit data
  lokal tidak membuka Talk/Bank/Monitor/slot 11–20. Di web Talk
  tetap dijaga server per lisensi.
- Instal baru bersih: contoh nama lingkaran di tutorial Talk dan
  placeholder dihapus, lonceng mati dihapus, label Inggris diganti
  Indonesia. Default Free, 10 slot, semua Belum login.
- Tes gerbang headless 8 skenario lulus: instal baru Free, Pro
  pulih, pembeli lama, Pro palsu ditolak server, Pro palsu offline
  terkunci, Cek Update + installer, watchdog update, Proton sukses
  dan gagal jujur. Bukti terakhir tetap tes HP asli bos.

## v1.6.5 (2026-12-28) — update tidak menghapus data + Export/Import
- Keluhan bos: update APK dari luar membuat Pro hilang, akun slot
  logout, lisensi ditolak "perangkat lain"; tombol Export tidak
  berfungsi dan Import tidak ada.
- Akar masalah: kode tidak pernah menghapus data saat update dan
  paket+sertifikat tetap sama, jadi update di atas aplikasi lama
  mempertahankan data Android. Pola hilang semua = data aplikasi
  terhapus/uninstall-install. Bug kami memperparah: penolakan server
  409 menghapus kode lisensi tersimpan, ID perangkat cadangan acak
  di localStorage bisa berubah, cookie sesi slot hanya di-flush
  saat pause, Export blob tidak jalan di WebView APK, Import belum ada.
- Perbaikan: cermin data dashboard di penyimpanan privat native
  (pulih bila localStorage WebView hilang); kode lisensi TIDAK
  dihapus saat 401/403/409 (Pro aktif lagi otomatis setelah admin
  reset/perpanjang + tutup-buka aplikasi; hapus kode hanya lewat
  tombol eksplisit); ID perangkat cadangan stabil native + server
  memigrasi ikatan ID lama web- ke ID APK bila ID lama dibuktikan;
  cookie sesi slot di-flush saat login/selesai/pause/destroy.
- Export Cadangan berfungsi di APK (folder Download Android 10+,
  berbagi file untuk lebih lama) dan web (unduh file). Import
  Cadangan baru di Pengaturan, menerima format baru + export lama,
  sanitasi penuh, konfirmasi ringkasan sebelum menimpa, lisensi
  diverifikasi ulang ke server. Jujur: sesi login Muse tiap slot
  tidak ikut cadangan — setelah import login ulang tiap slot.
  File cadangan berisi kode lisensi: simpan privat.
- Reset menawarkan Export dulu; reset eksplisit tetap menghapus
  sesi slot, lisensi, dan cermin native.

## v1.6.6 (2026-12-28) — Cek Update masih gagal di HP bos
- Keluhan bos: di v1.6.2 status Cek Update gagal, dan di v1.6.4
  (sesudah unduh manual) Cek Update ke v1.6.5 masih gagal. Server
  terverifikasi sehat dari luar (version.json + APK 200, tanpa
  redirect), dan lisensi native POST dari HP bos terbukti jalan —
  jadi kegagalan ada di jalur cek update HP, tetapi pesan lama
  menyembunyikan alasannya ("periksa koneksi") untuk semua sebab.
- Perbaikan native: cek update mencoba domain resmi lalu alias resmi
  lama sebagai cadangan internal (tidak ditampilkan; file tetap
  wajib lolos SHA-256 + ukuran + paket + sertifikat resmi), redirect
  diikuti hanya ke host resmi, User-Agent/Accept jelas, timeout
  lebih pendek, status "sibuk" bukan error, busy dibebaskan sebelum
  callback, unduhan mencoba host resmi satunya bila host pertama
  gagal, alasan gagal asli ditampilkan di layar.
- Perbaikan JS: bila cek native gagal, jalur cadangan fetch
  version.json (CORS khusus file publik itu di vercel.json) lalu
  data update diserahkan ke native lewat prepareUpdate (validasi
  sama ketat); data update native yang hilang (cek-dulu) disiapkan
  ulang otomatis lalu unduhan lanjut; watchdog cek 45 detik.
- Transisi: HP yang masih di versi lama dengan updater gagal tetap
  perlu unduh APK resmi sekali dari multi.senkustudio.my.id dan
  pasang di atas aplikasi lama; sesudah v1.6.6 terpasang, Cek
  Update punya jalur cadangan + alasan gagal yang terlihat.

## v1.6.7 (2026-12-28) — Export pilih tempat simpan
- Export Cadangan membuka pemilih tempat simpan Android (SAF);
  sukses hanya setelah file benar-benar tertulis, batal/gagal
  dilaporkan apa adanya. Sukses palsu unduhan blob dimatikan.

## v1.6.8 (2026-12-28) — Cek Update "Failed to fetch" di HP bos
- Akar: dashboard APK dimuat dari file:// dan WebView melarang
  fetch cross-origin dari origin file
  (allowUniversalAccessFromFileURLs=false), jadi jalur cadangan
  JS fetch version.json di v1.6.6 pasti "Failed to fetch" walau
  server memberi CORS. Komentar lama mengira CORS cukup — salah.
- Native: cek versi mencoba POST /api/version domain resmi dulu
  (meniru jalur lisensi POST /api/* yang terbukti jalan di HP
  bos, UA Dalvik bawaan), lalu GET version.json, lalu keduanya
  di host cadangan internal; semua alasan gagal digabung dan
  ditampilkan. Endpoint baru api/version.js membaca version.json
  yang sama (sumber tunggal).
- JS: fallback di APK lewat bridge native fetchVersionFallback,
  tidak pernah fetch file://; bridge parsial tidak jatuh ke fetch.
  Web mencoba relatif + POST /api/version + version.json domain
  resmi + server cadangan (domain cadangan tidak ditampilkan).
- Bila semua jalur gagal, tombol "Unduh APK resmi manual" muncul
  di Pengaturan (native openExternal mengizinkan persis
  multi.senkustudio.my.id/SenkuMulti.apk).
- Transisi: HP di v1.6.6/v1.6.7 tetap unduh APK resmi sekali dan
  pasang di atas aplikasi lama; sesudah v1.6.8, Cek Update harus
  membalas "Sudah versi terbaru v1.6.8" atau update berikutnya.

## v1.6.9 (2026-12-28) — Bridge native kosong: anotasi terbuang R8
- Akar "metode update aplikasi tidak terbaca; cadangan: bridge
  update tidak tersedia" di v1.6.8 (dan tombol Unduh APK resmi
  manual tidak redirect): keep.pro tidak punya
  `-keepattributes *Annotation*`, jadi R8 membuang anotasi
  @JavascriptInterface dari dex. Nama metode tetap ada di dex,
  tapi WebView Android hanya mengekspos metode beranotasi itu ke
  JS — window.Android ada tapi kosong sejak obfuscate v1.5.9.
  Itu juga menjelaskan Export blob sukses palsu dan tombol
  Proton/Export/Cek Update yang terasa mati.
- Perbaikan: keepattributes *Annotation* +
  RuntimeVisible/InvisibleAnnotations, keep eksplisit Bridge dan
  DetectBridge. Verifikasi dexdump -a: anotasi
  VISIBILITY_RUNTIME @JavascriptInterface menempel di semua
  metode bridge (sebelumnya 0).
- Jaring pengaman: WebViewClient meneruskan URL persis APK resmi
  ke browser bila tombol manual jatuh ke location.assign.
- Transisi sekali: HP di v1.6.8 bridge-nya mati, jadi unduh
  https://multi.senkustudio.my.id/SenkuMulti.apk dari browser HP
  dan pasang di atas aplikasi lama (jangan uninstall). Sesudah
  v1.6.9, Cek Update harus membalas "Sudah versi terbaru v1.6.9".

## v1.6.10 (2026-12-28) — Tombol Beli Pro Rp49.000
- Keputusan bos: Pro Rp49.000, sekali bayar, selamanya, lisensi
  1 perangkat dan dikirim manual setelah pembayaran terverifikasi.
- Tombol "Beli Pro" tampil di banner Beranda dan Pengaturan;
  kartu Lisensi punya kotak beli emas yang jelas berisi harga +
  ketentuan singkat, dan kotak itu sembunyi saat Pro sudah aktif.
- `PRO_PURCHASE_URL` di app.js sengaja placeholder kosong sampai
  halaman Lynk resmi SenkuMulti diterbitkan. Klik saat placeholder
  menampilkan status jujur "segera dibuka" dan TIDAK mengarah ke
  tebakan nama toko/produk Lynk (bisa toko orang lain).
- Validator JS + allowlist native `openExternal` hanya menerima
  https://lynk.id/<path> atau https://www.lynk.id/<path> untuk
  pembelian; setelah link resmi ada, isi konstanta itu lalu rilis.

## v1.6.11 (2026-12-28) — Klaim lisensi lupa kode
- Kartu Lisensi poin ketiga: lupa kode lisensi klaim ulang ke
  senku@senkustudio.my.id wajib sertakan bukti pembayaran; tanpa
  bukti, klaim hangus dan tidak dapat diproses.
- Kotak peringatan merah "Simpan bukti pembayaranmu!" + tombol
  Klaim Lisensi via Email (template siap isi) + Salin Email.
- Allowlist native openExternal menerima mailto persis ke
  senku@senkustudio.my.id saja.


## v1.6.12 (2026-12-28) — Beli Pro tersambung ke Lynk resmi
- Produk Lynk resmi terbit: https://lynk.id/dexsenku/py7d0zyz8gn0
  (checkout: https://lynk.id/dexsenku/py7d0zyz8gn0/checkout). Harga Rp49.000 sekali bayar,
  selamanya, 1 lisensi untuk 1 perangkat.
- Semua tombol "Beli Pro" (banner Beranda, banner Pengaturan,
  kartu Lisensi) membuka halaman produk resmi Lynk, bukan checkout
  langsung, supaya pembeli membaca fitur + ketentuan lisensi
  sebelum membayar. Status "segera dibuka" dihapus.
- Kode lisensi unik tetap dibuat/dikirim manual setelah pembayaran
  terverifikasi. Lupa kode: klaim ke senku@senkustudio.my.id wajib
  bukti pembayaran; tanpa bukti, klaim hangus.
- Validator JS + allowlist native `openExternal` tetap hanya
  menerima https://lynk.id/<path> atau https://www.lynk.id/<path>.

## Otomatisasi lisensi Lynk (lokal, belum live)
- Endpoint baru `api/webhook-lynk.js` + `api/_orders.js`: verifikasi
  signature Lynk v1, order idempoten per `refId`, satu lisensi per order,
  kode hanya hash di `licenses` + ciphertext AES-256-GCM di
  `license_orders` untuk retry/resend kode yang sama.
- Email kode via Resend API dari `SenkuMulti <senku@senkustudio.my.id>`,
  Reply-To `senku@senkustudio.my.id`. Env wajib:
  `LYNK_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`,
  `EMAIL_REPLY_TO`. `LICENSE_CODE_ENCRYPTION_KEY` opsional; bila kosong
  kunci ciphertext diturunkan dari Merchant Key di env, jadi Merchant Key
  jangan diganti tanpa migrasi agar resend kode lama tetap bisa dibuka.
  Nilai secret tidak boleh masuk repo/chat.
- Lynk hanya punya satu webhook global yang tetap masuk TryoutSenku;
  handler Tryout meneruskan event SenkuMulti valid ke endpoint ini.
  Paket Lengkap tetap diproses lokal Tryout.
- Admin `list-orders`, `retry-order`, `resend-order` di
  `api/license-admin.js`; respons tidak pernah memuat kode utuh.
- Tes lokal: `npm run check && npm test` (13 tes webhook SenkuMulti).
  Belum deploy; copy publik tetap manual sampai uji beli live lulus.
  Catatan aktivasi: `~/workspace/senkumulti-pembayaran/OTOMATISASI-LISENSI-LYNK.md`.

## v1.6.13 (2026-12-28) — Motion lebih ringan
- Ganti panel: fade 120ms opacity saja (sebelumnya 250ms + geser),
  terasa lebih cepat saat pindah tab.
- Hormati prefers-reduced-motion: animasi panel/splash dan
  transition switch/nav/progress dimatikan.
- Easing switch, ikon nav, progress bar, dan splash memakai
  cubic-bezier(0.23,1,0.32,1). Tampilan lain tidak berubah.
