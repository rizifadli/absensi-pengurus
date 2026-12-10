# Paket Optimasi Performa — Sistem Absensi Ustadz Al-Uzlah

## Struktur Paket
- `backend/` — Seluruh modul Google Apps Script (`.gs`) yang telah dioptimalkan.
- `frontend/` — Aplikasi web Vercel (`api/proxy.js`, `public/index.html`, `public/app.js`, `public/app.css`, `vercel.json`, `package.json`, `.env.example`).

## Ringkasan Perbaikan Utama
1. **Validasi Sesi Instan (`Auth.gs`)**: Token sesi disimpan di `CacheService.getScriptCache()` saat login/validasi pertama sehingga `me` dan semua request terautentikasi tidak membuka sheet `Sessions` berulang kali.
2. **Cache Referensi Lintas-Request (`Database.gs` & `Drive.gs`)**: Tabel `Users`, `Jadwal`, `Pengaturan`, dan data logo (`branding`) di-cache dengan *version key* otomatis yang langsung di-invalidate setiap kali ada perubahan data.
3. **Indeks Lookup $O(1)$ (`Database.gs`, `Absensi.gs`, `Jadwal.gs`)**: Mengganti pencarian `.find()` / `.some()` berulang di dalam loop menjadi `Map` (`indexBy_`), serta menyaring baris `Absensi` berdasarkan tanggal/user lebih awal.
4. **Endpoint Gabungan (`Code.gs` + `app.js`)**: Menambahkan `bootstrapUstadz` dan `bootstrapAdmin` agar pemuatan awal memuat profil + jadwal/dashboard dalam **1 kali round-trip** alih-alih berantai (`me` -> `todaySchedule`/`adminDashboard` -> `branding`).
5. **Instant Render / Stale-While-Revalidate (`app.js`)**: Menyimpan snapshot profil, logo, jadwal hari ini, dan ringkasan dashboard terakhir di `localStorage` sehingga tampilan langsung muncul seketika saat halaman dibuka sebelum pembaruan latar belakang selesai.
6. **Edge Cache di Vercel Proxy (`api/proxy.js`)**: Menambahkan cache memori sementara pada Vercel Function untuk request bacaan yang sama (`branding`, `me`, `listUsers`, `listSchedules`, `getSettings`) dan otomatis mengosongkannya saat ada mutasi data.
7. **Kompresi Selfie Lebih Ringan (`app.js`)**: Resolusi selfie dibatasi maksimal `720px` (JPEG 0.72) agar ukuran base64 jauh lebih kecil dan pengiriman absensi lebih cepat.

## Cara Penerapan
1. **Backend (Google Apps Script)**:
   - Buka proyek Apps Script Anda, ganti isi file `.gs` dengan file yang ada di folder `backend/`.
   - Klik **Deploy → Manage deployments → Edit (ikon pensil) → New version → Deploy** (URL Web App tetap sama).
2. **Frontend (GitHub & Vercel)**:
   - Pastikan struktur folder di repositori sesuai (`api/proxy.js`, `public/index.html`, `public/app.js`, `public/app.css`, `vercel.json`, `package.json`). *Catatan: jika sebelumnya `index.html`, `app.js`, dan `app.css` diletakkan di root repo tanpa folder `public/`, letakkan sesuai struktur repo lama Anda.*
   - Commit dan push ke GitHub agar Vercel otomatis melakukan build ulang.
