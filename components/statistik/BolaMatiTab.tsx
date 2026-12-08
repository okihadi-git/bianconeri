'use client';

import { useMemo } from 'react';
import { useFetch } from '@/components/shared/kp';
import { SP_KINDS, summarizeSp, type BolaMatiStatResponse } from '@/lib/statistik/bola-mati';
import './bola-mati.css';

const dash = '–';
const dec = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? dash : n.toFixed(d).replace('.', ','));
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : dash);

/** Statistik → Bola mati: tembakan bola mati Juventus per pemain dan per jenis, plus sisi lawan. Ikut filter kompetisi halaman. */
export default function BolaMatiTab({ leagues }: { leagues: string[] }) {
  const res = useFetch<BolaMatiStatResponse>('/api/statistik/bola-mati');
  const d = res.data;
  const list = useMemo(() => (d ? d.matches.filter((m) => leagues.length === 0 || leagues.includes(m.league)) : []), [d, leagues]);
  const s = useMemo(() => summarizeSp(list), [list]);

  if (res.loading) return <div className="kp-card kp-empty">Membaca komentar semua laga dari ESPN… (pertama kali bisa beberapa detik)</div>;
  if (res.error || !d) return <div className="kp-card kp-empty">Data bola mati belum bisa dimuat. Coba muat ulang beberapa saat lagi.</div>;
  if (!d.matches.length) return <div className="kp-card kp-empty">{d.warnings[0] ?? 'Belum ada data bola mati musim ini.'}</div>;
  if (!list.length) return <div className="kp-card kp-empty">Tidak ada laga dengan data bola mati di kompetisi yang dipilih.</div>;

  const maxShots = Math.max(1, ...s.players.map((p) => p.shots));

  return (
    <section className="kp-card sh-card">
      <header className="kp-card-head">
        <h2 className="kp-title">Bola mati</h2>
        <small className="kp-muted">Tembakan dari sepak pojok, tendangan bebas, penalti, dan bola mati lain</small>
      </header>

      <div className="tm-tiles">
        <div className="hero">
          <small>Gol bola mati</small>
          <b>{s.goalsFor}</b>
          <span>
            dari {s.shotsFor} tembakan ({pct(s.goalsFor, s.shotsFor)}) · {s.matches} laga
          </span>
        </div>
        <div>
          <small>Tembakan per laga</small>
          <b>{dec(s.matches ? s.shotsFor / s.matches : null, 1)}</b>
          <span>tembakan bola mati Juventus</span>
        </div>
        <div>
          <small>Tepat sasaran</small>
          <b>{s.onTargetFor}</b>
          <span>{pct(s.onTargetFor, s.shotsFor)} dari tembakan bola mati</span>
        </div>
        <div>
          <small>Kebobolan bola mati</small>
          <b>{s.goalsAgainst}</b>
          <span>
            dari {s.shotsAgainst} tembakan lawan
          </span>
        </div>
      </div>

      <div className="sh-tablewrap">
        <table className="sh-table bmt-kind">
          <thead>
            <tr>
              <th className="l">Jenis</th>
              <th>Tembakan</th>
              <th>Gol</th>
              <th>Tembakan lawan</th>
              <th>Kebobolan</th>
            </tr>
          </thead>
          <tbody>
            {s.byKind.map((r) => (
              <tr key={r.kind}>
                <td className="l">
                  <b>{r.label}</b>
                </td>
                <td>{r.shotsFor}</td>
                <td>{r.goalsFor}</td>
                <td>{r.shotsAgainst}</td>
                <td>{r.goalsAgainst}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3 className="bmt-sub">Penembak bola mati Juventus</h3>
      {s.players.length ? (
        <div className="sh-tablewrap">
          <table className="sh-table bmt-players">
            <thead>
              <tr>
                <th className="l">Pemain</th>
                <th>Tembakan</th>
                <th>Gol</th>
                <th>Tepat</th>
                {SP_KINDS.map((k) => (
                  <th key={k.key}>{k.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.players.map((p) => (
                <tr key={p.id}>
                  <td className="l">
                    <b>{p.name}</b>
                  </td>
                  <td>
                    <span className="sh-min">
                      <i style={{ width: `${Math.max(6, (p.shots / maxShots) * 60)}px` }} />
                      {p.shots}
                    </span>
                  </td>
                  <td>
                    <b>{p.goals}</b>
                  </td>
                  <td>{p.onTarget}</td>
                  {SP_KINDS.map((k) => (
                    <td key={k.key}>
                      {p.byKind[k.key] ? p.byKind[k.key] : dash}
                      {p.goalsByKind[k.key] > 0 && <small className="sh-sub inline"> ({p.goalsByKind[k.key]} gol)</small>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="kp-empty">Belum ada tembakan bola mati Juventus di laga-laga ini.</div>
      )}

      <p className="sh-foot">
        Dihitung dari komentar laga ESPN. Bola mati = sepak pojok, tendangan bebas, penalti, dan situasi bola mati lain; adu penalti dan gol bunuh diri tidak dihitung. &quot;Penembak&quot; = pemain yang melepas tembakan itu.
        {d.warnings.length > 0 && ` ${d.warnings.join(' ')}`}
      </p>
    </section>
  );
}
