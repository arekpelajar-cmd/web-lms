# Hasil Audit Performa EduSpace

Tanggal audit: 28 November 2026

Laporan ini mendiagnosis penyebab lambatnya loading, TTFB, dan navigasi antarhalaman pada proyek LMS EduSpace. Audit dilakukan dalam mode read-only dan tidak mengubah implementasi aplikasi.

## 1. Tabel Akar Masalah

| Peringkat Dampak | Kategori Masalah | File & Baris Kode | Penjelasan Teknis Kenapa Bikin Lemot |
|---|---|---|---|
| **Tinggi** | Autentikasi berulang lintas lapisan | [`middleware.ts`](../middleware.ts:20), [`lib/supabase/middleware.ts`](../lib/supabase/middleware.ts:34), [`lib/auth.ts`](../lib/auth.ts:7), [`app/layout.tsx`](../app/layout.tsx:27) | Middleware memanggil `auth.getUser()` dan kueri profil; root layout memanggil `getCurrentProfile()` lagi. Walaupun `getCurrentProfile()` di-cache dengan React `cache`, cache tidak menghilangkan validasi Auth pada middleware, sehingga request tetap memiliki sedikitnya dua siklus autentikasi. |
| **Tinggi** | Query waterfall pada sidebar/layout siswa | [`app/student/layout.tsx`](../app/student/layout.tsx:13), [`app/student/layout.tsx`](../app/student/layout.tsx:22) | Kueri enrollment dijalankan terlebih dahulu. Baru setelah hasilnya tersedia, kueri modul dijalankan. Kedua kueri tidak bergantung satu sama lain untuk kebutuhan utama sidebar dan seharusnya dapat diparalelkan atau digabungkan. |
| **Tinggi** | Over-fetching konten rich-text pada dashboard | [`app/student/page.tsx`](../app/student/page.tsx:63), [`app/student/page.tsx`](../app/student/page.tsx:75), [`app/student/student-modules.tsx`](../app/student/student-modules.tsx:250) | Dashboard meminta `materials.content` beserta nested data materi. Dashboard hanya menggunakan judul, urutan, video, completion, dan status unlock; isi rich-text besar tidak diperlukan. Ini dapat memperbesar payload database dan waktu serialisasi secara signifikan. |
| **Tinggi** | Waterfall pada halaman materi | [`app/student/materi/[id]/page.tsx`](../app/student/materi/%5Bid%5D/page.tsx:27), [`app/student/materi/[id]/page.tsx`](../app/student/materi/%5Bid%5D/page.tsx:35) | RPC `can_access_material` dan query materi dijalankan berurutan, padahal keduanya tidak saling bergantung. Satu round-trip Supabase tambahan ditambahkan sebelum halaman dapat dirender. |
| **Sedang** | Waterfall pada halaman detail kuis | [`app/student/kuis/[id]/page.tsx`](../app/student/kuis/%5Bid%5D/page.tsx:35), [`app/student/kuis/[id]/page.tsx`](../app/student/kuis/%5Bid%5D/page.tsx:87), [`app/student/kuis/[id]/page.tsx`](../app/student/kuis/%5Bid%5D/page.tsx:254) | Query detail kuis, riwayat percobaan, dan soal dijalankan berurutan. Riwayat percobaan dapat diambil paralel dengan detail kuis, sedangkan soal tidak perlu diambil jika kuis belum dibuka atau sudah mencapai batas percobaan. |
| **Sedang** | Banyak kueri dashboard walau sudah diparalelkan | [`app/student/page.tsx`](../app/student/page.tsx:50) | Setelah enrollment, ada delapan query paralel—modul, completion, kuis, progress, attempts, tugas, submissions, dan extensions. Secara agregat ini baik untuk latency, tetapi tetap merupakan satu batch database yang berat dan dapat diganti oleh beberapa RPC/view khusus dashboard. |
| **Sedang** | Chatbot berat dimuat langsung pada layout siswa | [`app/student/layout.tsx`](../app/student/layout.tsx:49), [`components/student/chatbot-widget.tsx`](../components/student/chatbot-widget.tsx:3) | `ChatbotWidget` selalu diimpor dan dirender untuk siswa yang memiliki kelas. Komponen ini membawa `ai`, `@ai-sdk/react`, `react-markdown`, dan beberapa icon, sehingga menambah bundle awal setiap navigasi `/student/*`. |
| **Sedang** | Materi mengimpor komponen viewer/media sebagai client bundle | [`app/student/materi/[id]/material-reader.tsx`](../app/student/materi/%5Bid%5D/material-reader.tsx:9), [`app/student/materi/[id]/material-reader.tsx`](../app/student/materi/%5Bid%5D/material-reader.tsx:13), [`app/student/materi/[id]/material-reader.tsx`](../app/student/materi/%5Bid%5D/material-reader.tsx:18) | `TipTapViewer`, `VideoEmbed`, `AudioPlayer`, dan `SimulationEmbed` diimpor statis dalam satu client component. Komponen yang tidak digunakan pada materi tertentu tetap berpotensi ikut dibundle. |
| **Sedang** | KaTeX CSS global | [`app/layout.tsx`](../app/layout.tsx:6) | CSS KaTeX dimuat pada root layout untuk semua role dan halaman. Dampaknya kecil-menengah tetapi tidak perlu pada dashboard atau halaman non-materi. |
| **Sedang** | Query `select('*')` pada tugas siswa | [`app/student/tugas/page.tsx`](../app/student/tugas/page.tsx:76), [`app/student/tugas/page.tsx`](../app/student/tugas/page.tsx:80), [`app/student/tugas/[id]/page.tsx`](../app/student/tugas/%5Bid%5D/page.tsx:63) | Penggunaan `select('*')` berpotensi menarik kolom dan payload yang tidak diperlukan. Efeknya lebih rendah daripada rich-text dashboard, tetapi tetap layak dipersempit. |
| **Sedang** | Tidak ada `loading.tsx` untuk Pra-Kelas dan beberapa rute siswa | [`app/student/pra-kelas`](../app/student/pra-kelas), [`app/student/tugas`](../app/student/tugas) | Rute Pra-Kelas dan Tugas tidak memiliki loading fallback. Pengunjung tidak melihat shell halaman sampai seluruh server data selesai dan dapat mengalami blank screen pada koneksi lambat. |
| **Sedang** | Konfigurasi bundle Next belum dioptimalkan | [`next.config.ts`](../next.config.ts:1), [`package.json`](../package.json:38) | Tidak ada `optimizePackageImports` untuk Lucide atau library berat; tidak ada strategi dynamic/loading khusus untuk bundle interaktif. Pada Next dev, kompilasi on-demand dapat memperbesar kesan lambat dibanding Vercel produksi. |
| **Rendah** | `<Suspense>` dashboard tidak melindungi query berat | [`app/student/page.tsx`](../app/student/page.tsx:379) | Semua query dashboard dijalankan dan await sebelum komponen dikembalikan. Suspense hanya membungkus client component sinkron, bukan query server atau stream independen, sehingga fallback tersebut tidak mengurangi TTFB/navigasi. |
| **Rendah** | Tidak ditemukan strategi cache eksplisit | [`next.config.ts`](../next.config.ts:1), [`lib/supabase/server.ts`](../lib/supabase/server.ts:7) | Tidak ada `force-dynamic`, `revalidate = 0`, atau cache manual. Penggunaan `cookies()` dari Supabase secara umum membuat rendering bersifat request-dependent/dynamic dan tidak ada cache Next yang dimanfaatkan. |

