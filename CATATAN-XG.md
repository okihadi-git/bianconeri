# Tab xG (Statistik) — catatan pemasangan

Salin folder `app`, `components`, `lib` ke repo (timpa). Jalur sudah mengikuti struktur rapi.

## Baru (5 file)
- `lib/statistik/xg.ts` — logika murni: baca peta tembakan FotMob, ringkasan, skala grafik
- `lib/statistik/xg-server.ts` — gabung laga selesai (ESPN) dengan detail FotMob
- `app/api/statistik/xg/route.ts` — `GET /api/statistik/xg`
- `components/statistik/XgTab.tsx` — tampilan tab
- `components/statistik/xg.css` — gayanya (file terpisah, `stathub.css` tidak disentuh)

## Diubah (1 file): `app/statistik/page.tsx`
Hanya dua perubahan kecil. Kalau halamanmu sudah berbeda dari yang saya kirim sebelumnya, tambahkan tangan saja:
1. Di bawah `import '@/components/statistik/stathub.css';` tambahkan
   `import XgTab from '@/components/statistik/XgTab';`
2. Di badan tab, tepat setelah `{tab === 'kartu' && <KartuTab d={d} />}` tambahkan
   `{tab === 'xg' && <XgTab leagues={leagues} />}`
   dan di kondisi penanda "belum tersedia" tambahkan `&& tab !== 'xg'`.

## Syarat
Memakai `lib/analisa/fotmob.ts` (`fotmobDetails`) dari kiriman Analisa sebelumnya, serta `lib/core/{juve,squad,types,wib}.ts`.

## Sumber data dan bedanya dengan referensi
- xG = jumlah `expectedGoals` semua tembakan di peta tembakan FotMob (adu penalti dan gol bunuh diri tidak dihitung). Referensi memakai angka "xG kebobolan" kiper di ESPN; proyek ini sudah memakai FotMob untuk xG (Pola laga, Kiper), jadi tab ini ikut agar angkanya konsisten.
- Bila peta tembakan tidak ada, dipakai angka "Expected goals (xG)" di statistik tim FotMob (tanpa kolom tembakan dan pemain).
- Kolom "Pemain xG tertinggi" = pemain dengan jumlah xG terbesar di laga itu, bukan "penembak terbanyak" seperti di referensi.
- Filter kompetisi di atas tab ikut dipakai (Semua / Liga / UCL / ...).
- "Gol vs xG" sampai ±2 dianggap "sesuai kualitas peluang" (`DIFF_TOLERANCE` di `xg.ts`).
