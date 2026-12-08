'use client';

import { useMemo, useState } from 'react';
import Face from '@/components/shared/Face';
import type { PlayerStatsResponse, PosGroup } from '@/lib/pemain/playerstats';
import { buildForm, FORM_WINDOW, highlights, MIN_MINUTES_P90, MIN_RATED, TREND_EDGE } from '@/lib/analisa/pemain-ui';
import { DASH, dec, int, signed } from '@/lib/analisa/util';
import { Card, Empty, Tile, useTab } from './ui';
import './pola.css';

const GROUPS: (PosGroup | 'all')[] = ['all', 'Penyerang', 'Gelandang', 'Bek', 'Kiper'];
const lastName = (n: string) => n.trim().split(/\s+/).slice(-1)[0] ?? n;

/** Statistik → Analisa → Pemain: siapa yang sedang naik atau turun form, dan kontribusi gol per 90 menit. */
export default function Pemain() {
  const { data: d, fallback } = useTab<PlayerStatsResponse>('/api/juventus/stats', 'Memuat analisa pemain… (pemuatan pertama bisa agak lama karena semua laga diperiksa)', 'Data pemain belum bisa dimuat dari ESPN. Coba muat ulang beberapa saat lagi.');
  const [group, setGroup] = useState<PosGroup | 'all'>('all');
  const rows = useMemo(() => (d ? buildForm(d.players) : []), [d]);
  const hl = useMemo(() => highlights(rows), [rows]);
  const shown = useMemo(() => rows.filter((r) => group === 'all' || r.group === group), [rows, group]);

  if (!d) return fallback;
  if (!rows.length) return <Empty>Belum ada pemain dengan minimal {MIN_RATED} laga berating. Rating estimasi muncul setelah ESPN menyediakan statistik pemain yang cukup.</Empty>;

  return (
    <Card title="Analisa pemain" sub={`Form ${FORM_WINDOW} laga terakhir dibanding rata-rata musim`}>
      <div className="an-tiles">
        <Tile tone="dark" label="Form terbaik" value={hl.hot ? lastName(hl.hot.name) : DASH} sub={hl.hot ? `rating ${dec(hl.hot.formAvg, 2)} di ${hl.hot.last.length} laga terakhir` : undefined} />
        <Tile label="Naik terbesar" value={hl.rising ? lastName(hl.rising.name) : DASH} sub={hl.rising ? `${signed(hl.rising.delta, 2)} dari rata-rata sebelumnya` : `belum ada yang naik ≥ ${dec(TREND_EDGE, 1)}`} />
        <Tile tone="warm" label="Turun terbesar" value={hl.falling ? lastName(hl.falling.name) : DASH} sub={hl.falling ? `${signed(hl.falling.delta, 2)} dari rata-rata sebelumnya` : `belum ada yang turun ≥ ${dec(TREND_EDGE, 1)}`} />
        <Tile label="Paling sering terbaik" value={hl.mvp ? lastName(hl.mvp.name) : DASH} sub={hl.mvp ? `rating tertinggi tim di ${hl.mvp.best} laga` : undefined} />
      </div>

      <div className="pl-pills" role="tablist" aria-label="Posisi" style={{ paddingTop: 16 }}>
        {GROUPS.map((g) => (
          <button key={g} type="button" role="tab" aria-selected={group === g} className={`pl-pill${group === g ? ' on' : ''}`} onClick={() => setGroup(g)}>
            {g === 'all' ? 'Semua' : g}
          </button>
        ))}
      </div>

      <div className="an-tablewrap">
        <table className="an-table">
          <thead>
            <tr>
              <th>PEMAIN</th>
              <th>LAGA</th>
              <th>MENIT</th>
              <th>RATA-RATA</th>
              <th>FORM {FORM_WINDOW} LAGA</th>
              <th>TREN</th>
              <th>GOL</th>
              <th>ASSIST</th>
              <th>G+A/90</th>
              <th>TERBAIK</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id}>
                <td className="l">
                  <span className="pl-who">
                    <Face name={r.name} src={r.photo} size={34} />
                    <span>
                      <b>{r.name}</b>
                      <small>{r.pos}</small>
                    </span>
                  </span>
                </td>
                <td>{r.rated}</td>
                <td>{int(r.minutes)}</td>
                <td>{dec(r.seasonAvg, 2)}</td>
                <td className="pl-form">
                  <b>{dec(r.formAvg, 2)}</b>
                  <small>{r.last.map((v) => dec(v, 1)).join(' · ')}</small>
                </td>
                <td className={r.delta == null ? '' : r.delta >= TREND_EDGE ? 'pl-up' : r.delta <= -TREND_EDGE ? 'pl-down' : ''}>
                  {r.delta == null ? DASH : `${r.delta >= TREND_EDGE ? '▲ ' : r.delta <= -TREND_EDGE ? '▼ ' : ''}${signed(r.delta, 2)}`}
                </td>
                <td>{r.goals}</td>
                <td>{r.assists ?? DASH}</td>
                <td>{dec(r.ga90, 2)}</td>
                <td>{r.best || DASH}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="an-note">
        Rating adalah <b>estimasi</b> dari statistik ESPN (skala 6,0 = rata-rata), bukan rating resmi. Hanya laga dengan minimal 20 menit dan pemain dengan minimal {MIN_RATED} laga berating yang dihitung. Tren = rata-rata {FORM_WINDOW} laga terakhir dikurangi
        rata-rata laga sebelumnya; tanda ▲/▼ muncul bila selisihnya sedikitnya {dec(TREND_EDGE, 1)}, dan kosong bila pemain belum punya laga sebelum jendela itu. G+A/90 hanya untuk pemain dengan minimal {MIN_MINUTES_P90} menit dan assist yang dilaporkan ESPN.
        Semua kompetisi ikut dihitung; urutan menurut form terkini.
      </p>
    </Card>
  );
}
