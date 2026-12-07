REVISI FORMAT SHEET ABSENSI

Sheet Absensi sekarang memiliki tepat 10 kolom:
absensiid, nama, jadwal, tanggal masuk, jam masuk, status masuk, foto masuk, kelas, jumlah murid, keterangan.

Data teknis yang tetap diperlukan backend (UserID, JadwalID, koordinat/akurasi GPS, data pulang, jarak, waktu pencatatan) disimpan pada sheet pendamping AbsensiMeta. Sheet AbsensiMeta disembunyikan. Sheet lama diarsipkan dengan nama Arsip_Absensi_YYYYMMDD_HHMMSS dan tidak dihapus.

FILE YANG DIGANTI DI APPS SCRIPT:
- Config.gs
- Absensi.gs
- Setup.gs

FRONTEND TIDAK PERLU DIGANTI karena backend mempertahankan properti API lama (Tanggal, UserID, JadwalID, JumlahMuridHadir, dll.) saat mengirim riwayat dan jadwal.

LANGKAH PENTING:
1. Cadangkan Google Sheets terlebih dahulu.
2. Ganti seluruh isi Config.gs, Absensi.gs, dan Setup.gs dari paket ini.
3. Simpan Apps Script.
4. Jalankan fungsi migrateAbsensiToRequestedFormat() SATU KALI dari editor Apps Script. Berikan izin akses jika diminta. Fungsi ini mengarsipkan sheet Absensi lama, membuat sheet Absensi baru dengan 10 kolom, dan memindahkan metadata ke AbsensiMeta.
5. Periksa sheet Absensi; pastikan header dan jumlah data benar. AbsensiMeta disembunyikan.
6. Deploy sebagai New version.

JANGAN jalankan setupDatabase() untuk migrasi ini. Jangan hapus sheet Arsip_Absensi atau AbsensiMeta. Jangan jalankan migrasi berulang kecuali setelah memeriksa hasilnya.

CATATAN: jika data lama tidak mempunyai UserID/JadwalID (atau Nama/Jadwal tidak unik), baris tetap diarsipkan dan ditampilkan, tetapi relasi internal mungkin perlu pemeriksaan manual.
