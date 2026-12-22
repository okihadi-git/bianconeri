'use client';

import type { ReactNode } from 'react';
import ArahSerangan from '@/components/bedah-taktik/ArahSerangan';
import Formasi from '@/components/bedah-taktik/Formasi';
import JaringanUmpan from '@/components/bedah-taktik/JaringanUmpan';
import Pertahanan from '@/components/bedah-taktik/Pertahanan';
import Pressing from '@/components/bedah-taktik/Pressing';
import PreviewLawan from '@/components/bedah-taktik/PreviewLawan';
import RutinitasBolaMati from '@/components/bedah-taktik/RutinitasBolaMati';
import { useFetch } from '@/components/shared/kp';
import type { TaktikResponse } from '@/lib/bedah-taktik/taktik-server';
import './taktik.css';

const SECTIONS = [
  { key: 'ringkasan', icon: '📝', label: 'Ringkasan taktik' },
  { key: 'formasi', icon: '🧩', label: 'Formasi & XI' },
  { key: 'serangan', icon: '↗️', label: 'Arah serangan' },
  { key: 'umpan', icon: '⚛️', label: 'Jaringan umpan kunci' },
  { key: 'pertahanan', icon: '🛡️', label: 'Pertahanan' },
  { key: 'pressing', icon: '⚡', label: 'Pressing' },
  { key: 'bolamati', icon: '🚩', label: 'Rutinitas bola mati' },
  { key: 'lawan', icon: '🔍', label: 'Preview taktik lawan' },
] as const;

/** "teks **tebal** teks" → node React */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <span key={i}>{part}</span>))}
    </>
  );
}

const ISI: Record<(typeof SECTIONS)[number]['key'], { sub: string; View: () => ReactNode }> = {
  ringkasan: { sub: 'Dibuat otomatis dari data musim ini', View: Ringkasan },
  formasi: { sub: 'Bentuk tim yang paling sering', View: Formasi },
  serangan: { sub: 'Kiri, tengah, atau kanan', View: ArahSerangan },
  umpan: { sub: 'Siapa mengumpan ke siapa', View: JaringanUmpan },
  pertahanan: { sub: 'Dari mana lawan menembak & kapan kebobolan', View: Pertahanan },
  pressing: { sub: 'Pelanggaran dan sepak pojok per laga', View: Pressing },
  bolamati: { sub: 'Pengambil dan target', View: RutinitasBolaMati },
  lawan: { sub: 'Lawan Serie A berikutnya', View: PreviewLawan },
};

function Ringkasan() {
  const res = useFetch<TaktikResponse>('/api/statistik/taktik');
  const d = res.data;
  if (res.loading) return <div className="bt-empty">Memuat ringkasan taktik… (pertama kali bisa beberapa detik)</div>;
  if (res.error || !d) return <div className="bt-empty">Data taktik belum bisa dimuat. Coba muat ulang beberapa saat lagi.</div>;
  if (!d.ringkasan.length) return <div className="bt-empty">{d.warnings[0] ?? 'Belum ada data.'}</div>;
  return (
    <>
      <ol className="bt-list">
        {d.ringkasan.map((t, i) => (
          <li key={i}>
            <em>{i + 1}</em>
            <p>
              <Rich text={t} />
            </p>
          </li>
        ))}
      </ol>
      <p className="bt-note">
        Sumber: ESPN, {d.matches} laga selesai.
        {d.warnings.map((w) => ` ${w}`).join('')}
      </p>
    </>
  );
}

/** Statistik → Bedah Taktik. Semua bagian tampil berurutan dalam satu halaman; tombol di atas melompat ke bagiannya. */
export default function BedahTaktik() {
  return (
    <div className="bt">
      <nav className="bt-nav" aria-label="Bagian bedah taktik">
        {SECTIONS.map((s) => (
          <a key={s.key} href={`#${s.key}`} className="bt-chip">
            <span aria-hidden>{s.icon}</span>
            {s.label}
          </a>
        ))}
      </nav>

      {SECTIONS.map((s) => {
        const { sub, View } = ISI[s.key];
        return (
          <section key={s.key} id={s.key} className="bt-card">
            <header className="bt-head">
              <span className="bt-ico" aria-hidden>
                {s.icon}
              </span>
              <h2>{s.label}</h2>
              <small>{sub}</small>
            </header>
            <View />
          </section>
        );
      })}
    </div>
  );
}
