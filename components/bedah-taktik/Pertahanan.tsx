'use client';

import { useMemo } from 'react';
import { useFetch } from '@/components/shared/kp';
import type { PertahananResponse, TembakanLawan } from '@/lib/bedah-taktik/pertahanan-server';
import './taktik.css';

const dec = (n: number, d = 1) => n.toFixed(d).replace('.', ',');
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Separuh lapangan 68 × 52,5 m; gawang Juventus di atas, garis tengah di bawah.
const W = 68;
const HALF = 52.5;
const MID = W / 2;

const OUTCOME_LABEL: Record<TembakanLawan['outcome'], string> = { goal: 'Gol', saved: 'Tepat sasaran', blocked: 'Diblok', miss: 'Melenceng' };

function ShotMap({ shots }: { shots: TembakanLawan[] }) {
  const placed = useMemo(
    () =>
      shots
        .map((s) => ({ s, x: clamp(s.u, 0, W), y: clamp(s.d, 0, HALF), r: 0.9 + Math.sqrt(Math.max(0, s.xg)) * 3 }))
        // gol digambar paling akhir supaya kuningnya tidak tertutup; sisanya yang besar dulu
        .sort((a, b) => Number(a.s.outcome === 'goal') - Number(b.s.outcome === 'goal') || b.r - a.r),
    [shots]
  );

  return (
    <svg className="pt-pitch" viewBox="-1 -1 70 54.5" role="img" aria-label="Peta tembakan lawan ke gawang Juventus">
      <rect x="-1" y="-1" width="70" height="54.5" className="turf" />
      <g className="lines">
        <rect x="0" y="0" width={W} height={HALF} />
        <rect x={MID - 20.16} y="0" width="40.32" height="16.5" />
        <rect x={MID - 9.16} y="0" width="18.32" height="5.5" />
        <path d={`M ${MID - 7.31} 16.5 A 9.15 9.15 0 0 0 ${MID + 7.31} 16.5`} />
        <path d={`M ${MID - 9.15} ${HALF} A 9.15 9.15 0 0 1 ${MID + 9.15} ${HALF}`} />
        <circle className="dot" cx={MID} cy="11" r="0.4" />
      </g>
      {placed.map((p, i) => (
        <g key={i} className={`pt-shot ${p.s.outcome}`}>
          <title>{`${p.s.info} · ${OUTCOME_LABEL[p.s.outcome]} · ${dec(p.s.xg, 2)} xG`}</title>
          <circle cx={p.x} cy={p.y} r={p.r} />
        </g>
      ))}
    </svg>
  );
}

function Bars({ rows }: { rows: PertahananResponse['kebobolan'] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="pt-bars-wrap">
      <h3 className="bt-h3">Kebobolan per 15 menit</h3>
      <div className="pt-bars">
        {rows.map((r) => (
          <div key={r.label} className="pt-col" title={`${r.label}': ${r.n} kebobolan`}>
            <span className="pt-n">{r.n}</span>
            <i style={{ height: r.n ? `${Math.max(8, (r.n / max) * 100)}%` : '2px' }} />
          </div>
        ))}
      </div>
      <div className="pt-xlab">
        {rows.map((r) => (
          <span key={r.label}>{r.label.replace('–', '-')}</span>
        ))}
      </div>
    </div>
  );
}

/** Statistik → Bedah Taktik → Pertahanan: dari mana lawan menembak ke gawang Juventus dan kapan Juventus kebobolan. */
export default function Pertahanan() {
  const res = useFetch<PertahananResponse>('/api/statistik/pertahanan');
  const d = res.data;

  if (res.loading) return <div className="bt-empty">Memuat data pertahanan… (pertama kali bisa beberapa detik)</div>;
  if (res.error || !d) return <div className="bt-empty">Data pertahanan belum bisa dimuat. Coba muat ulang beberapa saat lagi.</div>;
  if (!d.shots.length) return <div className="bt-empty">{d.warnings[0] ?? 'Belum ada data tembakan lawan.'}</div>;

  const conceded = d.kebobolan.reduce((n, r) => n + r.n, 0);
  const worst = d.kebobolan.reduce((a, b) => (b.n > a.n ? b : a), d.kebobolan[0]);

  return (
    <>
      <div className="pt-metrics">
        <div className="pt-card hot">
          <p className="pt-lab">Tembakan lawan per laga</p>
          <p className="pt-val">{dec(d.perLaga, 1)}</p>
          <p className="pt-sub">{dec(d.xgPerLaga, 2)} xG per laga</p>
        </div>
        <div className="pt-card">
          <p className="pt-lab">Dari luar kotak</p>
          <p className="pt-val">{Math.round(d.luarKotak * 100)}%</p>
          <p className="pt-sub">tembakan lawan</p>
        </div>
        <div className="pt-card">
          <p className="pt-lab">Peluang emas lawan</p>
          <p className="pt-val">{d.peluangEmas}</p>
          <p className="pt-sub">xG ≥ 0,30 · semusim</p>
        </div>
        <div className="pt-card">
          <p className="pt-lab">Menit paling rawan</p>
          <p className="pt-val">{conceded ? `${worst.label.replace('–', '-')}'` : '—'}</p>
          <p className="pt-sub">{conceded ? `${worst.n} kebobolan` : 'belum ada kebobolan'}</p>
        </div>
      </div>

      <div className="pt-body">
        <div>
          <ShotMap shots={d.shots} />
          <ul className="pt-legend">
            <li><i className="goal" />Gol</li>
            <li><i className="saved" />Tepat sasaran</li>
            <li><i className="blocked" />Diblok</li>
            <li><i className="miss" />Melenceng</li>
            <li className="pt-sz">ukuran lingkaran = xG</li>
          </ul>
        </div>
        <Bars rows={d.kebobolan} />
      </div>

      <p className="bt-note">
        Semua tembakan lawan musim ini ke gawang Juventus (kuning = gol), dari {d.matches} laga. Posisi dan xG tiap tembakan adalah perkiraan dari zona yang disebut komentar laga ESPN,
        lalu total xG disetel ke xG lawan bila tersedia.
        {d.warnings.map((w) => ` ${w}`).join('')}
      </p>
    </>
  );
}
