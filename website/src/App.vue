<script setup lang="ts">
import { ref } from 'vue';

const menuOpen = ref(false);
const closeMenu = () => { menuOpen.value = false; };
</script>

<template>
  <div class="site-shell">
    <header class="topbar wrap">
      <a class="wordmark" href="#home" aria-label="7AI, ke beranda"><span class="mark">7<span>A</span></span><span class="wordmark-name">7A INTELLIGENCE<small>ASISTEN KELAS DI WHATSAPP</small></span></a>
      <button class="menu-toggle" type="button" :aria-expanded="menuOpen" aria-label="Buka navigasi" @click="menuOpen = !menuOpen">{{ menuOpen ? 'Tutup' : 'Menu' }}</button>
      <nav :class="{ open: menuOpen }" aria-label="Navigasi utama">
        <a href="#fitur" @click="closeMenu">Fitur</a><a href="#cara-kerja" @click="closeMenu">Cara kerja</a><a href="#mulai" @click="closeMenu">Mulai</a>
        <a class="nav-cta" href="#mulai" @click="closeMenu">Jalankan 7AI <span aria-hidden="true">↗</span></a>
      </nav>
    </header>

    <main>
      <section id="home" class="hero wrap">
        <div class="hero-copy">
          <p class="kicker"><span class="kicker-mark"></span> ASISTEN BELAJAR KELAS 7A</p>
          <h1>Teman belajar<br/><em>di WhatsApp.</em></h1>
          <p class="hero-lede">7AI adalah bot WhatsApp untuk membantu kegiatan kelas: tanya pelajaran, cek tugas dan jadwal, isi absensi, atau main kuis bersama.</p>
          <div class="hero-actions"><a class="button button-primary" href="#fitur">Kenali fiturnya <span aria-hidden="true">↓</span></a><a class="text-link" href="#cara-kerja">Cara kerjanya <span aria-hidden="true">↗</span></a></div>
          <p class="hero-note">Dibuat untuk keluarga besar Kelas 7A dan grup mitra.</p>
        </div>
        <div class="chat-scene" aria-label="Contoh percakapan dengan 7AI">
          <div class="orbit orbit-one"></div><div class="orbit orbit-two"></div>
          <div class="chat-card">
            <div class="chat-head"><span class="bot-avatar">7A</span><span class="chat-title"><strong>7A Intelligence</strong><small>asisten kelas</small></span><span class="chat-menu">•••</span></div>
            <div class="chat-body"><span class="date-pill">HARI INI</span>
              <div class="bubble incoming">Hai! Mau belajar apa hari ini?<small>09.14</small></div>
              <div class="bubble outgoing">!ai Kenapa pecahan 1/2 sama dengan 2/4?<small>09.15 <span class="ticks">✓✓</span></small></div>
              <div class="bubble incoming answer">Karena nilainya tetap sama saat pembilang dan penyebut dikali angka yang sama.<br/><br/>½ × 2/2 = ²⁄₄. Jadi, ½ dan ²⁄₄ mewakili bagian yang sama. 📘<small>09.15</small></div>
              <div class="chat-compose"><span>Pesan</span><b>＋</b></div>
            </div>
          </div>
          <div class="floating-tag"><span>✓</span> Bisa dipakai di grup kelas</div>
        </div>
        <div class="hero-stamp" aria-hidden="true">7A<br/>✳</div>
      </section>

      <section class="intro-band"><div class="wrap band-inner"><span class="section-index">01 / TENTANG 7AI</span><p>Satu bot untuk hal-hal kecil yang bikin kegiatan kelas <em>lebih teratur.</em></p><span class="band-scribble" aria-hidden="true">✳</span></div></section>

      <section id="fitur" class="features wrap section-pad">
        <div class="section-heading"><div><p class="kicker">YANG BISA DILAKUKAN</p><h2>Belajar dan urusan kelas,<br/><em>dalam satu chat.</em></h2></div><p class="heading-aside">Ketik perintah langsung di WhatsApp. Tidak perlu membuka aplikasi lain.</p></div>
        <div class="feature-grid">
          <article class="feature feature-ai"><div class="feature-top"><span class="feature-no">01</span><span class="feature-symbol">Aa</span></div><h3>Teman tanya pelajaran</h3><p>Tanyakan materi, minta penjelasan langkah demi langkah, atau minta rangkuman dengan <code>!ai</code>.</p><span class="feature-example">!ai Jelaskan rantai makanan</span></article>
          <article class="feature feature-school"><div class="feature-top"><span class="feature-no">02</span><span class="feature-symbol">▤</span></div><h3>Info kelas lebih mudah dicari</h3><p>Cek jadwal, tugas, kas, dan absensi langsung dari percakapan.</p><span class="feature-example">!jadwal &nbsp; !tugas &nbsp; !cekabsen</span></article>
          <article class="feature feature-play"><div class="feature-top"><span class="feature-no">03</span><span class="feature-symbol">✳</span></div><h3>Kuis dan permainan</h3><p>Main kuis, tebak kata, tebak angka, catur, UNO, atau Truth or Dare bareng teman.</p><span class="feature-example">!kuis &nbsp; !catur mulai</span></article>
          <article class="feature feature-group"><div class="feature-top"><span class="feature-no">04</span><span class="feature-symbol">↗</span></div><h3>Bantu kelola grup</h3><p>Admin dapat mengatur sambutan, moderasi tautan, pengingat, dan pengumuman grup.</p><span class="feature-example">Pengaturan oleh admin grup</span></article>
        </div>
      </section>

      <section class="quote-strip"><div class="wrap quote-inner"><span class="quote-mark">“</span><p>Bukan aplikasi belajar baru.<br/><strong>7AI hadir di tempat kelas sudah ngobrol.</strong></p><span class="quote-side">CHAT WHATSAPP<br/>·<br/>ASISTEN KELAS</span></div></section>

      <section id="cara-kerja" class="how wrap section-pad"><div class="how-copy"><p class="kicker">SEDERHANA UNTUK DIMULAI</p><h2>Hubungkan sekali.<br/><em>Lalu mulai chat.</em></h2><p>7AI berjalan di perangkat milik pengelola. Setelah akun WhatsApp ditautkan, anggota bisa menggunakan perintah di chat pribadi atau grup yang sudah didaftarkan.</p><a class="text-link" href="#mulai">Lihat langkah menjalankan <span aria-hidden="true">↓</span></a></div>
        <div class="steps"><article><span class="step-number">01</span><div><h3>Jalankan bot</h3><p>Pengelola memasang dependensi dan menjalankan 7AI di komputer atau server.</p></div></article><article><span class="step-number">02</span><div><h3>Tautkan WhatsApp</h3><p>Pindai QR sekali melalui menu Perangkat Tertaut di WhatsApp.</p></div></article><article><span class="step-number">03</span><div><h3>Ketik perintah</h3><p>Coba <code>!menu</code> di WhatsApp untuk melihat perintah yang tersedia.</p></div></article></div>
      </section>

      <section id="mulai" class="start-section"><div class="wrap start-inner"><div><p class="kicker">UNTUK PENGELOLA KELAS</p><h2>Siap mencoba<br/>7AI di kelasmu?</h2><p>Mulai dari kode sumber. Siapkan Node.js 20+ atau Bun 1.4+, lalu tautkan akun WhatsApp khusus bot.</p></div><div class="start-actions"><a class="button button-dark" href="https://github.com/KaProject-Labs/7ai" target="_blank" rel="noreferrer">Buka kode sumber <span aria-hidden="true">↗</span></a><div class="code-line"><code>bun install<br/>bun run start</code><span>JALANKAN DI TERMINAL</span></div></div></div></section>
    </main>

    <footer class="footer wrap"><a class="wordmark footer-brand" href="#home"><span class="mark">7<span>A</span></span><span class="wordmark-name">7A INTELLIGENCE<small>ASISTEN KELAS DI WHATSAPP</small></span></a><p>Asisten kelas interaktif untuk Kelas 7A.</p><a class="license-link" href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noreferrer">Perangkat lunak bebas · GPL-3.0 ↗</a></footer>
  </div>
</template>
