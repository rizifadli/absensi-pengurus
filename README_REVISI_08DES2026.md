REVISI UI/UX, POSISI LOGO, DAN STATUS ABSENSI

Perubahan pada paket ini:
1. Logo pada header/login dan pratinjau Pengaturan menggunakan posisi absolute + object-position:center agar gambar selalu tepat di tengah kotak, tidak turun karena baseline/intrinsic sizing.
2. Jadwal & Absensi Ustadz/Ustadzah menampilkan badge "Sudah Absen" setelah absensi tercatat (Hadir, Izin, atau Sakit). Rincian status Hadir/Izin/Sakit tetap ditampilkan terpisah agar informasi tidak hilang.
3. Data jadwal yang sudah pernah dimuat dipakai untuk menggambar ulang halaman dengan segera ketika pengguna kembali ke tab Jadwal & Absensi. Setelah data baru dimuat, tampilan diperbarui; cache lokal sesi dibatalkan setelah absensi berhasil dan saat logout.
4. Pembaruan data yang selesai setelah pengguna berpindah tab tidak akan menimpa halaman tab lain.

FILE YANG PERLU DIGANTI:
- Frontend: app.js
- Frontend: app.css

Backend Apps Script tidak berubah pada revisi ini. Pertahankan semua file backend yang sudah terpasang, termasuk Auth.gs untuk login Pimpinan.

PEMASANGAN:
1. Ganti app.js dan app.css di repositori GitHub dengan file dari folder frontend pada ZIP ini.
2. Commit/push dan tunggu deployment Vercel selesai.
3. Buka aplikasi dengan Ctrl+Shift+R.

CATATAN:
- Pemeriksaan sintaks JavaScript frontend (node --check) berhasil.
- Pemeriksaan sintaks gabungan file backend juga berhasil, tetapi backend tidak berubah pada revisi ini.
- Belum dilakukan uji integrasi langsung ke Google Apps Script, Sheets, Drive, dan Vercel milik pengguna.
- Kecepatan permintaan pertama tetap dipengaruhi waktu respons jaringan dan Apps Script; revisi ini mengurangi waktu tunggu saat tampilan dibuka ulang dalam sesi yang sama, bukan menjamin nol detik pada permintaan server pertama.
