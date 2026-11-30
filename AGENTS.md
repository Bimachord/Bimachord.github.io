# AGENTS.md

## What this is

Static GitHub Pages site (`https://bimachord.github.io`) — Indonesian-language guitar chord & lyrics site for Bima songs. Plain HTML + Tailwind (CDN) + vanilla JS. Repo root is the deployed site root.

- **No package.json, no build, no tests, no linter, no CI.** There is nothing to install or run.
- Preview by serving the repo root over HTTP (e.g. `npx serve .`). `file://` breaks: shared components are fetched from absolute paths like `/components/navbar.html`.
- Deploy = push to `master` (GitHub Pages serves the branch root directly).

## Layout

- `index.html` — home. `lagu/<slug>.html` — static song pages (self-contained templates). `lagu/index.html` — song list statis. Semua lagu memakai halaman statis (tidak ada render dinamis via API).
- `components/*.html` (navbar, footer, bottombar, lirik) are runtime-fetched fragments injected by `load*Komponen()` in the JS files. A page must contain the target placeholders (`#Navbar-komponen`, `#Footer-komponen`, `#BottomBar-komponen`, `#link-komponen`) or the fragment silently does nothing.
- **Two near-duplicate JS bundles — edits must go to both:**
  - `Js/scripts.js` — loaded by `index.html`, `tentang.html`, `buku-tamu.html`, `lagu/index.html`
  - `Js/script.js` — loaded by all `lagu/*.html`, `privacy.html`, `temrs.html`
  Shared logic (song-search `names` array, component loaders, logout) exists in both files; changing one only causes drift.
- Tailwind is the CDN Play build. Each page sets its own inline `tailwind.config` defining the custom color `bimachord-green`; a page missing that block loses all green styling. `@apply` in `Styles/styles.css` and plain `<style>` blocks is never processed by the CDN (only `<style type="text/tailwindcss">` would be) — write plain CSS instead of adding more `@apply`.
- Firebase (v8 compat, CDN) handles auth/comments; config is copy-pasted into `Js/comentar.js`, `login.html`, `register.html`, `buku-tamu.html`. Login state = localStorage key `login_token`.
- PWA: `manifest.json` + `sw.js`. Bump `CACHE_NAME` in `sw.js` when changing files it caches, or users keep stale copies.

## Song page conventions

- Chords must be markup, not plain text: `<span class="chord ..." onclick="showChordImage('C')">C</span>` inside the `<pre id="chordContainer">`. `transpose()` in `lagu/scrol.js` only rewrites `.chord` elements matching `/^([A-G][#b]?m?)(.*)$/`; bare-text chords won't transpose.
- Chord popup images live in `/assets/chord/` with a fixed set only (A, Am, Asharp, B, Bm, C, Cm, D, Dm, Dsharp, E, Em, F, G, Gsharp). Sharp chords are stored as `Asharp.jpg` but `showChordImage('A#')` requests `A#.jpg`, so sharps already 404 — don't rename assets without changing `lagu/scrol.js` too.
- To add a static song:
  1. Copy an existing `lagu/<slug>.html` as the template.
  2. Add the song to the `names` array in **both** `Js/scripts.js` and `Js/script.js`.
  3. Add a link in `lagu/index.html` (static list) and `components/lirik.html` (`#all-links`).
  4. Add a `<url>` entry to `sitemap.xml` (hand-maintained and currently already missing some songs).
- Jika lagu baru berasal dari backend/sumber lain, tetap buat halaman statis `lagu/<slug>.html` dan perbarui daftar statis (steps 2–4) agar tetap terindeks.

## Gotchas

- `temrs.html` is the terms page (sic). Footer links point at `/temrs.html` in `components/footer.html` and inline in `index.html` — don't rename the file without updating all references.
- UI text, meta descriptions, and code comments are in Indonesian — keep new ones in Indonesian.
- Paths are root-absolute (`/lagu/...`, `/icon/...`); the site is served at the domain root, not a subpath.
- Pages embed third-party ad scripts (Adsterra, revenuecpmgate, googlesyndication); they are intentional — leave them when refactoring.

## Status pemeliharaan 2026 (fase keamanan + bugfix selesai)

