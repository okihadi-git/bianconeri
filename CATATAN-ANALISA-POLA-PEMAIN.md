# Analisa: tab Pola laga dan Pemain — catatan pemasangan

Salin folder `components`, `lib` ke repo (timpa). Tidak ada route baru.

## Baru (5 file)
- `lib/analisa/pola-ui.ts` — ringkasan Pola laga (murni): peta waktu gol, situasi skor, kandang/tandang, level lawan
- `lib/analisa/pemain-ui.ts` — form pemain (murni): rating 5 laga terakhir vs rata-rata, G+A/90, sorotan
- `components/analisa/Pola.tsx`
- `components/analisa/Pemain.tsx`
- `components/analisa/pola.css` — dipakai kedua tab (tidak menyentuh `analisa.css`)

## Diubah (1 file): `components/analisa/Analisa.tsx`
Kalau sudah berbeda dari kiriman sebelumnya, tambahkan tangan:
1. `import Pemain from '@/components/analisa/Pemain';` dan `import Pola from '@/components/analisa/Pola';`
2. sebelum cabang `tab === 'kiper'` tambahkan
   `tab === 'pola' ? (<Pola />) : tab === 'pemain' ? (<Pemain />) :`

## Sumber data (tanpa server baru)
- **Pola laga** memakai `/api/analisa/pola` yang sudah ada (ESPN: menit gol, skor, klasemen; FotMob: xG, opsional).
- **Pemain** memakai `/api/juventus/stats` yang sudah dipakai halaman Statistik (rating estimasi per laga, menit, gol, assist).

## Batas data
- Pola laga: peta waktu gol dan situasi skor hanya memakai laga yang menit golnya cocok dengan skor akhir; jumlahnya ditulis di catatan tab. Level lawan memakai peringkat Serie A saat ini, hanya laga liga.
- Pemain: rating adalah estimasi dari statistik ESPN, bukan resmi. Pemain dengan kurang dari 4 laga berating tidak ditampilkan. Tren kosong bila belum ada laga sebelum jendela 5 laga.
- Peringkat UEFA masih belum dipasang (file `peringkat.ts` dan `http.ts` tidak ada di zip).
- Logika murni sudah diuji dengan data contoh; tampilan belum dijalankan di app.
