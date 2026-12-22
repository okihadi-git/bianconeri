'use client';

import { useFetch } from '@/components/shared/kp';
import type { SeranganResponse } from '@/lib/bedah-taktik/serangan-server';

const NAMA = { kiri: 'Kiri', tengah: 'Tengah', kanan: 'Kanan' } as const;
const X = [70, 200, 330];

export default function ArahSerangan() {
  const { data: d, loading, error } = useFetch<SeranganResponse>('/api/statistik/serangan');
  if (loading) return <div className="bt-empty">Memuat arah serangan…</div>;
  if (error || !d || !d.matches) return <div className="bt-empty">Data tembakan belum bisa dimuat dari ESPN. Coba muat ulang beberapa saat lagi.</div>;

  const sum = (k: 'tembakan' | 'xg' | 'umpan') => d.rows.reduce((n, r) => n + r[k], 0);
  const [allShots, allXg, allPass] = [sum('tembakan'), sum('xg'), sum('umpan')];
  const pct = (v: number, t: number) => (t ? Math.round((v / t) * 100) : 0);
  const top = d.rows.reduce((a, b) => (b.xg > a.xg ? b : a));

  return (
    <div className="as-wrap">
      <figure>
        <svg className="as-pitch" viewBox="0 0 400 620" role="img" aria-label={d.rows.map((r) => `${NAMA[r.sisi]} ${pct(r.xg, allXg)}%`).join(', ')}>
          <rect width="400" height="620" className="as-grass" />
          <g className="as-line">
            <rect x="1" y="1" width="398" height="618" />
            <path d="M1 310H399 M82 1V97H318V1 M146 1V32H254V1 M82 619V523H318V619 M146 619V588H254V619" />
            <circle cx="200" cy="310" r="54" />
          </g>
          {d.rows.map((r, i) => {
            const share = allXg ? r.xg / allXg : 0;
            const x = X[i];
            const tip = 500 - 420 * Math.max(0.2, share); // panjang panah mengikuti porsi xG
            return (
              <g key={r.sisi}>
                <path className={r === top ? 'as-arrow top' : 'as-arrow'} d={`M${x - 30} 520V${tip + 58}H${x - 52}L${x} ${tip}L${x + 52} ${tip + 58}H${x + 30}V520Z`} />
                <text x={x} y="588" className="as-pct">{pct(r.xg, allXg)}%</text>
              </g>
            );
          })}
        </svg>
        <figcaption>Persentase = porsi xG dari tembakan di sisi itu (dilihat dari arah serangan Juventus).</figcaption>
      </figure>

      <div className="as-side">
        <h3 className="bt-h3">Rincian per sisi</h3>
        <div className="as-scroll">
          <table className="as-table">
            <thead>
              <tr><th>Sisi</th><th>Tembakan</th><th>xG</th><th>Gol</th><th>Umpan kunci</th></tr>
            </thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.sisi} className={r === top ? 'top' : undefined}>
                  <td>{NAMA[r.sisi]}</td>
                  <td>{r.tembakan}<small>({pct(r.tembakan, allShots)}%)</small></td>
                  <td>{r.xg.toFixed(2).replace('.', ',')}</td>
                  <td>{r.gol}</td>
                  <td>{r.umpan}<small>({pct(r.umpan, allPass)}%)</small></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Juventus paling berbahaya lewat <b>{NAMA[top.sisi].toLowerCase()}</b>.</p>
        <p className="as-note">
          Umpan kunci = umpan sebelum tembakan, dikelompokkan menurut posisi pemberi umpan. Sisi tembakan dan xG diperkirakan dari komentar laga ESPN ({d.matches} dari {d.total} laga).
        </p>
      </div>
    </div>
  );
}
