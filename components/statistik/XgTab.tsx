'use client';

import { useMemo } from 'react';
import { useFetch } from '@/components/shared/kp';
import { shortDate } from '@/lib/core/wib';
import { chartMax, summarize, type XgMatch, type XgResponse } from '@/lib/statistik/xg';
import './xg.css';

const dash = '–';
const dec = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? dash : n.toFixed(d).replace('.', ','));
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1).replace('.', ',')}`;

/** Batang xG per laga: Juventus (merah muda) dan lawan (abu-abu), laga paling awal di kiri. */
function Chart({ list }: { list: XgMatch[] }) {
  const max = chartMax(list);
  const colW = 56;
  const W = Math.max(560, list.length * colW + 44);
  const H = 260;
  const pad = { l: 36, r: 8, t: 10, b: 46 };
  const ph = H - pad.t - pad.b;
  const y = (v: number) => pad.t + ph - (v / max) * ph;
  const ticks = Array.from({ length: Math.round(max * 2) + 1 }, (_, i) => i / 2);
  const gx = (i: number) => pad.l + i * ((W - pad.l - pad.r) / list.length);
  const step = (W - pad.l - pad.r) / list.length;
  return (
    <div className="xg-chart-wrap">
      <svg className="xg-chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="xG Juventus dan lawan per laga">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
            <text className="axis" x={pad.l - 8} y={y(t) + 4} textAnchor="end">
              {dec(t, 1)}
            </text>
          </g>
        ))}
        {list.map((m, i) => {
          const cx = gx(i) + step / 2;
          const bw = Math.min(20, step * 0.34);
          return (
            <g key={m.id}>
              <title>{`${m.opp} ${m.gf}–${m.ga} · xG ${dec(m.xgFor, 2)} vs ${dec(m.xgAgainst, 2)}`}</title>
              <rect className="for" x={cx - bw - 1} y={y(m.xgFor)} width={bw} height={Math.max(1, pad.t + ph - y(m.xgFor))} rx="2" />
              <rect className="opp" x={cx + 1} y={y(m.xgAgainst)} width={bw} height={Math.max(1, pad.t + ph - y(m.xgAgainst))} rx="2" />
              <text className="abbr" x={cx} y={H - 26}>
                {m.oppAbbr}
              </text>
              <text className="score" x={cx} y={H - 8}>
                {m.gf}–{m.ga}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Isi tab "xG". `leagues` = slug kompetisi yang dipilih di baris filter halaman Statistik. */
export default function XgTab({ leagues }: { leagues: string[] }) {
  const res = useFetch<XgResponse>('/api/statistik/xg');
  const d = res.data;
  const list = useMemo(() => (d ? d.matches.filter((m) => leagues.length === 0 || leagues.includes(m.league)) : []), [d, leagues]);
  const s = useMemo(() => summarize(list), [list]);

  if (res.loading) return <div className="kp-card kp-empty">Menghitung xG dari peta tembakan semua laga… (pertama kali bisa beberapa detik)</div>;
  if (res.error || !d) return <div className="kp-card kp-empty">Data xG belum bisa dimuat. Coba muat ulang beberapa saat lagi.</div>;
  if (!d.matches.length) return <div className="kp-card kp-empty">{d.warnings[0] ?? 'Belum ada data xG musim ini.'}</div>;
  if (!list.length) return <div className="kp-card kp-empty">Tidak ada laga dengan data xG di kompetisi yang dipilih.</div>;

  const newest = [...list].reverse();
  return (
    <section className="kp-card sh-card">
      <header className="kp-card-head">
        <h2 className="kp-title">Expected goals (xG)</h2>
        <small className="kp-muted">Kualitas peluang Juventus dan lawan per laga</small>
      </header>

      <div className="tm-tiles">
        <div className="hero">
          <small>xG Juventus</small>
          <b>{dec(s.xgFor, 1)}</b>
          <span>
            {dec(s.perMatch, 2)} per laga · {s.n} laga
          </span>
        </div>
        <div>
          <small>Gol vs xG</small>
          <b>{signed(s.diff)}</b>
          <span>
            {s.goals} gol dari {dec(s.xgFor, 1)} xG · {s.verdict}
          </span>
        </div>
        <div>
          <small>xG kebobolan</small>
          <b>{dec(s.xgAgainst, 1)}</b>
          <span>
            {dec(s.perMatchAgainst, 2)} per laga · kebobolan {s.conceded}
          </span>
        </div>
        <div>
          <small>Unggul xG</small>
          <b>
            {s.ahead}/{s.n}
          </b>
          <span>laga dengan xG lebih tinggi dari lawan</span>
        </div>
      </div>

      <div className="xg-legend">
        <span>
          <i className="for" />
          xG Juventus
        </span>
        <span>
          <i className="opp" />
          xG lawan
        </span>
      </div>
      <Chart list={list} />

      <div className="sh-tablewrap">
        <table className="sh-table xg-table">
          <thead>
            <tr>
              <th className="l">Laga</th>
              <th>Skor</th>
              <th>xG</th>
              <th>xG lawan</th>
              <th>Tembakan</th>
              <th>Penguasaan</th>
              <th className="l">Pemain xG tertinggi</th>
            </tr>
          </thead>
          <tbody>
            {newest.map((m) => (
              <tr key={m.id}>
                <td className="l">
                  <b>{m.opp}</b>
                  <small>
                    {shortDate(m.iso)} · {m.competition} · {m.home ? 'kandang' : 'tandang'}
                  </small>
                </td>
                <td>
                  <b>
                    {m.gf}–{m.ga}
                  </b>
                </td>
                <td>{dec(m.xgFor, 2)}</td>
                <td>{dec(m.xgAgainst, 2)}</td>
                <td>
                  {m.shotsFor == null ? dash : `${m.shotsFor}–${m.shotsAgainst}`}
                  {m.onTargetFor != null && <small className="sub">tepat {m.onTargetFor}–{m.onTargetAgainst}</small>}
                </td>
                <td>{m.possession == null ? dash : `${Math.round(m.possession)}%`}</td>
                <td className="l who">
                  {m.top ? (
                    <>
                      {m.top.name}
                      <small>
                        {dec(m.top.xg, 2)} xG dari {m.top.shots} tembakan
                      </small>
                    </>
                  ) : (
                    dash
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="sh-foot">
        <b>xG (expected goals)</b> = peluang rata-rata sebuah tembakan menjadi gol, berdasarkan posisi dan jenis tembakan. xG dijumlahkan dari peta tembakan tiap laga di FotMob; adu penalti dan gol bunuh diri tidak dihitung, jadi angkanya bisa sedikit
        berbeda dari Understat atau penyedia lain. &quot;Gol vs xG&quot; sampai ±2 dianggap sesuai kualitas peluang. Diperbarui otomatis tiap laga selesai.
        {d.warnings.length > 0 && ` ${d.warnings.join(' ')}`}
      </p>
    </section>
  );
}
