# Sistem Absensi Ustadz Pondok Pesantren Al-Uzlah

Paket implementasi awal menggunakan **Google Apps Script + Google Sheets + Google Drive + GitHub + Vercel**. Frontend disajikan Vercel, source disimpan di GitHub, API Vercel meneruskan request ke Apps Script. Apps Script melakukan autentikasi, otorisasi, validasi GPS, pencatatan kehadiran, dan penyimpanan selfie.

## Isi paket

- `index.html`, `app.css`, `app.js` — antarmuka login, pimpinan, ustadz, monitoring, akun, jadwal, penugasan, laporan, kamera, GPS, pilihan status Hadir/Izin/Sakit, dan keterangan opsional.
- `api/proxy.js` — serverless proxy Vercel. Secret backend hanya berada di environment server Vercel.
- `vercel.json`, `package.json` — konfigurasi deployment.
- `gas/` — file backend Google Apps Script. Buat project Apps Script dan salin seluruh file `.gs` di folder ini.
- `.env.example` — contoh variabel lingkungan; jangan pernah commit secret asli.

## A. Siapkan Google Apps Script

1. Buka `https://script.google.com` dan buat project baru bernama `Backend Absensi Al-Uzlah`.
2. Cara paling mudah: buat satu file `Code.gs`, lalu salin seluruh isi `gas/Backend_Combined.gs` ke dalamnya. Alternatifnya, buat file terpisah sesuai nama modul di folder `gas/` dan salin isi masing-masing file (jangan gunakan file gabungan bersamaan dengan modul terpisah karena akan menggandakan deklarasi).
3. Jangan memasukkan kode HTML/JS frontend ke Apps Script.
4. Buka **Project Settings → Script Properties → Add script property**, lalu isi:
   - `PROXY_SECRET` = secret acak panjang minimal 32 karakter. Buat sendiri dan jangan bagikan.
   - `INITIAL_ADMIN_USERNAME` = username pimpinan awal, minimal 4 karakter.
   - `INITIAL_ADMIN_PASSWORD` = password pimpinan awal minimal 12 karakter.
5. Pastikan timezone project Apps Script adalah **Asia/Jakarta** (Project Settings → Time zone).
6. Pilih fungsi `setupDatabase` lalu klik **Run**. Berikan izin Google Sheets dan Google Drive saat diminta. Fungsi ini membuat spreadsheet database, tab data, jadwal contoh awal, dan folder foto privat. URL spreadsheet tampil di Execution log.
7. Pilih fungsi `createInitialLeader` lalu klik **Run**. Fungsi membuat akun pimpinan pertama dan menghapus property `INITIAL_ADMIN_PASSWORD` setelah digunakan. Catat password dengan aman.
8. Deploy → **New deployment** → pilih type **Web app**.
   - Execute as: **Me** (akun pemilik script/database).
   - Who has access: **Anyone**.
   - Deploy, setujui izin, lalu salin URL berakhiran `/exec`.

**Penting:** akses web app dibuat `Anyone` agar server Vercel dapat memanggil Apps Script. Endpoint tetap memeriksa `PROXY_SECRET` pada setiap request. Jangan pernah menaruh secret itu di `app.js`, HTML, atau repository. Jika kode Apps Script berubah, buat deployment versi baru atau edit deployment aktif ke versi terbaru.

## B. Siapkan GitHub

1. Buat repository baru, misalnya `absensi-ustadz-aluzlah`.
2. Upload seluruh isi folder proyek ini ke root repository. Pastikan `index.html`, `app.css`, `app.js`, `api/`, `gas/`, `vercel.json`, dan `package.json` berada di root sesuai struktur.
3. Jangan upload `.env` berisi secret. `.env.example` aman karena hanya contoh placeholder.

## C. Deploy ke Vercel

1. Masuk Vercel dan pilih **Add New → Project**, lalu import repository GitHub tadi.
2. Framework preset: **Other**. Root directory: `./`.
3. Di Project → Settings → Environment Variables, tambahkan:
   - `GAS_WEB_APP_URL` = URL Web App Apps Script yang berakhiran `/exec`.
   - `PROXY_SECRET` = nilai yang sama persis dengan Script Property `PROXY_SECRET` di Apps Script.
