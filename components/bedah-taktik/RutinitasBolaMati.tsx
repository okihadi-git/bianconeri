'use client';

import { useFetch } from '@/components/shared/kp';
import type { RutinitasResponse } from '@/lib/bedah-taktik/rutinitas-server';
import './bolamati.css';

const dec = (n: number, d = 2) => n.toFixed(d).replace('.', ',');
const PARTICLES = new Set(['di', 'de', 'da', 'del', 'della', 'van', 'von', 'dos', 'das', 'la', 'le', 'lo', 'el', 'al', 'ter', 'ten']);

/** Nama belakang ("Declan Rice" → "Rice", "Michele Di Gregorio" → "Di Gregorio"). */
function lastName(n: string) {
  const t = n.trim().split(/\s+/);
  if (t.length >= 3 && PARTICLES.has(t[t.length - 2].toLowerCase())) return `${t[t.length - 2]} ${t[t.length - 1]}`;
  return t[t.length - 1] ?? n;
}

/** Statistik → Bedah Taktik → Rutinitas bola mati: siapa yang mengambil dan siapa yang jadi target di kotak penalti. */
export default function RutinitasBolaMati() {
  const res = useFetch<RutinitasResponse>('/api/statistik/rutinitas-bola-mati');
  const d = res.data;

  if (res.loading) return <div className="bt-empty">Memuat rutinitas bola mati… (pertama kali bisa beberapa detik)</div>;
  if (res.error || !d) return <div className="bt-empty">Data bola mati belum bisa dimuat. Coba muat ulang beberapa saat lagi.</div>;
  if (!d.shots) return <div className="bt-empty">{d.warnings[0] ?? 'Belum ada tembakan dari bola mati.'}</div>;

  const topTaker = d.takers[0];
  const topTarget = d.targets[0];
  const maxTaker = Math.max(1, ...d.takers.map((t) => t.n));
  const maxXg = Math.max(0.01, ...d.targets.map((t) => t.xg));

  return (
    <>
      <div className="rb-metrics">
        <div className="rb-card hot">
          <p className="rb-lab">Tembakan dari bola mati</p>
          <p className="rb-val">{d.shots}</p>
          <p className="rb-sub">
            {dec(d.xg)} xG · {d.goals} gol
          </p>
        </div>
        <div className="rb-card">
          <p className="rb-lab">xG per tembakan bola mati</p>
          <p className="rb-val">{dec(d.xgPerShot)}</p>
          <p className="rb-sub">rata-rata</p>
        </div>
        <div className="rb-card">
          <p className="rb-lab">Pengambil utama</p>
          <p className="rb-val">{topTaker ? lastName(topTaker.name) : '—'}</p>
          <p className="rb-sub">{topTaker ? `${topTaker.n} bola mati berujung tembakan` : 'belum ada data'}</p>
        </div>
        <div className="rb-card">
          <p className="rb-lab">Target utama</p>
          <p className="rb-val">{topTarget ? lastName(topTarget.name) : '—'}</p>
          <p className="rb-sub">{topTarget ? `${dec(topTarget.xg)} xG` : 'belum ada data'}</p>
        </div>
      </div>

      <div className="rb-body">
        <div>
          <h3 className="bt-h3 rb-h">Pengambil bola mati</h3>
          {d.takers.length ? (
            <ul className="rb-takers">
              {d.takers.map((t) => (
                <li key={t.name}>
                  <span className="rb-name">{t.name}</span>
                  <i className="rb-track">
                    <u style={{ width: `${(t.n / maxTaker) * 100}%` }} />
                  </i>
                  <b>{t.n}×</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bt-note rb-flat">Komentar ESPN tidak menyebut pengambil untuk tembakan-tembakan ini.</p>
          )}
        </div>

        <div>
          <h3 className="bt-h3 rb-h">
            Target di kotak penalti <small>(xG)</small>
          </h3>
          {d.targets.length ? (
            <ul className="rb-targets">
              {d.targets.map((t) => (
                <li key={t.name}>
                  <div className="rb-who">
                    <span className="rb-name">{t.name}</span>
                    <small>
                      {t.shots} tembakan · {t.heads} sundulan
                    </small>
                  </div>
                  <i className="rb-track">
                    <u style={{ width: `${(t.xg / maxXg) * 100}%` }} />
                  </i>
                  <b>{dec(t.xg)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="bt-note rb-flat">Belum ada penembak dari bola mati.</p>
          )}
        </div>
      </div>

      <p className="bt-note">
        Dari {d.matches} laga, tanpa penalti. Pengambil dibaca dari pemberi umpan di komentar laga ESPN (untuk tendangan bebas langsung, penendangnya sendiri); target adalah penembaknya.
        xG tiap tembakan adalah perkiraan dari zona yang disebut komentar, lalu disetel ke xG resmi ESPN bila tersedia.
        {d.warnings.map((w) => ` ${w}`).join('')}
      </p>
    </>
  );
}