Tidak ditemukan pemanggilan Supabase di dalam loop `.map()` atau `for`; kemungkinan besar belum ada **N+1 database loop** pada rute `/student`.

## 2. Analisis Alur Request

### `/student`

1. Browser meminta `/student`.
2. Middleware memanggil `supabase.auth.getUser()` ke Supabase Auth.
3. Middleware kueri tabel `profiles.role`.
4. Root layout memanggil `getCurrentProfile()`:
   - `auth.getUser()` lagi;
   - kueri profil dengan seluruh field tema/avatar.
5. Student layout memanggil `requireRole()`; hasil profil berasal dari React cache dan tidak mengulang query Auth/profil jika cache aktif.
6. Layout kueri enrollment secara terpisah.
7. Jika enrollment ditemukan, layout kueri modul untuk sidebar secara terpisah.
8. Dashboard memanggil `requireRole()`; kemungkinan sudah terisi oleh cache pada siklus request yang sama.
9. Dashboard kueri enrollment kelas.
10. Setelah enrollment selesai, delapan kueri dijalankan paralel.

**Perkiraan operasi Supabase pada pembukaan awal:** sekitar 13–14 round-trip/operasi, terdiri dari:

- 2 panggilan Auth `getUser()`;
- 2 kueri profil;
- 2 kueri sequential layout;
- 1 kueri enrollment dashboard;
- 8 kueri paralel dashboard.