4. Deploy. Buka domain Vercel yang diberikan.
5. Login memakai akun pimpinan awal yang dibuat pada langkah A.

Setelah mengubah Environment Variables, lakukan redeploy. Jika mengganti secret, perbarui kedua tempat (Apps Script dan Vercel) agar tetap sama.

## D. Konfigurasi pertama di aplikasi

1. Login sebagai pimpinan.
2. Buka **Pengaturan** dan masukkan nama pondok, latitude, longitude, radius GPS, dan ambang akurasi GPS. Gunakan koordinat titik pondok yang benar. Tanpa koordinat valid, absensi akan ditolak.
3. Periksa jam dan toleransi pada **Jadwal & Penugasan**. Jadwal awal yang dibuat setup hanyalah contoh dan harus disesuaikan dengan kebijakan pondok.
4. Buat akun ustadz di **Data & Akun Ustadz**.
5. Tetapkan ustadz pada jadwal melalui **Jadwal & Penugasan → Tambah Petugas**.
6. Ustadz login, pilih jadwal yang ditugaskan, lalu lakukan absensi masuk dengan selfie dan GPS. Absensi pulang menggunakan GPS.

## E. Cara kerja dan batasan penting

- Waktu absensi dicatat oleh server Apps Script dalam zona `Asia/Jakarta`, bukan dari jam yang diketik pengguna.
- Validasi jarak GPS dilakukan di backend. GPS browser masih dapat dipalsukan; radius bukan jaminan anti-spoofing.
- Selfie disimpan sebagai file privat di Google Drive. Pimpinan melihat foto melalui endpoint yang memeriksa role.
- Ustadz hanya dapat melihat riwayat sendiri. Daftar jadwal dan nama petugas dapat dilihat sesuai kebutuhan operasional.
- Dashboard pimpinan melakukan polling 30 detik hanya saat tab browser terlihat (near real-time), bukan streaming real-time. Filter nama/status/jadwal diproses lokal tanpa request baru ke server.
- Jadwal lintas tengah malam didukung secara dasar untuk identitas tanggal sesi. Uji jadwal Patroli dan aturan toleransinya secara khusus sebelum pemakaian produksi.
- Permintaan absensi dilindungi `LockService` untuk mengurangi risiko double-submit.
- Status terlambat dihitung dari jam mulai + toleransi. Jam operasional yang sebenarnya tetap perlu disetel oleh pengelola.
- Pencatatan status Izin/Sakit tersedia pada revisi ini. Status tersebut menggunakan waktu server dan keterangan opsional, tanpa selfie/GPS; Hadir tetap memerlukan selfie dan validasi GPS. Notifikasi WhatsApp, pengenalan wajah, absensi offline, penggajian, dan integrasi akademik tidak termasuk.

## F. Checklist pengujian sebelum digunakan

- [ ] Login pimpinan berhasil; login dengan password salah ditolak.
- [ ] Pimpinan dapat membuat akun ustadz; username duplikat ditolak.
- [ ] Ustadz hanya dapat mengakses fungsi role ustadz.
- [ ] Ustadz tidak dapat membuka data absensi/foto milik ustadz lain.
- [ ] Akun nonaktif tidak dapat login.
- [ ] Jadwal dapat dibuat dan diedit.
- [ ] Penugasan berlaku sesuai rentang tanggal.
- [ ] Absensi masuk ditolak jika di luar radius atau akurasi GPS buruk.
- [ ] Absensi masuk ditolak jika kamera/selfie gagal disimpan.
- [ ] Absensi masuk/pulang ganda ditolak.
- [ ] Absensi pulang ditolak jika belum ada absensi masuk.
- [ ] Foto hanya dapat dilihat pimpinan.
- [ ] Dashboard pimpinan memperbarui data secara berkala sekitar 30 detik saat tab terlihat.
- [ ] CSV sesuai filter.
- [ ] Uji di ponsel Android dan desktop melalui HTTPS.

## G. Pemecahan masalah

**Pesan “Konfigurasi server belum lengkap”** — periksa `GAS_WEB_APP_URL` dan `PROXY_SECRET` pada Environment Variables Vercel, lalu redeploy.

