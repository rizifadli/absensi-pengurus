# Frontend Absensi Ustadz Al-Uzlah — Revisi Selfie & Navigasi

Paket ini memperbarui frontend sesuai action dan payload backend Apps Script:
- `attendanceIn`: Hadir, mengirim `jadwalId`, `photo`, `kelas`, `jumlahMuridHadir`, `keterangan`, dan `gps`.
- `attendanceStatus`: Izin/Sakit, mengirim `jadwalId`, `status`, `photo`, dan `keterangan`.
- `attendanceOut`: Pulang, mengirim `jadwalId` dan `gps`.
- `history`, `me`, `changeUsername`, `changePassword`, `todaySchedule`, `adminDashboard`, dan `photo` tetap menggunakan action backend yang ada.

## Perubahan
1. Hadir, Izin, dan Sakit wajib mengambil selfie sebelum tombol kirim aktif.
2. Keterangan diletakkan di bawah bagian selfie dan bersifat opsional (maksimal 500 karakter).
3. Hadir tetap mengisi kelas, jumlah murid, dan validasi GPS sesuai backend.
4. Pulang tetap menggunakan GPS sesuai backend; tidak diwajibkan selfie.
5. Navigasi tab diikat sebelum pemuatan konten sehingga Riwayat Kehadiran dan Profil tetap bisa dipilih meskipun request konten gagal.
6. Waktu jadwal dengan format ISO `1899-12-30T...` ditampilkan sebagai `HH:mm`, bukan tanggal mentah.
7. Interval refresh otomatis menjadi 60 detik untuk mengurangi request latar belakang.
8. Filter laporan menambahkan status Izin dan Sakit.

## Langkah deploy frontend
1. Ekstrak ZIP ini.
2. Unggah isi folder ke root repository GitHub yang terhubung ke Vercel (jangan mengunggah folder pembungkus ZIP).
3. Pastikan Environment Variables Vercel tetap berisi `GAS_WEB_APP_URL` dan `PROXY_SECRET`.
4. Deploy ulang Vercel.

## PATCH BACKEND WAJIB UNTUK SELFIE IZIN/SAKIT
Backend yang diberikan sebelumnya belum menyimpan `p.photo` pada `markAttendanceStatus_()`. Agar selfie Izin/Sakit benar-benar disimpan ke Google Drive dan bisa dilihat pimpinan, terapkan fungsi pengganti pada:
`docs/PATCH_BACKEND_SELFIE_IZIN_SAKIT.txt`

Setelah patch backend disimpan, deploy ulang Apps Script Web App. Pastikan header sheet Absensi memiliki `FotoMasuk` dan `Keterangan`, serta `FOLDER_FOTO_ID` telah dikonfigurasi.

Catatan: optimasi frontend mengurangi render dan polling berulang, tetapi kecepatan respons tetap bergantung pada jaringan dan waktu eksekusi Apps Script/Google Sheets.
