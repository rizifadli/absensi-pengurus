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
