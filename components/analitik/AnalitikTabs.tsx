'use client';

import { useEffect } from 'react';
import Kreator from '@/components/analitik/Kreator';
import Penyelesaian from '@/components/analitik/Penyelesaian';
import SituasiSkor from '@/components/analitik/SituasiSkor';
import Pengganti from '@/components/analitik/Pengganti';
import BolaMati from '@/components/analitik/BolaMati';
import Penguasaan from '@/components/analitik/Penguasaan';
import KondisiLaga from '@/components/analitik/KondisiLaga';
import RekorBeruntun from '@/components/analitik/RekorBeruntun';
import JadwalPadat from '@/components/analitik/JadwalPadat';
import MusimIniVsLalu from '@/components/analitik/MusimIniVsLalu';
import ProfilSkuad from '@/components/analitik/ProfilSkuad';
import './analitik.css';

/** Section di halaman Statistik → Analitik. Satu entri per section; tambah section baru cukup menambah satu baris di sini. */
const SECTIONS = [
  { id: 'peluang-diciptakan', num: '01', label: 'Peluang Diciptakan', View: Kreator },
  { id: 'penyelesaian', num: '02', label: 'Penyelesaian', View: Penyelesaian },
  { id: 'situasi-skor', num: '03', label: 'Situasi Skor', View: SituasiSkor },
  { id: 'pemain-pengganti', num: '04', label: 'Pemain Pengganti', View: Pengganti },
  { id: 'bola-mati', num: '05', label: 'Bola Mati', View: BolaMati },
  { id: 'penguasaan-bola', num: '06', label: 'Penguasaan Bola', View: Penguasaan },
  { id: 'kondisi-laga', num: '07', label: 'Kondisi Laga', View: KondisiLaga },
  { id: 'rekor-beruntun', num: '08', label: 'Rekor Beruntun', View: RekorBeruntun },
  { id: 'jadwal-padat', num: '09', label: 'Jadwal Padat', View: JadwalPadat },
  { id: 'musim-ini-vs-lalu', num: '10', label: 'Musim Ini vs Lalu', View: MusimIniVsLalu },
  { id: 'profil-skuad', num: '11', label: 'Profil Skuad', View: ProfilSkuad },
] as const;

export default function AnalitikTabs() {
  // Tautan langsung, mis. /statistik/analitik#penyelesaian
  useEffect(() => {
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <>
      <nav className="an-tabs" aria-label="Bagian analitik">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="an-tab">
            <span>{s.num}</span>
            {s.label}
          </a>
        ))}
      </nav>
      {SECTIONS.map(({ id, View }) => (
        <div key={id} id={id} className="an-section">
          <View />
        </div>
      ))}
    </>
  );
}
