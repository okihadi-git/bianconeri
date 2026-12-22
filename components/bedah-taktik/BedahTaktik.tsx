'use client';

import { useState } from 'react';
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

/** Statistik → Bedah Taktik. Yang sudah ada isinya: "Ringkasan taktik", "Formasi & XI", "Arah serangan", "Jaringan umpan kunci", "Pertahanan", "Pressing", "Rutinitas bola mati", dan "Preview taktik lawan". */
export default function BedahTaktik() {
  const [sec, setSec] = useState<(typeof SECTIONS)[number]['key']>('ringkasan');
  const res = useFetch<TaktikResponse>(sec === 'ringkasan' ? '/api/statistik/taktik' : null);
  const cur = SECTIONS.find((s) => s.key === sec)!;
  const d = res.data;

  return (
    <div className="bt">
      <nav className="bt-nav" aria-label="Bagian bedah taktik">
        {SECTIONS.map((s) => (
          <button key={s.key} type="button" className={`bt-chip${sec === s.key ? ' on' : ''}`} aria-current={sec === s.key ? 'true' : undefined} onClick={() => setSec(s.key)}>
            <span aria-hidden>{s.icon}</span>
            {s.label}
          </button>
        ))}
      </nav>

      <section className="bt-card">
        <header className="bt-head">
          <span className="bt-ico" aria-hidden>
            {cur.icon}
          </span>
          <h2>{cur.label}</h2>
          {sec === 'ringkasan' ? <small>Dibuat otomatis dari data musim ini</small> : null}
          {sec === 'formasi' ? <small>Bentuk tim yang paling sering</small> : null}
          {sec === 'serangan' ? <small>Kiri, tengah, atau kanan</small> : null}
          {sec === 'umpan' ? <small>Siapa mengumpan ke siapa</small> : null}
          {sec === 'pertahanan' ? <small>Dari mana lawan menembak &amp; kapan kebobolan</small> : null}
          {sec === 'pressing' ? <small>Pelanggaran dan sepak pojok per laga</small> : null}
          {sec === 'bolamati' ? <small>Pengambil dan target</small> : null}
          {sec === 'lawan' ? <small>Lawan Serie A berikutnya</small> : null}
        </header>

        {sec === 'formasi' ? <Formasi /> : null}
        {sec === 'serangan' ? <ArahSerangan /> : null}
        {sec === 'umpan' ? <JaringanUmpan /> : null}
        {sec === 'pertahanan' ? <Pertahanan /> : null}
        {sec === 'pressing' ? <Pressing /> : null}
        {sec === 'bolamati' ? <RutinitasBolaMati /> : null}
        {sec === 'lawan' ? <PreviewLawan /> : null}
        {sec !== 'ringkasan' && sec !== 'formasi' && sec !== 'serangan' && sec !== 'umpan' && sec !== 'pressing' && sec !== 'pertahanan' && sec !== 'bolamati' && sec !== 'lawan' ? <div className="bt-empty">Bagian ini belum tersedia.</div> : null}
        {sec === 'ringkasan' && res.loading ? <div className="bt-empty">Memuat ringkasan taktik… (pertama kali bisa beberapa detik)</div> : null}
        {sec === 'ringkasan' && !res.loading && (res.error || !d) ? <div className="bt-empty">Data taktik belum bisa dimuat. Coba muat ulang beberapa saat lagi.</div> : null}
        {sec === 'ringkasan' && d && !res.loading ? (
          d.ringkasan.length ? (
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
          ) : (
            <div className="bt-empty">{d.warnings[0] ?? 'Belum ada data.'}</div>
          )
        ) : null}
      </section>
    </div>
  );
}
