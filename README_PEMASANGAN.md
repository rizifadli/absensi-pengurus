# Sistem Absensi Ustadz Al-Uzlah — Paket Lengkap

Paket ini menggabungkan backend Apps Script yang diberikan dengan frontend yang disesuaikan terhadap action/payload backend tersebut.

## Struktur
- `frontend/`: proyek Vercel (HTML, CSS, JS, API proxy).
- `backend/`: file `.gs` untuk project Google Apps Script. Buat file sesuai nama, lalu tempel isi masing-masing file.

## Kompatibilitas API
Frontend menggunakan action backend: `login`, `me`, `logout`, `changePassword`, `changeUsername`, `createUser`, `listUsers`, `editUser`, `resetUserPassword`, `listSchedules`, `saveSchedule`, `assignStaff`, `removeAssignment`, `todaySchedule`, `attendanceIn`, `attendanceOut`, `attendanceStatus`, `history`, `adminDashboard`, `photo`, `getSettings`, `saveSettings`, dan `exportCsv`.

## Performa UI
- Cache memori singkat untuk data baca (jadwal, riwayat, monitoring, profil).
- Request identik digabung agar tidak mengirim permintaan ganda.
- Cache tidak dihapus oleh request baca; cache dihapus setelah aksi perubahan data.
- Refresh otomatis dibatasi agar tidak membebani Apps Script.
- Navigasi tab diikat sebelum menunggu data sehingga tab dapat dipilih segera.

Catatan: waktu respons pertama tetap bergantung pada Google Apps Script, Google Sheets, jaringan, dan cold start. Cache mempercepat kunjungan ulang; tidak dapat menjamin nol detik untuk data yang belum pernah dimuat.

## Selfie Hadir/Izin/Sakit
Hadir, Izin, dan Sakit mewajibkan selfie. Keterangan berada di bawah bagian selfie. Backend `markAttendanceStatus_()` sudah disesuaikan agar menyimpan selfie Izin/Sakit melalui `savePhoto_()` ke Drive, mengisi `FotoMasuk`, sehingga `photo` admin dapat mengaksesnya. Ini adalah penyesuaian kecil yang diperlukan karena versi backend asal belum menyimpan foto untuk status Izin/Sakit.

## Deploy
1. Apps Script: buat/isi file `.gs` dari folder `backend/`, simpan, pastikan Script Properties `DB_ID` dan `PROXY_SECRET` sesuai, lalu deploy Web App sebagai versi baru.
2. Vercel: unggah isi folder `frontend/` ke root repository (bukan folder pembungkusnya).
3. Atur Environment Variables `GAS_WEB_APP_URL` dan `PROXY_SECRET` di Vercel. `PROXY_SECRET` harus sama dengan Script Properties Apps Script.
4. Deploy ulang Vercel.
5. Tes login, jadwal, hadir, izin, sakit, pulang, riwayat, profil, dan dashboard pimpinan.

## Catatan backend yang diselaraskan
- Baris `return markAttendanceStatus_(u,p);` duplikat yang tidak terjangkau di `dispatch_()` dibuang; satu `case attendanceStatus` tetap ada.
- `markAttendanceStatus_()` menyimpan foto dan keterangan; schema `Absensi` harus memiliki `FotoMasuk` dan `Keterangan`. Jalankan migrasi/setup sesuai kondisi database sebelum digunakan.

## Perbaikan login agar memakai akun yang sudah ada di Google Sheets

Login sekarang mencari username pada kolom `Users.Username` untuk semua peran, termasuk PIMPINAN. Untuk akun lama, password diverifikasi terhadap kolom `Users.Password` yang sudah terisi. Untuk akun baru yang disimpan dengan hash, sistem memakai `PasswordHash` dan `PasswordSalt`. Tidak perlu membuat ulang akun, mengubah username, atau mengisi Script Properties `ADMIN_USERNAME` / `ADMIN_PASSWORD`.

Saat pengguna mengganti password melalui menu Profil, kolom `Password` dikosongkan dan password baru disimpan dalam bentuk hash pada `PasswordHash`/`PasswordSalt`. Kolom password lama yang tersimpan sebagai teks biasa hanya dipakai untuk kompatibilitas login akun lama; disarankan setelah berhasil masuk, pengguna mengganti password agar tersimpan dalam bentuk hash.


Catatan login Pimpinan: role PIMPINAN memverifikasi Username dan Password langsung dari sheet Users kolom Username dan Password. Role PIMPINAN tidak menggunakan PasswordHash/PasswordSalt. Jika Pimpinan mengganti password melalui aplikasi, nilai baru disimpan langsung pada kolom Password. Role USTADZ tetap memakai mekanisme hash sistem.

## Revisi monitoring, bukti selfie, dan kamera (7 Desember 2026)

Perubahan pada paket ini:
- Normalisasi nilai `Tanggal` dari Google Sheets agar data absensi yang tersimpan sebagai Date/ISO tetap cocok dengan tanggal pilihan di monitoring dan laporan.
- Dashboard Pimpinan kini menyertakan keterangan absensi dan status bukti selfie.
- Pemantauan dashboard meminta data baru setiap 20 detik dan tombol Segarkan melewati cache browser.
- Pimpinan dapat membuka bukti selfie melalui aksi `photo` yang dibatasi untuk role `PIMPINAN`.
- Modal kamera dan tampilan foto diperbesar agar selfie lebih jelas.

