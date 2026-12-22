'use client';

import { useFetch } from '@/components/shared/kp';
import type { UmpanResponse } from '@/lib/bedah-taktik/umpan-server';

/** titik dasar tiap posisi di lapangan 400 × 620 (menyerang ke atas) */
const TITIK: Record<string, [number, number]> = {
  G: [200, 560], CD: [200, 500], 'CD-L': [125, 495], 'CD-R': [275, 495], LB: [50, 455], RB: [350, 455],
  LWB: [50, 400], RWB: [350, 400], DM: [200, 390], CM: [200, 315], 'CM-L': [120, 315], 'CM-R': [280, 315],
  LM: [50, 305], RM: [350, 305], AM: [200, 225], 'AM-L': [110, 225], 'AM-R': [290, 225],
  LW: [55, 170], RW: [345, 170], LF: [125, 110], RF: [275, 110], F: [200, 95], 'CF-L': [140, 100], 'CF-R': [260, 100],
};
const pendek = (n: string) => n.trim().split(/\s+/).slice(-1)[0];

/** geser pemain yang berposisi sama supaya lingkarannya tidak menumpuk */
function susun(players: UmpanResponse['players']) {
  const at = new Map<string, [number, number]>();
  for (const p of players) {
    const [bx, by] = TITIK[p.pos] ?? [200, 315];
    let spot: [number, number] = [bx, by];
    for (let i = 0; i < 24; i++) {
      const x = bx + [0, 72, -72][i % 3];
      const y = by + [0, 55, -55, 110, -110, 165, -165, 220][Math.floor(i / 3)];
      if (x < 35 || x > 365 || y < 40 || y > 570) continue;
      if ([...at.values()].every(([a, b]) => Math.hypot(a - x, b - y) >= 62)) {
        spot = [x, y];
        break;
      }
    }
    at.set(p.name, spot);
  }
  return at;
}

export default function JaringanUmpan() {
  const { data: d, loading, error } = useFetch<UmpanResponse>('/api/statistik/umpan');
  if (loading) return <div className="bt-empty">Memuat jaringan umpan…</div>;
  if (error || !d || !d.matches) return <div className="bt-empty">Data umpan belum bisa dimuat dari ESPN. Coba muat ulang beberapa saat lagi.</div>;
  if (!d.pairs.length) return <div className="bt-empty">Belum ada umpan kunci yang tercatat musim ini.</div>;

  const at = susun(d.players);
  const max = d.pairs[0].xg || 1;

  return (
    <div className="as-wrap">
      <figure>
        <svg className="as-pitch" viewBox="0 0 400 620" role="img" aria-label="Jaringan umpan kunci Juventus">
          <rect width="400" height="620" className="as-grass" />
          <g className="as-line">
            <rect x="1" y="1" width="398" height="618" />
            <path d="M1 310H399 M82 1V97H318V1 M146 1V32H254V1 M82 619V523H318V619 M146 619V588H254V619" />
            <circle cx="200" cy="310" r="54" />
          </g>
          {d.pairs.map((p) => {
            const [x1, y1] = at.get(p.dari)!;
            const [x2, y2] = at.get(p.ke)!;
            return <line key={`${p.dari}>${p.ke}`} x1={x1} y1={y1} x2={x2} y2={y2} className="ju-line" strokeWidth={2 + (p.xg / max) * 8} />;
          })}
          {d.players.map((p) => {
            const [x, y] = at.get(p.name)!;
            return (
              <g key={p.name}>
                <circle cx={x} cy={y} r="21" className="ju-node" />
                <text x={x} y={y + 40} className="ju-name">{pendek(p.name)}</text>
              </g>
            );
          })}
        </svg>
        <figcaption>Garis = umpan kunci ke penembak; makin tebal = makin besar xG yang tercipta.</figcaption>
      </figure>

      <div className="as-side">
        <h3 className="bt-h3">Kombinasi paling berbahaya</h3>
        <ul className="ju-list">
          {d.pairs.map((p) => (
            <li key={`${p.dari}>${p.ke}`}>
              <span>{pendek(p.dari)} → {pendek(p.ke)}</span>
              <i><u style={{ width: `${(p.xg / max) * 100}%` }} /></i>
              <b>{p.n}× · {p.xg.toFixed(2).replace('.', ',')}</b>
            </li>
          ))}
        </ul>
        <p className="as-note">
          jumlah peluang · xG. Diperkirakan dari komentar laga ESPN ({d.matches} dari {d.total} laga).
        </p>
      </div>
    </div>
  );
}
