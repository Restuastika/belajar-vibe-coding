# Belajar Vibe Coding

Starter project backend menggunakan **Bun**, **ElysiaJS**, **Drizzle ORM**, dan **MySQL**.

## Prasyarat

- [Bun](https://bun.sh/) (v1.x atau lebih baru)
- Server **MySQL** yang aktif (untuk migrasi dan koneksi database)

## Setup Lokal

1. Install dependency:
   ```bash
   bun install
   ```

2. Salin template environment variable:
   ```bash
   cp .env.example .env
   ```
   Sesuaikan nilai `PORT` dan `DATABASE_URL` pada file `.env` sesuai konfigurasi MySQL Anda.

3. Jalankan server development:
   ```bash
   bun run dev
   ```
   Server default berjalan di `http://localhost:3000`.

## Script yang Tersedia

- `bun run dev` — Menjalankan server dalam mode watch (`--watch`)
- `bun run start` — Menjalankan server production
- `bun run typecheck` — Menjalankan pengecekan tipe TypeScript (`tsc --noEmit`)
- `bun run db:generate` — Membuat file migrasi Drizzle ke folder `drizzle/`
- `bun run db:migrate` — Menjalankan migrasi database ke MySQL
- `bun run db:push` — Mendorong perubahan schema langsung ke MySQL
- `bun run db:studio` — Membuka Drizzle Studio

## Endpoint Dasar

- `GET /` — Mengecek server aktif
- `GET /health` — Mengecek status server dan koneksi database MySQL

## Struktur Folder

```text
.
├── src/
│   ├── db/
│   │   ├── index.ts     # Pool MySQL & instance Drizzle ORM
│   │   └── schema.ts    # Definisi schema awal
│   └── index.ts         # Entry point & setup server ElysiaJS
├── drizzle.config.ts    # Konfigurasi Drizzle Kit
├── .env.example         # Template environment variable
├── package.json         # Dependency & script project
├── tsconfig.json        # Konfigurasi TypeScript
└── README.md            # Dokumentasi project
```
