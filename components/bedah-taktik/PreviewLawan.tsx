'use client';

import { useFetch } from '@/components/shared/kp';
import type { CountRow, PreviewLawanResponse } from '@/lib/bedah-taktik/preview-lawan-server';
import './previewlawan.css';

const dec = (n: number, d = 1) => n.toFixed(d).replace('.', ',');
const list = (rows: CountRow[]) => (rows.length ? rows.map((r) => `${r.label} ${r.n}`).join(', ') : 'tidak ada gol');

/** Statistik → Bedah Taktik → Preview taktik lawan: lawan Serie A berikutnya Juventus. Isinya berganti sendiri setiap ada calon lawan baru. */
export default function PreviewLawan() {
  const res = useFetch<PreviewLawanResponse>('/api/statistik/preview-lawan');
  const d = res.data;

  if (res.loading) return <div className="bt-empty">Memuat preview lawan… (pertama kali bisa beberapa detik)</div>;
  if (res.error || !d) return <div className="bt-empty">Preview lawan belum bisa dimuat. Coba muat ulang beberapa saat lagi.</div>;
  if (!d.match || !d.season) return <div className="bt-empty">{d.warnings[0] ?? 'Belum ada laga Serie A berikutnya di jadwal.'}</div>;

  const { match: m, season: s, recent: r } = d;
  const name = m.opp.name;

  return (
    <>
      <p className="pl-intro">
        Lawan Serie A berikutnya: <b>{name}</b> · {m.isHome ? 'kandang' : 'tandang'} · {m.dateText} · {m.timeText}
      </p>

      <div className="pl-metrics">
        <div className="pl-card hot">
          <p className="pl-lab">{name}</p>
          <p className="pl-val">{s.points} poin</p>
          <p className="pl-sub">
            {s.played} laga · {s.w}M {s.d}S {s.l}K
          </p>
        </div>
        <div className="pl-card">
          <p className="pl-lab">Gol per laga</p>
          <p className="pl-val">{dec(s.gfPerGame)}</p>
          <p className="pl-sub">kebobolan {dec(s.gaPerGame)}</p>
        </div>
        <div className="pl-card">
          <p className="pl-lab">Clean sheet</p>
          <p className="pl-val">{s.cleanSheets}</p>
          <p className="pl-sub">musim ini</p>
        </div>
        <div className="pl-card">
          <p className="pl-lab">Rekor {s.venueSide} mereka</p>
          <p className="pl-val">{s.venuePlayed ? `${s.venueWins}/${s.venuePlayed} menang` : '—'}</p>
          <p className="pl-sub">{m.venue ? `laga ini di ${m.venue}` : 'laga liga musim ini'}</p>
        </div>
      </div>

      <div className="pl-body">
        <div>
          <h3 className="bt-h3 pl-h">
            {name} di {r?.matches ?? 0} laga liga terakhir
          </h3>
          {r ? (
            <dl className="pl-dl">
              <dt>Formasi</dt>
              <dd>{r.formation ? <>{r.formation.name} <small>({r.formation.n}×)</small></> : '—'}</dd>
              <dt>Hasil</dt>
              <dd className="pl-badges">
                {r.results.map((x, i) => (
                  <span key={i} className={`pl-b ${x.res}`} title={`${x.home ? 'vs' : '@'} ${x.opp}`}>
                    {x.score}
                  </span>
                ))}
              </dd>
              <dt>xG per laga</dt>
              <dd>{r.xgFor != null && r.xgAgainst != null ? `${dec(r.xgFor, 2)} : ${dec(r.xgAgainst, 2)}` : '—'}</dd>
              <dt>Gol dicetak dari</dt>
              <dd>{r.analysed ? list(r.scoredFrom) : '—'}</dd>
              <dt>Kebobolan dari</dt>
              <dd>{r.analysed ? list(r.concededFrom) : '—'}</dd>
            </dl>
          ) : null}
        </div>

        <div>
          <h3 className="bt-h3 pl-h">Di mana Juventus bisa menyerang</h3>
          {d.insights.length ? (
            <ul className="pl-ins">
              {d.insights.map((x, i) => (
                <li key={i}>
                  <span aria-hidden>{x.icon}</span>
                  <p>
                    <b>{x.title}</b>
                    {x.text}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bt-note pl-flat">Belum ada celah yang menonjol dari data laga terakhir mereka.</p>
          )}
        </div>
      </div>

      <p className="bt-note">
        Diolah otomatis dari komentar dan data ESPN {r?.matches ?? 0} laga liga terakhir {name}. xG dan sisi serangan adalah perkiraan dari zona yang disebut komentar laga, bukan data posisi
        asli. Formasi diambil dari susunan resmi ESPN.
        {d.warnings.map((w) => ` ${w}`).join('')}
      </p>
    </>
  );
}
