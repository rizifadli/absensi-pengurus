PAKET GABUNGAN - REVISI ABSENSI SEKALI + FORMAT SHEET ABSENSI 10 KOLOM

Paket ini menggabungkan revisi sebelumnya (status Sudah Absen dan pencegahan absensi ganda) dengan revisi terbaru (format sheet Absensi 10 kolom).

FITUR YANG DIGABUNGKAN
1. Tab Jadwal & Absensi menampilkan status Sudah Absen setelah HADIR, IZIN, atau SAKIT berhasil dicatat.
2. Backend mencegah absensi masuk lebih dari satu kali untuk kombinasi UserID + JadwalID + tanggal sesi. Validasi berada di dalam ScriptLock agar permintaan bersamaan tidak membuat catatan ganda.
3. Sheet Absensi memakai tepat 10 kolom: absensiid, nama, jadwal, tanggal masuk, jam masuk, status masuk, foto masuk, kelas, jumlah murid, keterangan.
4. Data teknis (UserID, JadwalID, GPS, data pulang, jarak, waktu pencatatan) disimpan pada sheet pendamping AbsensiMeta yang disembunyikan.
5. Login Pimpinan tetap menggunakan Username dan Password langsung dari sheet Users; Auth.gs dipertahankan.

FILE APPS SCRIPT YANG DIGANTI
- Config.gs
- Absensi.gs
- Setup.gs
- Jadwal.gs
Auth.gs dan file lain dipertahankan dari paket ini.

FILE FRONTEND YANG DIGANTI
- frontend/app.js
Frontend lain tetap disertakan dalam paket.

URUTAN PEMASANGAN
1. Cadangkan Google Sheets terlebih dahulu.
2. Ganti file Config.gs, Absensi.gs, Setup.gs, dan Jadwal.gs sesuai paket.
3. Simpan Apps Script.
4. Jalankan migrateAbsensiToRequestedFormat() SATU KALI dari editor Apps Script. Fungsi ini mengarsipkan sheet Absensi lama, membuat sheet Absensi baru dengan 10 kolom, serta memindahkan metadata ke AbsensiMeta.
5. Pastikan sheet Absensi memiliki tepat 10 kolom dan data lama terarsip pada Arsip_Absensi_...; pastikan AbsensiMeta tersedia dan tersembunyi.
6. Deploy Apps Script sebagai New version.
7. Ganti frontend/app.js di GitHub, commit/push, tunggu deployment Vercel, lalu hard refresh (Ctrl+Shift+R).

PENTING
- Jangan jalankan setupDatabase() atau createInitialLeader() untuk migrasi ini.
- Jangan menghapus Arsip_Absensi atau AbsensiMeta.
- Jangan menjalankan migrasi berulang tanpa memeriksa hasil migrasi pertama.
- Jika data lama tidak memiliki UserID/JadwalID atau nama/jadwal tidak unik, relasi metadata pada baris lama mungkin perlu pemeriksaan manual.
- Absensi Pulang tetap proses terpisah; aturan sekali per jadwal berlaku untuk absensi masuk (HADIR/IZIN/SAKIT).

PEMERIKSAAN
Paket diperiksa secara sintaks JavaScript. Integrasi langsung ke Google Sheets, Apps Script, Google Drive, dan Vercel milik pengguna belum dapat diuji dari lingkungan ini.
