'use client';

import { useState } from 'react';
import Face from '@/components/shared/Face';
import { useFetch } from '@/components/shared/kp';
import type { KreatorResponse } from '@/lib/analitik/kreator';
import './analitik.css';

const dec = (n: number) => n.toFixed(2).replace('.', ',');
const eurM = (v: number) => `€${(v / 1e6).toFixed(1).replace('.', ',')} jt`;
const eurK = (v: number) => `€${Math.round(v / 1000).toLocaleString('id-ID')} rb`;
const COLORS: Record<string, string> = {
  'Umpan biasa': '#9aa0b4', 'Umpan silang': '#f6a3c4', 'Sepak pojok': '#2fbf71', 'Umpan terobosan': '#ffc72c',
  'Bola mati': '#4f7cff', 'Umpan sundulan': '#9b8cff', 'Serangan balik': '#ff8a3d',
};

/** Statistik → Analitik → 01 Peluang diciptakan (10 kreator teratas Juventus). */
export default function Kreator() {
  const [comp, setComp] = useState('all');
  const res = useFetch<KreatorResponse>(`/api/analitik/kreator?comp=${encodeURIComponent(comp)}`);
  const d = res.data;

  return (
    <section className="kr">
      <header className="kr-head">
        <span className="kr-num">01</span>
        <h2>PELUANG DICIPTAKAN</h2>
        <small>Siapa kreator utama Juventus</small>
      </header>

      {d && d.competitions.length > 1 ? (
        <div className="kr-pills" role="tablist" aria-label="Kompetisi">
          {[{ id: 'all', name: 'Semua' }, ...d.competitions].map((c) => (
            <button key={c.id} type="button" role="tab" aria-selected={comp === c.id} className={`kr-pill${comp === c.id ? ' on' : ''}`} onClick={() => setComp(c.id)}>
              {c.name}
            </button>
          ))}
        </div>
      ) : null}

      {res.loading ? <div className="kr-empty">Memuat peluang diciptakan… (pertama kali bisa beberapa detik)</div> : null}
      {!res.loading && (res.error || !d) ? <div className="kr-empty">Data belum bisa dimuat. Coba muat ulang beberapa saat lagi.</div> : null}

      {d && !res.loading ? (
        d.top.length === 0 ? (
          <div className="kr-empty">{d.warnings[0] ?? 'Belum ada data.'}</div>
        ) : (
          <>
            <div className="kr-cards">
              <div className="kr-card hero">
                <small>KREATOR UTAMA (xA)</small>
                <b>{d.cards.xa?.name.split(' ').slice(-1)[0] ?? '–'}</b>
                <span>{d.cards.xa ? `${dec(d.cards.xa.xa)} xA · ${d.cards.xa.chances} peluang` : 'xA tidak tersedia'}</span>
              </div>
              <div className="kr-card">
                <small>PELUANG TERBANYAK</small>
                <b>{d.cards.chances?.name.split(' ').slice(-1)[0] ?? '–'}</b>
                <span>{d.cards.chances ? `${d.cards.chances.chances} umpan kunci` : '–'}</span>
              </div>
              <div className="kr-card">
                <small>PELUANG EMAS DICIPTAKAN</small>
                <b>{d.cards.big?.name.split(' ').slice(-1)[0] ?? '–'}</b>
                <span>{d.cards.big ? `${d.cards.big.big} peluang xG ≥ 0,30` : 'belum ada'}</span>
              </div>
              <div className="kr-card">
                <small>TOTAL UMPAN KUNCI</small>
                <b>{d.cards.total.chances}</b>
                <span>
                  semua pemain · {d.cards.total.matches} laga
                </span>
              </div>
            </div>

            <div className="kr-grid">
              <div>
                <h3>Peringkat kreator</h3>
                <ol className="kr-list">
                  {d.top.map((p, i) => {
                    const max = d.rankedBy === 'xa' ? d.top[0].xa : d.top[0].chances;
                    const v = d.rankedBy === 'xa' ? p.xa : p.chances;
                    return (
                      <li key={p.id} className="kr-row">
                        <span className="kr-rank">{i + 1}</span>
                        <Face src={p.photo} name={p.name} size={40} />
                        <div className="kr-mid">
                          <b>{p.name}</b>
                          <div style={{ display: 'flex', width: 90, height: 6, borderRadius: 3, overflow: 'hidden' }}>
                            {Object.entries(p.types).map(([k, v]) => (
                              <span key={k} title={`${k}: ${v}`} style={{ flex: v, background: COLORS[k] }} />
                            ))}
                          </div>
                          <div className="kr-bar">
                            <i style={{ width: `${max ? Math.max(3, (v / max) * 100) : 0}%` }} />
                          </div>
                          {p.salary ? (
                            <small>
                              Gaji {eurM(p.salary)}/thn{p.chances ? ` · ≈ ${eurK(p.salary / p.chances)} per peluang` : ''}
                            </small>
                          ) : null}
                        </div>
                        <div className="kr-nums">
                          <b>{p.chances}</b> <em>peluang</em>
                          <span>
                            {dec(p.xa)} <em>xA</em> · {p.assists} <em>assist</em>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div>
                <h3>Cara peluang tercipta</h3>
                {d.ways.length ? (
                  <div className="kr-donutwrap">
                    <div
                      className="kr-donut"
                      style={{
                        background: `conic-gradient(${d.ways
                          .map((w, i, a) => {
                            const from = a.slice(0, i).reduce((s, x) => s + x.count, 0) / d.waysTotal;
                            const to = from + w.count / d.waysTotal;
                            return `${COLORS[w.key]} ${from * 100}% ${to * 100}%`;
                          })
                          .join(',')})`,
                      }}
                    >
                      <div>
                        <b>{d.waysTotal}</b>
                        <span>umpan kunci</span>
                      </div>
                    </div>
                    <ul className="kr-legend">
                      {d.ways.map((w) => (
                        <li key={w.key}>
                          <i style={{ background: COLORS[w.key] }} />
                          {w.label}
                          <b>{w.pct}%</b>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="kr-empty small">Data umpan kunci tidak tersedia.</div>
                )}
              </div>
            </div>

            <p className="kr-note">
              Umpan kunci = umpan terakhir sebelum tembakan (&quot;Assisted by…&quot; di komentar ESPN), termasuk yang tidak jadi gol. xA = jumlah xG tembakan hasil umpan itu. xG per tembakan adalah estimasi dari lokasi tembakan, disetel ke xG tim ESPN bila ada{d.top.some((p) => p.salary) ? '; gaji dari database gaji' : ''}.
              {d.warnings.map((w) => ` ${w}`).join('')}
            </p>
          </>
        )
      ) : null}
    </section>
  );
}
