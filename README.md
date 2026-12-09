# 🤖 7A Intelligence (7AI) - WhatsApp Bot Asisten Kelas Multi-Grup

**7A Intelligence (7AI)** adalah bot WhatsApp asisten kelas pintar, modular, dan interaktif yang dibangun menggunakan library modern `@whiskeysockets/baileys` (Node.js ESM).

> **📜 Hak Cipta & Lisensi:**  
> **© 2026 Ahmad Ilham Kurniawan, KaProject Labs, Mugaru.DEV-404-NEW**  
> Dirilis di bawah lisensi **GNU General Public License v3.0 (GPL-3.0)**.

---

## 👑 Konfigurasi Administrator & Akun Login

- 👑 **Root Admin (Developer 7A):**
  - **Nomor WhatsApp:** `+62 823-4206-7571`
  - **Nomor GoPay / DANA:** `0823-4206-7571` (a.n. Root Admin 7AI)
  - **Username:** `admin` (atau `root`)
  - **Password:** `Ilham2013`
  - **Role:** `root_admin` (Limit AI Unlimited ∞ & Full Control)
  - Login via Japri: `!login admin Ilham2013`

- 🛡️ **Operational Admin (Co-Admin):**
  - **Nomor WhatsApp:** `+62 821-4385-6964`
  - **Username:** `opmin`
  - **Password:** `Vicha2013`
  - **Role:** `operational_admin` (Limit AI Unlimited ∞ & Kelola Approval/VIP)
  - Login via Japri: `!login opmin Vicha2013`

---

## 🌟 Daftar Fitur & Perintah Lengkap

### 🤖 1. Fitur AI Chat (`gpt-oss-20b`)
- `!ai <pertanyaan>` : Tanya materi pelajaran, PR, dan rangkuman sekolah (Didukung model `gpt-oss-20b` dengan load-balancer otomatis).

### 🎨 2. Media & Sticker Maker
- `!sticker` / `!s` : Buat stiker WhatsApp langsung dari gambar (kirim gambar dengan caption `!sticker` atau balas gambar dengan `!sticker`).

### 🎮 3. Mini-Game & Hiburan Interaktif
- `!kuis` : Kuis akademik pengetahuan umum SMP (+10 Poin).
- `!tebakkata` : Game tebak kata dengan petunjuk huruf (+10 Poin).
- `!tebakangka` : Mini-game tebak angka rahasia 1-100 dengan bantuan "Terlalu BESAR!" atau "Terlalu KECIL!" (+15 Poin).
- `!jawab <jawaban>` : Menjawab permainan aktif.
- `!nyerah` : Menyerah dan lihat kunci jawaban.
- `!top` / `!leaderboard` : Papan peringkat 10 siswa berpoin tertinggi (dihitung murni dari skor kemenangan mini-game).
- `!gombal [@user]` : Mengirimkan kata gombalan lucu dan menghibur khas pelajar.
- `!tod` / `!truth` / `!dare` : Permainan Truth or Dare seru untuk chat grup.
- `!catur <mulai/gabung/board/langkah>` : Permainan catur interaktif 2 pemain berbasis teks dengan bidak unicode (`!catur e2 e4`).

### 📚 4. Informasi & Akademik Kelas (Bebas Limit & Tanpa Template Palsu)
- `!jadwal` : Jadwal mata pelajaran kelas (bersih tanpa template palsu).
- `!tugas` : Daftar PR dan tugas aktif kelas.
- `!kas` : Transparansi laporan uang kas kelas.
- `!hitung <rumus>` : Kalkulator hitung matematika instan (contoh: `!hitung (25 * 4) + 150/3`).
- `!absen <hadir/sakit/izin>` : Mengisi absensi harian siswa.
- `!cekabsen` : Rekapitulasi absensi siswa hari ini.
- `!motivasi` : Kutipan inspiratif penyemangat belajar.

### 🛡️ 5. Fitur Keamanan & Multi-Grup
- **Anti-Spam:** Mencegah spam pesan dan perintah secara otomatis dengan pembatasan frekuensi dan cooldown.
- **Multi-Group Support:**
  - `!setgroup` : Daftarkan grup tempat command diketik (bisa lebih dari satu grup).
  - `!listgroup` : Melihat semua grup yang terdaftar.
  - `!delgroup` : Menghapus pendaftaran grup.
  - `!tagall <pesan>` : Mention seluruh anggota grup (Officer & Admin).
  - `!broadcast <pesan>` : Siaran pengumuman massal serentak ke **seluruh grup yang terdaftar** (dengan persetujuan admin).

### ⚙️ 6. Panel Admin dengan Nomor WhatsApp
- `!setrole <nomor_wa> <role>` : Atur role siswa langsung pakai nomor WA (contoh: `!setrole 082143856964 officer`).
- `!setvip <nomor_wa> <hari>` : Aktifkan VIP Fast-Track langsung pakai nomor WA (contoh: `!setvip 082342067571 2`).
- `!banned <nomor_wa>` : Blokir user via nomor WA.
- `!unban <nomor_wa>` : Buka blokir user via nomor WA.
- `!addpoint <nomor_wa> <jml>` : Tambah poin manual via nomor WA.
- `!resetlimit` : Reset limit harian manual.
- `!resetabsen` : Reset data absensi harian.
- `!acc <id>` / `!reject <id>` : Setujui broadcast siswa ke seluruh grup.

---

## 🚀 Cara Menjalankan Bot

Gunakan Bun 1.4+ dan Node.js 20+ (Baileys 7). Install dependensi dan jalankan bot:

```powershell
bun install
bun run start
```

Scan QR code yang muncul di terminal menggunakan aplikasi WhatsApp di HP Anda (**Perangkat Tertaut**).

### Dashboard Vue

Jalankan `bun run website`, lalu buka `http://localhost:5173`. Dashboard membaca status bot dari API lokal pada port 3000.

### Menjaga proses dengan PM2

PM2 sudah termasuk sebagai dependensi proyek. Jalankan `bun run pm2:start`; PM2 akan memulai ulang proses jika bot berhenti. Gunakan `bun run pm2:stop` untuk menghentikannya.
