# Tab Bola mati (Statistik) — catatan pemasangan

Salin folder `app`, `components`, `lib` ke repo (timpa).

## Baru (5 file)
- `lib/statistik/bola-mati.ts` — logika murni: baca tembakan bola mati dari peta tembakan FotMob, ringkasan per jenis dan per pemain
- `lib/statistik/bola-mati-server.ts` — gabung laga selesai (ESPN) dengan detail FotMob (`fotmobDetails`)
- `app/api/statistik/bola-mati/route.ts` — `GET /api/statistik/bola-mati`
- `components/statistik/BolaMatiTab.tsx` — tampilan tab (ikut filter kompetisi di atas tab)
- `components/statistik/bola-mati.css`

## Diubah (1 file): `app/statistik/page.tsx`
Tiga baris saja, tambahkan tangan bila halamanmu sudah berbeda:
1. `import BolaMatiTab from '@/components/statistik/BolaMatiTab';`
2. setelah `{tab === 'xg' && ...}` tambahkan `{tab === 'bola' && <BolaMatiTab leagues={leagues} />}`
3. di kondisi penanda "belum tersedia" tambahkan `&& tab !== 'bola'`

## Isi tab
Kartu: gol, xG, tepat sasaran, kebobolan bola mati. Tabel per jenis (pojok, bebas langsung, bola mati lain, penalti) untuk Juventus dan lawan. Tabel penembak per pemain.

## Batas data
- FotMob tidak mencatat penendang sepak pojok maupun pengumpan, jadi hanya penembak yang ditampilkan.
- Adu penalti dan gol bunuh diri tidak dihitung. Tembakan tanpa nama pemain hanya masuk total.
- Tab ini tidak mengulang jenis gol dicetak/kebobolan; itu ada di Analitik → Bola mati.
- Bergantung pada FotMob yang tidak resmi (sama dengan tab xG). Bila diblokir, tab menampilkan pesan kosong, bukan angka karangan.
- Sudah diuji logikanya dengan data contoh; belum dijalankan di app karena sumber data tidak bisa diakses dari sini.