- **Firebase SDK wajib v8-compat** (`gstatic/firebasejs/8.6.1/firebase-app.js` + `firebase-auth.js`). Jangan pakai path v9 tanpa akhiran `-compat` (ES module → SyntaxError sebagai `<script>` biasa → `firebase` tidak terdefinisi). Semua halaman dengan tombol logout kini: app+auth 8.6.1 + blok `firebase.initializeApp(firebaseConfig)` (config publik, sama di semua halaman). `index.html` meng-init via `Js/comentar.js`.
- **Input user/API harus di-escape saat render.** Pola yang benar: bangun DOM via `createSafeElement`/`textContent`, atau escape lalu `innerHTML` (lihat `escapeHtml` di `buku-tamu.html`). Jangan inject `innerHTML` dengan text user/API mentah.
- **Logout disamakan**: `Js/script.js` `handleLogout()` kini juga menghapus `localStorage['login_token']` (selaras dengan `Js/scripts.js`). Perubahan ini dilakukan atas persetujuan "perbaiki semuanya".

## Status pemeliharaan 2026 (fase design/unifikasi tema selesai)

- **Palet situs kini dominan hijau + gelap.** Semua kelas Tailwind `blue-*` (CSS + class yang dibuat JS) sudah diganti `green-*`. Navbar semua halaman kini `bg-gray-900 border-b border-green-500/40` (dulu `bg-blue-600`). `login.html` dan `register.html` konversi ke kartu gelap Tailwind (register sudah TIDAK pakai Bootstrap sama sekali — jangan tambah `bootstrap.css/js` lagi; form ID tetap: `username`, `password`, `gender`, `phone`, `error-message`, `register-button`).
- `theme-color` diseragamkan `#1a1a1a` di semua halaman (dulu `#ffffff`).
- `Styles/styles.css` dan blok `<style>` inline `index.html` kini CSS murni (bukan `@apply` yang tak pernah diproses CDN). Bottom-navbar aktif = `text-green-400` (#4ade80), item = `#9ca3af`.
- `sw.js` `CACHE_NAME` = `bimachord-cache-v6`. Setiap ubah file yang di-cache, naikkan versi ini. SW memakai `skipWaiting()` + `clients.claim()` dan network-first untuk navigasi HTML agar update lebih cepat.

## Status pemeliharaan 2026 (fase SEO/audit fix selesai)

- **Canonical/H1/meta**: halaman indexable punya canonical self-referential; halaman lagu statis punya H1, description unik, OG/Twitter, dan JSON-LD (`MusicComposition` + `BreadcrumbList`). `pasapu-monca` dan `sodi-angi` canonical diperbaiki ke `/lagu/<slug>.html`.
- **API/dinamis dihapus**: `lagu/lirik.html` dihapus; fetch API `backend-bimachord.vercel.app` dihapus dari `Js/scripts.js`, `Js/script.js`, dan `lagu/index.html`. Situs pakai lagu statis saja.
- **login/register** diset `noindex,follow`. `404.html` diset `noindex,follow`.
- **sitemap.xml** dibersihkan: duplikat `/lagu/index.html` dihapus, login/register/404 tidak masuk, lastmod diperbarui. `robots.txt` diformat normal.
- **manifest.json**: `theme_color` diselaraskan `#1a1a1a`, entri icon 512 yang hilang dihapus. `browserconfig.xml` menunjuk `/icon/ms-icon-*.png`.
- **Cleanup**: `Google Chrome.lnk`, `lagu/layout.js` (dead, tidak ada markup `.gallery`), dan 15 `assets/kunci *.jpg` duplikat dihapus; referensi `layout.js` dihapus dari 14 halaman lagu.
- **Risiko sisa** (tidak bisa diubah tanpa keputusan arsitektur besar): (1) config Firebase publik di HTML (keamanan sebenarnya di Firebase Rules); (2) GH Pages tidak mendukung header kustom/CSP; (3) sharp chord image `A#` vs `Asharp.jpg` — jangan rename aset tanpa ubah `lagu/scrol.js`; (4) Tailwind Play CDN & script iklan pihak ketiga berdampak CWV — perlu pengukuran PSI/Lighthouse nyata.
