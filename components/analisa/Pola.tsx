'use client';

import { useMemo, useState } from 'react';
import type { PolaResponse } from '@/lib/analisa/pola';
import { BUCKETS, ppg, summarizePola, type Record3 } from '@/lib/analisa/pola-ui';
import { DASH, dec, signed } from '@/lib/analisa/util';
import { Card, Empty, Tile, useTab } from './ui';
import './pola.css';

const recText = (r: Record3) => (r.n ? `${r.w}M ${r.d}S ${r.l}K` : DASH);

function RecRow({ label, r }: { label: string; r: Record3 }) {
  return (
    <tr>
      <td>{label}</td>
      <td>{r.n || DASH}</td>
      <td>{recText(r)}</td>
      <td>{r.n ? `${r.gf}–${r.ga}` : DASH}</td>
      <td>{r.n ? <b>{dec(ppg(r), 2)}</b> : DASH}</td>
    </tr>
  );
}

function RecTable({ title, rows }: { title: string; rows: { label: string; r: Record3 }[] }) {
  return (
    <>
      <h3 className="an-h">{title}</h3>
      <div className="an-tablewrap">
        <table className="an-table">
          <thead>
            <tr>
              <th>KATEGORI</th>
              <th>LAGA</th>
              <th>HASIL</th>
              <th>GOL</th>
              <th>POIN/LAGA</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <RecRow key={x.label} label={x.label} r={x.r} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Statistik → Analisa → Pola laga: kapan gol terjadi, kandang/tandang, level lawan, dan hasil bila mencetak/kebobolan lebih dulu. */
export default function Pola() {
  const { data: d, fallback } = useTab<PolaResponse>('/api/analisa/pola', 'Memuat pola laga… (pertama kali bisa beberapa detik)', 'Data pola laga belum bisa dimuat. Coba muat ulang beberapa saat lagi.');
  const [league, setLeague] = useState('all');

  const comps = useMemo(() => {
    const m = new Map<string, { name: string; n: number }>();
    for (const g of d?.games ?? []) {
      const c = m.get(g.league) ?? { name: g.competition, n: 0 };
      c.n += 1;
      m.set(g.league, c);
    }
    return [...m.entries()].sort((a, b) => b[1].n - a[1].n);
  }, [d]);
  const list = useMemo(() => (d ? d.games.filter((g) => league === 'all' || g.league === league) : []), [d, league]);
  const s = useMemo(() => summarizePola(list, d?.positions ?? {}), [list, d]);

  if (!d) return fallback;
  if (!d.games.length) return <Empty>{d.warnings[0] ?? 'Belum ada laga selesai.'}</Empty>;

  const max = Math.max(1, ...s.buckets.flatMap((b) => [b.f, b.a]));
  const w = (n: number) => `${Math.max(n ? 4 : 0, (n / max) * 100)}%`;
  const showTiers = s.tiers.some((t) => t.rec.n);

  return (
    <Card title="Pola laga" sub="Kapan gol terjadi dan bagaimana hasilnya">
      {comps.length > 1 && (
        <div className="pl-pills" role="tablist" aria-label="Kompetisi">
          <button type="button" role="tab" aria-selected={league === 'all'} className={`pl-pill${league === 'all' ? ' on' : ''}`} onClick={() => setLeague('all')}>
            Semua ({d.games.length})
          </button>
          {comps.map(([k, c]) => (
            <button key={k} type="button" role="tab" aria-selected={league === k} className={`pl-pill${league === k ? ' on' : ''}`} onClick={() => setLeague(k)}>
              {c.name} ({c.n})
            </button>
          ))}
        </div>
      )}

      <div className="an-tiles">
        <Tile tone="dark" label="Poin per laga" value={dec(ppg(s.total), 2)} sub={`${recText(s.total)} · ${s.n} laga`} />
        <Tile label="Gol babak kedua" value={`${s.halves.f2}–${s.halves.a2}`} sub={`babak pertama ${s.halves.f1}–${s.halves.a1} (dicetak–kebobolan)`} />
        <Tile label="Gol menit 76+" value={`${s.late.f}–${s.late.a}`} sub="dicetak–kebobolan di akhir laga" />
        <Tile
          label="Gol vs xG"
          value={s.xg ? signed(s.xg.goals - s.xg.f, 1) : DASH}
          sub={s.xg ? `${s.xg.goals} gol dari ${dec(s.xg.f, 1)} xG · ${s.xg.n} laga` : 'xG FotMob belum tersedia'}
        />
      </div>

      <h3 className="an-h">Peta waktu gol</h3>
      <div className="pl-bars">
        {s.buckets.map((b, i) => (
          <div className="pl-bar" key={BUCKETS[i].label}>
            <span>{b.label}</span>
            <div className="pl-track f">
              <i style={{ width: w(b.f) }} />
              {b.f}
            </div>
            <div className="pl-track a">
              <i style={{ width: w(b.a) }} />
              {b.a}
            </div>
          </div>
        ))}
      </div>
      <div className="pl-legend">
        <span>
          <b style={{ background: '#0c1330' }} />
          Gol Juventus
        </span>
        <span>
          <b style={{ background: '#e0414f' }} />
          Gol lawan
        </span>
      </div>

      <RecTable
        title="Situasi skor"
        rows={[
          { label: 'Mencetak gol pertama', r: s.scoredFirst },
          { label: 'Kebobolan lebih dulu', r: s.concededFirst },
        ]}
      />
      <RecTable
        title="Kandang dan tandang"
        rows={[
          { label: 'Kandang', r: s.home },
          { label: 'Tandang', r: s.away },
        ]}
      />
      {showTiers && <RecTable title="Level lawan (Serie A)" rows={s.tiers.map((t) => ({ label: t.label, r: t.rec }))} />}

      <p className="an-note">
        Menit gol dari ESPN; gol bunuh diri dicocokkan dengan skor akhir. Peta waktu gol dan situasi skor hanya memakai {s.timelineN} dari {s.n} laga yang menit golnya cocok dengan skor akhir; {s.goalless} laga 0–0 tidak masuk
        &quot;gol pertama&quot;. Babak kedua termasuk perpanjangan waktu. Level lawan memakai peringkat Serie A saat ini dan hanya untuk laga liga. xG dari FotMob, sesuai laga yang tersedia.
        {d.warnings.map((x) => ` ${x}`).join('')}
      </p>
    </Card>
  );
}
