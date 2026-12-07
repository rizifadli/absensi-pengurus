REVISI STATUS SUDAH ABSEN DAN PEMBATASAN ABSENSI GANDA

Perubahan:
1. Tab Jadwal & Absensi membaca tanggal dengan normalisasi dateOnly_, sehingga tanggal yang berasal dari sel Date Google Sheets (termasuk format ISO dengan jam) tetap cocok dengan tanggal sesi.
2. Badge berubah menjadi “Sudah Absen” setelah status HADIR, IZIN, atau SAKIT tercatat.
3. Backend memeriksa catatan untuk kombinasi UserID + JadwalID + tanggal sesi di dalam ScriptLock. Absensi masuk kedua (HADIR/IZIN/SAKIT) pada kombinasi yang sama ditolak, termasuk jika tanggal di Sheets berupa Date/ISO.
4. Proses Absen Pulang yang sudah ada tetap diperlakukan sebagai langkah terpisah dan tidak membuat absensi masuk kedua.
5. Pemeriksaan memakai catatan absensi yang sudah tercatat jika ada beberapa baris lama untuk sesi yang sama; data lama tidak dihapus otomatis.

FILE YANG DIGANTI:
- Apps Script: Absensi.gs dan Jadwal.gs (ganti seluruh isi).
- Frontend: app.js (ganti seluruh isi).
File lain dipertahankan, khususnya Auth.gs dan Config.gs.

PEMASANGAN:
1. Ganti Absensi.gs dan Jadwal.gs di Apps Script, simpan, Deploy > Manage deployments > Edit > New version > Deploy.
2. Ganti frontend/app.js di GitHub, commit/push, tunggu Vercel selesai.
3. Hard refresh aplikasi (Ctrl+Shift+R).
Tidak perlu menjalankan setupDatabase() atau createInitialLeader().

CATATAN PENGUJIAN:
Pemeriksaan sintaks dilakukan pada JavaScript frontend dan gabungan file backend. Integrasi langsung dengan Apps Script/Google Sheets milik pengguna belum dapat diuji dari lingkungan ini. Lock server-side melindungi pengiriman ganda yang terjadi hampir bersamaan.
