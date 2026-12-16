# Belajar Vibe Coding

REST API backend untuk manajemen autentikasi user (registrasi, login berbasis session token, profil user aktif, dan logout) yang dibangun menggunakan **Bun**, **ElysiaJS**, **Drizzle ORM**, dan **MySQL**.

---

## Tentang Aplikasi

Aplikasi ini menyediakan layanan backend API dengan alur autentikasi berbasis session token UUID:
1. **Registrasi User** — Mendaftarkan akun baru dengan validasi input, normalisasi email, dan hashing password menggunakan algoritma **bcrypt**.
2. **Login User** — Memverifikasi kredensial email & password, lalu membuat token session UUID baru yang disimpan ke tabel `sessions`.
3. **Get Current User** — Mengambil profil user yang sedang login berdasarkan header `Authorization: Bearer <token>` tanpa mengekspos password.
4. **Logout User** — Menghapus session token aktif dari tabel `sessions` sehingga token tidak dapat digunakan kembali.
5. **Health Check** — Memantau status server dan konektivitas ke database MySQL.

---

## Technology Stack & Library

### Stack Utama
- **Runtime & Package Manager & Test Runner:** [Bun](https://bun.sh/) (TypeScript native, built-in `.env` loader, `Bun.password`, `bun test`)
- **Bahasa:** TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`)
- **Web Framework:** [ElysiaJS](https://elysiajs.com/)
- **ORM & Migration Tool:** [Drizzle ORM](https://orm.drizzle.team/) & Drizzle Kit
- **Database:** MySQL

### Daftar Library (`package.json`)
- **Dependencies (Runtime):**
  - `elysia` (`^1.4.32`) — HTTP server, routing, plugin modular, dan validasi schema (`t.Object`, `t.String`).
  - `@elysiajs/swagger` (`^1.3.1`) — Dokumentasi API interaktif berbasis Swagger UI & OpenAPI JSON.
  - `drizzle-orm` (`^0.45.4`) — Query builder & ORM type-safe untuk MySQL.
  - `mysql2` (`^3.26.7`) — Driver koneksi & connection pool MySQL untuk Drizzle ORM.
- **Dev Dependencies:**
  - `drizzle-kit` (`^0.31.11`) — CLI untuk generate SQL migration, menjalankan migrasi, push schema, dan Drizzle Studio.
  - `@types/bun` (`^1.4.5`) — Definisi tipe TypeScript untuk runtime API Bun.
  - `typescript` (`^7.0.2`) — Type-checker (`tsc --noEmit`).
- **API Bawaan Bun / Web Standard yang Digunakan:**
  - `Bun.password.hash(..., { algorithm: "bcrypt", cost: 10 })` & `Bun.password.verify(...)` — Hashing dan verifikasi password bcrypt tanpa library native tambahan.
  - `crypto.randomUUID()` — Pembuatan UUID v4 untuk session token.

---

## Arsitektur & Struktur Project

Project ini menerapkan pemisahan tanggung jawab berlapis (**Layered Architecture**):

1. **Routes Layer (`src/routes/`)**
   - Bertanggung jawab atas definisi endpoint HTTP, parsing header (`Authorization`), validasi request body menggunakan schema Elysia (`t.Object`), pemetaan error domain ke HTTP status code (`400`, `401`, dll.), serta format JSON response.
   - **Aturan:** Tidak melakukan query Drizzle secara langsung di file route.
2. **Services Layer (`src/services/`)**
   - Berisi seluruh logic bisnis aplikasi (normalisasi input, validasi aturan bisnis, hashing/verifikasi password, pembuatan/penghapusan session, dan query database via Drizzle).
   - Melempar custom error class yang eksplisit (`EmailAlreadyExistsError`, `InvalidCredentialsError`, `UnauthorizedError`, `UserValidationError`).
3. **Database Layer (`src/db/`)**
   - Mengelola connection pool `mysql2`, instance `db` Drizzle ORM, helper pengecekan koneksi, dan definisi skema tabel beserta tipe TypeScript (`$inferSelect`, `$inferInsert`).

### Konvensi Penamaan File
- **Routes:** `<domain>-route.ts` (contoh: `src/routes/user-route.ts`)
- **Services:** `<domain>-service.ts` (contoh: `src/services/user-service.ts`)
- **Tests:** `*.test.ts` di dalam folder `test/` (contoh: `test/api.test.ts`, helper di `test/test-helper.ts`)
- **Import lokal TypeScript:** Menggunakan ekstensi `.ts` secara eksplisit (sesuai konfigurasi `allowImportingTsExtensions: true` di `tsconfig.json`).

### Struktur Folder
```text
.
├── drizzle/                        # File migrasi SQL & metadata snapshot Drizzle
│   ├── 0000_flashy_proudstar.sql   # Migrasi awal tabel examples
│   ├── 0001_large_sentinels.sql    # Migrasi tabel users
│   ├── 0002_bizarre_stryfe.sql     # Migrasi tabel sessions + FK ke users
│   └── meta/
├── src/
│   ├── db/
│   │   ├── index.ts                # Pool mysql2, instance Drizzle db, & checkDatabaseConnection()
│   │   └── schema.ts               # Definisi tabel examples, users, & sessions
│   ├── routes/
│   │   └── user-route.ts           # Plugin route ElysiaJS (/api/users*)
│   ├── services/
│   │   └── user-service.ts         # Logic bisnis register, login, current user, & logout
│   └── index.ts                    # Entry point app ElysiaJS (GET /, GET /health, mount userRoute)
├── test/
│   ├── api.test.ts                 # Suite integration/unit test untuk seluruh API
│   └── test-helper.ts              # Helper resetDatabase() & request/fixture test
├── .env.example                    # Template environment variable
├── .gitignore                      # Daftar file/folder yang diabaikan Git
├── drizzle.config.ts               # Konfigurasi Drizzle Kit (dialect: mysql)
├── package.json                    # Metadata, dependency, dan script project
├── tsconfig.json                   # Konfigurasi TypeScript ketat untuk src/ & test/
└── README.md                       # Dokumentasi project
```

> Catatan: `src/index.ts` mengekspor `app` dan hanya memanggil `app.listen(port)` ketika dijalankan langsung (`if (import.meta.main)`), sehingga file test dapat mengimpor `app` dan memanggil `app.handle(...)` tanpa mem-bind port server.

---

## Skema Database

Skema didefinisikan di `src/db/schema.ts` untuk database MySQL:

### 1. Tabel `users`
| Kolom | Tipe MySQL | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY`, `AUTO_INCREMENT`, `NOT NULL` | ID unik user |
| `name` | `VARCHAR(255)` | `NOT NULL` | Nama user (maksimal 255 karakter) |
| `email` | `VARCHAR(255)` | `NOT NULL`, `UNIQUE` | Email user (disimpan lowercase, maks. 255 karakter) |
| `password` | `VARCHAR(255)` | `NOT NULL` | Hash password bcrypt |
| `created_at` | `TIMESTAMP` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Waktu registrasi user |

### 2. Tabel `sessions`
| Kolom | Tipe MySQL | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `INT` | `PRIMARY KEY`, `AUTO_INCREMENT`, `NOT NULL` | ID unik session |
| `token` | `VARCHAR(255)` | `NOT NULL`, `UNIQUE` | Token session UUID |
| `user_id` | `INT` | `NOT NULL`, `FOREIGN KEY -> users(id)` (`ON DELETE CASCADE`) | Pemilik session |
| `created_at` | `TIMESTAMP` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Waktu pembuatan session |

### 3. Tabel `examples`
| Kolom | Tipe MySQL | Constraint | Keterangan |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` (`BIGINT UNSIGNED`) | `PRIMARY KEY`, `AUTO_INCREMENT` | Tabel placeholder inisialisasi Drizzle |
| `name` | `VARCHAR(255)` | `NOT NULL` | Nama contoh |
| `created_at` | `TIMESTAMP` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | Waktu pembuatan record |

---

## Dokumentasi API

Base URL default: `http://localhost:3000`

### Dokumentasi Interaktif (Swagger / OpenAPI)
Saat server berjalan, Anda dapat melihat dan menguji seluruh endpoint langsung dari browser melalui:
- **Swagger UI:** `http://localhost:3000/swagger`
- **OpenAPI JSON:** `http://localhost:3000/swagger/json`

Untuk menguji endpoint terproteksi (`GET /api/users/current` dan `DELETE /api/users/logout`) di Swagger UI:
1. Jalankan `POST /api/users` lalu `POST /api/users/login` untuk mendapatkan UUID token.
2. Klik tombol **Authorize** di bagian atas Swagger UI dan masukkan token pada skema `bearerAuth`.
3. Jalankan **Try it out** pada endpoint yang diinginkan.

### 1. Root Check — `GET /`
Mengecek apakah server aktif.

**Response `200 OK`:**
```json
{
  "status": "ok",
  "message": "Bun + ElysiaJS + Drizzle + MySQL starter is running"
}
```

### 2. Health Check — `GET /health`
Mengecek status server dan koneksi database MySQL (`SELECT 1`).

**Response `200 OK` (MySQL terhubung):**
```json
{
  "status": "ok",
  "database": "connected"
}
```

**Response `503 Service Unavailable` (MySQL terputus):**
```json
{
  "status": "degraded",
  "database": "disconnected"
}
```

### 3. Registrasi User — `POST /api/users`
Mendaftarkan user baru.

**Request Body:**
```json
{
  "name": "Eko",
  "email": "eko@localhost",
  "password": "rahasia"
}
```
> Validasi: `name` (1–255 karakter), `email` (1–255 karakter, format `^[^\s@]+@[^\s@]+$` sehingga mendukung domain lokal seperti `@localhost`), `password` (minimal 1 karakter).

**Response `201 Created`:**
```json
{
  "data": "OK"
}
```

**Response `400 Bad Request`:**
```json
{
  "error": "Email sudah terdaftar"
}
```
atau jika validasi input / JSON gagal:
```json
{
  "error": "Request body tidak valid"
}
```

### 4. Login User — `POST /api/users/login`
Memverifikasi email dan password, lalu mengembalikan session token UUID.

**Request Body:**
```json
{
  "email": "eko@localhost",
  "password": "rahasia"
}
```

**Response `200 OK`:**
```json
{
  "data": "550e8400-e29b-41d4-a716-446655440000"
}
```

**Response `401 Unauthorized` (email tidak ditemukan atau password salah):**
```json
{
  "error": "Email atau password salah"
}
```

**Response `400 Bad Request` (format body tidak valid):**
```json
{
  "error": "Request body tidak valid"
}
```

### 5. Get Current User — `GET /api/users/current`
Mengambil data profil user yang sedang login berdasarkan token session.

**Request Headers:**
```http
Authorization: Bearer <token>
```

**Response `200 OK`:**
```json
{
  "id": 1,
  "name": "Eko",
  "email": "eko@localhost",
  "created_at": "2026-12-16T10:00:00.000Z"
}
```

**Response `401 Unauthorized` (tanpa header, format bukan `Bearer <token>`, atau token tidak ditemukan):**
```json
{
  "error": "Unauthorized"
}
```

### 6. Logout User — `DELETE /api/users/logout`
Menghapus session token aktif dari database sehingga tidak bisa digunakan lagi.

**Request Headers:**
```http
Authorization: Bearer <token>
```

**Response `200 OK`:**
```json
{
  "data": "OK"
}
```

**Response `401 Unauthorized` (tanpa header, format bukan `Bearer <token>`, atau token tidak ditemukan / sudah di-logout):**
```json
{
  "error": "Unauthorized"
}
```

---

## Cara Setup Project

### Prasyarat
- [Bun](https://bun.sh/) v1.x atau lebih baru
- Server **MySQL** aktif (misalnya melalui Laragon, MySQL Community Server, atau Docker)

### Langkah Setup
1. **Install dependency:**
   ```bash
   bun install
   ```

2. **Buat database MySQL:**
   Pastikan server MySQL sudah berjalan di port `3306`, lalu buat database baru:
   ```sql
   CREATE DATABASE belajar_vibe_coding;
   ```
   *(Atau via CLI: `mysql -u root -e "CREATE DATABASE belajar_vibe_coding;"`)*

3. **Konfigurasi environment variable:**
   Salin `.env.example` menjadi `.env`:
   ```bash
   cp .env.example .env
   ```
   Sesuaikan isi `.env` dengan kredensial MySQL Anda (contoh untuk Laragon default tanpa password):
   ```env
   PORT=3000
   DATABASE_URL=mysql://root:@localhost:3306/belajar_vibe_coding
   ```

4. **Jalankan migrasi database:**
   ```bash
   bun run db:migrate
   ```

---

## Cara Menjalankan Aplikasi

- **Mode development (hot-reload / watch):**
  ```bash
  bun run dev
  ```
- **Mode production:**
  ```bash
  bun run start
  ```
- **Type-check TypeScript:**
  ```bash
  bun run typecheck
  ```
- **Script Drizzle ORM lainnya:**
  - `bun run db:generate` — Membuat file migrasi SQL baru dari perubahan `src/db/schema.ts`
  - `bun run db:migrate` — Menerapkan migrasi dari folder `drizzle/` ke MySQL
  - `bun run db:push` — Sinkronisasi langsung perubahan schema ke MySQL
  - `bun run db:studio` — Membuka GUI Drizzle Studio

Server berjalan di `http://localhost:3000` (atau sesuai `PORT` pada `.env`).

---

## Cara Test Aplikasi

Project ini menggunakan **`bun test`** dengan suite pengujian di `test/api.test.ts` (21 skenario yang mencakup seluruh endpoint: root, health check, registrasi, login, get current user, dan logout).

1. Pastikan server **MySQL** lokal aktif dan migrasi sudah dijalankan (`bun run db:migrate`).
2. Jalankan test:
   ```bash
   bun test
   ```
   *(atau `bun run test`)*

> **Catatan Penting:** Setiap skenario test menjalankan `resetDatabase()` pada hook `beforeEach` dan `afterAll` yang **menghapus seluruh isi tabel `sessions` dan `users`** agar hasil pengujian konsisten. Jangan arahkan `DATABASE_URL` ke database production saat menjalankan `bun test`.
