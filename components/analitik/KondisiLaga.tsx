'use client';

import { useFetch } from '@/components/shared/kp';

interface Kartu { label: string; n: number; w: number; s: number; k: number; poin: number | null; gol: number | null; bobol: number | null; xgFor: number | null; xgAgainst: number | null }

const f = (v: number | null, d = 1) => (v == null ? '–' : v.toFixed(d).replace('.', ','));
const ARC = 'M14 90 A76 76 0 0 1 166 90';

/** Statistik → Analitik → 07 Kondisi laga. */
export default function KondisiLaga() {
  const { data: d, loading, error } = useFetch<{ total: number; cards: Kartu[] }>('/api/analitik/kondisi');

  return (
    <section className="kl">
      <header className="kl-head">
        <span>07</span>
        <h2>KONDISI LAGA</h2>
        <small>Kandang/tandang, lawan, jam kick-off</small>
      </header>

      {loading ? <p className="kl-msg">Memuat kondisi laga…</p> : null}
      {!loading && (error || !d || !d.total) ? <p className="kl-msg">Data belum bisa dimuat. Coba muat ulang beberapa saat lagi.</p> : null}

      {!loading && d && d.total ? (
        <>
          <div className="kl-grid">
            {d.cards.map((c) => (
              <article key={c.label} className="kl-card">
                <h3>{c.label}</h3>
                <small>{c.n} laga · {c.w}M {c.s}S {c.k}K</small>
                <svg viewBox="0 0 180 112" role="img" aria-label={`${f(c.poin, 2)} poin per laga`}>
                  <path d={ARC} className="kl-track" />
                  {c.poin ? <path d={ARC} className="kl-val" pathLength={3} strokeDasharray={`${c.poin} 3`} /> : null}
                  <text x="90" y="72" className="kl-num">{f(c.poin, 2)}</text>
                  <text x="90" y="108" className="kl-unit">poin/laga</text>
                </svg>
                <dl>
                  <div><dt>Gol</dt><dd>{f(c.gol)} <small>per laga</small></dd></div>
                  <div><dt>Kebobolan</dt><dd>{f(c.bobol)}</dd></div>
                  <div><dt>xG</dt><dd>{f(c.xgFor, 2)} : {f(c.xgAgainst, 2)}</dd></div>
                </dl>
              </article>
            ))}
          </div>
          <p className="kl-note">Klub besar = Inter, Milan, Napoli, Roma, Atalanta. Jam kick-off dalam WIB. Hanya laga resmi.</p>
        </>
      ) : null}
    </section>
  );
}