**Pesan “Akses server tidak sah”** — `PROXY_SECRET` di Vercel dan Script Properties Apps Script tidak sama.

**Respons backend tidak valid / HTML Google** — pastikan URL Apps Script benar, deployment versi terbaru, akses Web App `Anyone`, dan URL berakhir `/exec`.

**Koordinat pondok belum diatur** — login pimpinan dan isi latitude/longitude di Pengaturan.

**Folder foto Drive belum diatur** — jangan jalankan `setupDatabase()` secara membabi buta. Periksa Script Properties `DB_ID` dan `FOLDER_FOTO_ID` terlebih dahulu. Jika `DB_ID` tidak ada, hentikan dan pulihkan ID database yang benar sebelum menjalankan setup agar tidak membuat spreadsheet database baru.

**Kamera/GPS tidak muncul** — buka domain Vercel melalui HTTPS, izinkan kamera dan lokasi di browser, dan pastikan perangkat memiliki layanan lokasi aktif.

**Akun pimpinan awal sudah ada** — jangan jalankan `createInitialLeader()` lagi. Gunakan fitur ganti password setelah fitur tersebut tersedia untuk role pimpinan, gunakan tab **Akun Pimpinan** untuk mengubah username dan password setelah login.

## Catatan keamanan

Paket ini adalah baseline aplikasi internal, bukan audit keamanan atau sertifikasi. Sebelum penggunaan resmi, lakukan uji akses lintas akun, uji beban, backup spreadsheet, kebijakan retensi foto, dan review keamanan independen. Jangan membagikan URL spreadsheet, secret, atau akses folder Drive kepada pengguna umum.


## H. Catatan optimasi performa (versi responsif)

- Dashboard pimpinan mengambil data sekali, lalu pencarian nama/status/jadwal difilter di browser; mengetik di kotak pencarian tidak lagi memanggil Apps Script berulang kali.
- Polling dashboard menjadi 30 detik dan berhenti ketika tab browser tidak terlihat. Saat pengguna kembali ke tab, data diperbarui sekali.
- Apps Script memakai cache baca dalam satu eksekusi request sehingga sheet yang sama tidak dibaca berulang kali pada request yang sama. Cache tidak dipakai lintas request untuk data sesi/otorisasi.
- Penulisan baris dan pembaruan baris menggunakan operasi batch `setValues` untuk mengurangi panggilan Spreadsheet service.
- Proxy memiliki batas waktu backend dan mengirim header `Server-Timing` untuk membantu diagnosis.
- Batas waktu bukan jaminan semua operasi selesai lebih cepat; kecepatan nyata tetap bergantung pada ukuran spreadsheet, koneksi, kuota Google, serta operasi Google Drive saat mengunggah selfie.

### Cara menerapkan pembaruan

1. Cadangkan repository dan project Apps Script saat ini sebelum mengganti file.
2. Unggah isi folder paket ini ke root repository GitHub, lalu tunggu deployment Vercel selesai. Environment Variables `GAS_WEB_APP_URL` dan `PROXY_SECRET` tidak perlu diubah jika nilainya masih sama.
3. Buka project Apps Script, ganti isi `Code.gs` dengan seluruh isi `gas/Backend_Combined.gs` dari paket ini. Jangan menambahkan file modul `.gs` lain secara bersamaan jika menggunakan file gabungan.
4. Simpan, lalu buka **Deploy → Manage deployments → Edit** pada deployment Web App yang sedang digunakan. Pilih **New version**, kemudian Deploy. URL `/exec` tetap dapat dipakai jika deployment yang sama diedit.
5. Uji login, dashboard, filter, tambah/edit akun, jadwal, absensi masuk dengan selfie/GPS, absensi pulang, dan riwayat. Jangan jalankan `setupDatabase()` ulang untuk pembaruan performa.


## I. Catatan versi perbaikan 3 Desember 2026