### `/student/kuis`

1. Middleware dan root layout melakukan siklus Auth/profil yang sama.
2. Student layout melakukan enrollment dan modul sidebar secara sequential.
3. Halaman daftar kuis kueri enrollment.
4. Tiga kueri dijalankan paralel:
   - kuis;
   - percobaan milik siswa;
   - progress siswa.

Pada `/student/kuis/[id]`, ada tambahan query detail kuis, kemudian percobaan, kemudian soal. Kueri detail dan percobaan seharusnya dapat diparalelkan. Tanpa cache lintas request, navigasi antarhalaman mengulang layout sidebar dan validasi profil.

### `/student/materi/[id]`

1. Middleware dan root layout memvalidasi autentikasi.
2. Layout siswa mengambil enrollment dan modul sidebar.
3. RPC akses materi dijalankan.
4. Query detail materi dijalankan.
5. Setelah data materi tersedia, sibling materials dan completions dijalankan paralel.

Urutan RPC dan query detail dapat diparalelkan, menghasilkan penghematan satu round-trip material.

## 3. Rencana Optimasi Terurut

1. **Gabungkan validasi middleware dan profiling**
   - Hindari pembacaan profil penuh di root layout.
   - Cache profile dengan request context atau set role di token/session claims.
   - Pastikan middleware hanya menjalankan `getUser()` sekali.

2. **Hapus `content` dari query dashboard**
   - Query modul/materi dashboard hanya mengambil metadata: `id`, `title`, `order_index`, `video_url`, dan status completion.
   - Ambil rich-text hanya pada halaman detail materi.

3. **Paralelkan atau gabungkan kueri layout**
   - Gabungkan enrollment dan mapel dalam satu query nested atau RPC.
   - Gunakan satu query sidebar dengan hubungan enrollment/class/modules.

4. **Gabungkan delapan query dashboard**
   - Buat RPC atau view database yang mengembalikan ringkasan dashboard dalam satu response:
     class, modules, materials, completions, quizzes, attempts, progress, dan assignments.
   - Ini akan mengurangi overhead jaringan Supabase sekaligus parsing sisi server.

5. **Perbaiki waterfall halaman materi dan kuis**
   - Jalankan RPC akses materi dan detail materi dengan `Promise.all`.
   - Pada kuis, ambil detail kuis dan percobaan siswa paralel.
   - Ambil soal hanya setelah kuis benar-benar dapat dibuka.

6. **Lazy-load chatbot dan komponen opsional**
   - Gunakan `next/dynamic` untuk chatbot.
   - Lazy-load video, audio, dan simulation pada materi.
   - Pertimbangkan dynamic import untuk viewer atau modal berat.

7. **Tambahkan loading state pada seluruh segmen siswa**
   - Tambahkan `loading.tsx` untuk `/student/pra-kelas` dan `/student/tugas`.
   - Gunakan streaming dengan `<Suspense>` yang benar-benar membungkus boundary query/server async.

8. **Sesuaikan bundle Next**
   - Tambahkan `experimental.optimizePackageImports` untuk `lucide-react`.
   - Pindahkan CSS/import KaTeX ke rute materi.
   - Audit bundle produksi dengan `ANALYZE=true` atau `next build`.

9. **Persempit seluruh `select('*')`**
   - Khususnya submission dan assignment extension siswa.
   - Pilih hanya kolom yang benar-benar dibaca UI.

10. **Pisahkan dampak development dan produksi**
   - Bandingkan cold-start `next dev` dan navigasi produksi Vercel.
   - Jika lambat hanya pada route pertama `next dev`, penyebab utama adalah kompilasi on-demand dan bundling.
   - Jika TTFB tetap lambat di Vercel, hambatan utamanya adalah auth/query waterfall dan over-fetching database.
