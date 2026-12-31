# SILINK

Sistem Informasi Lingkungan dan Kepatuhan PLN: aplikasi web untuk mengunggah, memantau, dan memverifikasi laporan lingkungan setiap unit.

| Bagian | Teknologi |
|---|---|
| `backend/` | Go 1.25, Fiber, MySQL, JWT, Supabase Storage |
| `frontend/` | React 19, Vite, Tailwind CSS |

## Menjalankan di komputer lokal

Yang dibutuhkan: Go 1.25, Node.js 22, MySQL 8, dan satu bucket Supabase Storage.

1. Buat database:

   ```sql
   CREATE DATABASE arsip_kontrol CHARACTER SET utf8mb4;
   ```

2. Salin pengaturan, lalu isi nilainya:

   ```bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```

3. Jalankan backend di http://localhost:8080. Tabel dibuat otomatis.

   ```bash
   cd backend
   go run .
   ```

4. Di terminal lain, jalankan frontend di http://localhost:5173.

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

Saat database masih kosong, akun `master` dibuat otomatis oleh `seedInitialMaster` di `backend/app/database.go`. Segera ganti password-nya lewat **Kelola Akun > Ganti Password Saya**.

## Hak akses

| Peran | Upload | Verifikasi |
|---|---|---|
| Master | Semua unit | Semua unit |
| Verifikator | Unitnya dan unit di bawahnya | Unitnya dan unit di bawahnya |
| Admin | Unitnya dan unit di bawahnya | Tidak bisa |

Susunan unit: Unit Induk > Unit Pelaksana > Unit Layanan. Di database, peran Admin tersimpan sebagai `staf`.

## Deploy

Backend dan frontend masing-masing punya `Dockerfile`.

- **Backend:** isi variabel seperti di `backend/.env.example`. Variabel MySQL bawaan Railway (`MYSQLHOST`, `MYSQLPORT`, dan seterusnya) juga dikenali. `JWT_SECRET` wajib diisi, dan `FRONTEND_ORIGIN` diisi alamat frontend.
- **Frontend:** `VITE_API_URL` dibaca saat build, jadi build ulang bila alamat API berubah.

File `.env` berisi rahasia dan tidak boleh di-commit.