- Paket ini memakai frontend `app.js` yang memanggil `/api/proxy`; jangan mencampurnya dengan `api.js` versi lama yang memanggil URL Apps Script secara langsung.
- Polling dashboard 30 detik hanya berjalan ketika tab terlihat. Hasil permintaan dashboard yang lebih lama diabaikan jika pengguna sudah memilih tanggal/permintaan baru.
- Pencarian nama, status, dan jadwal di monitoring berjalan lokal di browser setelah data dashboard diterima, sehingga pengetikan tidak memanggil Apps Script berulang kali.
- `doPost(e)` memeriksa event POST; jangan menguji `doPost` dengan tombol Run di editor Apps Script karena event `e` tidak tersedia saat dijalankan manual. Gunakan URL `/exec` atau aplikasi.
- `setupDatabase()` hanya untuk instalasi awal/pemulihan yang sudah dipastikan. Jangan jalankan untuk pembaruan kode biasa dan jangan menghapus sheet atau akun yang ada.
- Pemeriksaan statis yang dilakukan: sintaks JavaScript frontend dan proxy valid; semua aksi API yang dipanggil frontend memiliki handler di backend; semua fungsi inline `onclick` yang ditemukan tersedia. Pengujian runtime tetap perlu dilakukan pada deployment dan akun Google pemilik karena izin kamera, GPS, Sheets, dan Drive bergantung pada lingkungan tersebut.


## Revisi fitur 3 Desember 2026

Lihat `docs/REVISI_FITUR_03_DES_2026.md` untuk perubahan aturan jadwal otomatis seluruh ustadz, pencatatan kelas/jumlah murid, waktu server Asia/Jakarta, dan migrasi kolom absensi yang aman. Jalankan `migrateAbsensiFields()` satu kali setelah memperbarui backend Apps Script.


## Revisi tambahan — status absensi, keterangan, radius Unlimited, dan UI

- Pilihan **Hadir** tetap memakai alur absensi masuk yang sudah ada: kelas, jumlah murid hadir, selfie, dan GPS.
- Pilihan **Izin** dan **Sakit** dicatat dengan waktu server dan keterangan opsional (maksimal 500 karakter). Keduanya tidak meminta selfie/GPS karena merupakan pencatatan pernyataan status oleh pengguna.
- Kolom `Keterangan` ditambahkan otomatis melalui migrasi skema yang aman.
- Radius GPS `0` berarti Unlimited (pemeriksaan jarak dilewati). Koordinat pondok tetap wajib tersedia dan akurasi GPS tetap divalidasi.
- Pencarian monitoring difilter lokal tanpa membangun ulang seluruh panel. Kamera dibuka otomatis saat form Hadir dibuka dan ukuran modal/video disesuaikan untuk desktop/ponsel.

### Menerapkan revisi ini

1. Cadangkan repository dan Apps Script terlebih dahulu.
2. Unggah isi ZIP revisi ini ke root repository GitHub (jangan unggah folder `aluzlah` sebagai subfolder jika root Vercel sebelumnya langsung menunjuk root repository).
3. Di Apps Script, gunakan **satu** sumber backend saja: salin seluruh `gas/Backend_Combined.gs` ke `Code.gs`. Jangan menambahkan file `.gs` modular bersamaan dengan file gabungan karena akan menyebabkan deklarasi ganda.
4. Simpan lalu jalankan fungsi **`migrateAbsensiFields()` satu kali** dari editor Apps Script. Fungsi ini hanya menambahkan kolom `Keterangan` yang belum ada; tidak membuat database baru dan tidak menghapus data lama. Berikan izin jika diminta.
5. Buka Deploy → Manage deployments → Edit deployment aktif → pilih New version → Deploy. Jika deployment yang sama diedit, URL `/exec` dan `GAS_WEB_APP_URL` tetap sama.
6. Setelah deployment backend selesai, Vercel akan membangun frontend dari commit GitHub. Tidak perlu mengubah `GAS_WEB_APP_URL` atau `PROXY_SECRET` selama deployment dan secret yang sama tetap digunakan.
7. Uji Hadir (selfie/GPS), Izin, Sakit, riwayat, monitoring pimpinan, laporan CSV, dan simpan radius `0`. Jangan menjalankan `setupDatabase()` untuk pembaruan ini.

**Catatan operasional:** Izin/Sakit adalah pencatatan mandiri oleh akun yang login, bukan persetujuan pimpinan atau bukti medis. Jika kebijakan pondok membutuhkan persetujuan, perlu dibuat alur persetujuan terpisah.
