# Checklist deployment

## Apps Script
- [ ] Semua file `.gs` dibuat dan ditempel lengkap.
- [ ] Script Properties: `PROXY_SECRET`, `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_PASSWORD`.
- [ ] Timezone `Asia/Jakarta`.
- [ ] Jalankan `setupDatabase()`.
- [ ] Jalankan `createInitialLeader()` satu kali.
- [ ] Deploy Web App sebagai pemilik dengan akses `Anyone`.
- [ ] Salin URL `/exec`.

## Vercel
- [ ] Upload project ke GitHub.
- [ ] Import repository ke Vercel.
- [ ] Tambahkan `GAS_WEB_APP_URL`.
- [ ] Tambahkan `PROXY_SECRET` (sama persis dengan Apps Script).
- [ ] Deploy dan tes login.

## Operasional
- [ ] Isi koordinat pondok.
- [ ] Sesuaikan jadwal dan toleransi.
- [ ] Buat akun ustadz.
- [ ] Buat penugasan.
- [ ] Tes kamera, GPS, absensi masuk/pulang, monitoring, dan CSV.