Untuk menerapkan pembaruan ini, ganti isi file Apps Script `Database.gs`, `Absensi.gs`, dan `Drive.gs` dengan versi dari folder `backend` paket ini. Pertahankan `Auth.gs` versi login Pimpinan yang membaca username/password dari kolom `Users.Username` dan `Users.Password`. Di proyek frontend Vercel, ganti `app.js` dan `app.css` dengan versi dari folder `frontend`, lalu commit/push agar Vercel melakukan deployment.

Pastikan deployment Apps Script Web App tetap memiliki akses Drive ke folder foto (umumnya dijalankan sebagai pemilik/deployer) agar endpoint foto dapat membaca file selfie. Jangan ubah folder foto menjadi publik. Fungsi foto tetap memeriksa role PIMPINAN sebelum mengirimkan gambar.

Pemeriksaan yang dilakukan pada paket: pemeriksaan sintaks JavaScript frontend dan gabungan modul backend. Belum dilakukan pengujian langsung terhadap Spreadsheet, Drive, deployment Apps Script, atau situs Vercel milik pengguna.


## Perbaikan foto invalid dan percepatan monitoring (revisi lanjutan)
- `Drive.gs` sekarang memvalidasi ID file Drive dan menyediakan pemulihan untuk catatan lama ketika kolom `FotoMasuk` berisi timestamp, bukan ID file. Pemulihan mencari file selfie privat di folder yang ditentukan oleh `FOLDER_FOTO_ID`, berdasarkan awalan nama file milik UserID dan waktu absensi terdekat (maksimal selisih 30 menit).
- Endpoint foto tetap hanya dapat dipanggil oleh PIMPINAN; file tidak perlu dibuat publik.
- Pemantauan dashboard memakai cache baca singkat untuk menghindari permintaan berulang yang tidak perlu. Tombol Segarkan tetap memaksa permintaan terbaru.
- Jika file selfie tidak ditemukan di folder yang ditentukan atau tidak ada dalam rentang waktu yang wajar, sistem menampilkan pesan foto tidak ditemukan, bukan mencoba membuka timestamp sebagai ID Drive.

Untuk revisi lanjutan ini, ganti `Drive.gs`, `Absensi.gs`, dan `Database.gs` dari paket. Di frontend ganti `app.js` dan `app.css`. `Auth.gs` tetap pertahankan versi login Pimpinan plain-text Sheets.


## Revisi tampilan monitoring 7 Desember 2026
- Status absensi masuk baru ditetapkan sebagai HADIR; catatan lama TERLAMBAT ditampilkan sebagai HADIR di tampilan.
- Kartu Terlambat, Belum Pulang, dan kolom Pulang di Monitoring Pimpinan dihilangkan. Data/fungsi pulang yang lama tetap disimpan agar tidak menghapus data historis.
- Modal foto tampil lebih cepat dengan indikator memuat, cache foto dalam sesi, dan pencarian fallback Drive yang dibatasi ke file milik ustadz terkait.
- Pengambilan data dashboard tetap melalui API; kecepatan aktual dipengaruhi waktu respons Apps Script, Sheets, Drive, dan jaringan.


## File yang diganti untuk revisi ini
**Google Apps Script:** ganti seluruh isi `Absensi.gs` dan `Drive.gs` dari folder `backend`.

**GitHub/Vercel:** ganti seluruh isi `app.js` dan `app.css` dari folder `frontend`.

Jangan mengganti `Auth.gs` pada revisi ini. Pertahankan versi autentikasi terakhir yang sudah membaca password Pimpinan langsung dari kolom `Password` di sheet `Users`. Setelah mengganti backend, simpan dan deploy sebagai New version. Setelah mengganti frontend, commit/push agar Vercel deploy ulang. Tidak perlu menjalankan `setupDatabase()` atau `createInitialLeader()`.

Catatan: kartu Terlambat/Belum Pulang dan kolom Pulang di panel serta laporan Pimpinan dihilangkan. Data pulang yang sudah ada dan aksi absensi pulang pada halaman Ustadz tetap dipertahankan untuk menjaga kompatibilitas data dan alur lama. Status masuk baru disimpan sebagai HADIR.


## Revisi logo dan riwayat ustadz/ustadzah
- Backend: ganti `Drive.gs` dan `Code.gs` dari paket ini. `Drive.gs` menambahkan penyimpanan logo privat di folder Drive yang sama dengan folder foto (setting `FOLDER_FOTO_ID`), sedangkan `Code.gs` menambahkan action `branding` dan `saveLogo`.
- Frontend: ganti `app.js` dan `app.css`. Menu Pengaturan Pimpinan memiliki unggah logo PNG/JPG/WEBP maksimal 1 MB. Logo ditampilkan pada halaman login dan header setelah dimuat secara asinkron.
- Teks identitas menjadi `Portal Absensi Ustadz/Ustadzah`.
- Tabel Riwayat Kehadiran Ustadz/Ustadzah tidak lagi menampilkan kolom Pulang dan Status Pulang. Data pulang dan fungsi absensi pulang di backend tidak dihapus.
- Tidak perlu menjalankan `setupDatabase()` atau `createInitialLeader()`. Pastikan setting `FOLDER_FOTO_ID` menunjuk folder Drive yang valid dan Apps Script memiliki izin Drive.
- Setelah mengganti backend, deploy Apps Script sebagai New version; setelah mengganti frontend, commit/push ke GitHub agar Vercel membangun ulang.
