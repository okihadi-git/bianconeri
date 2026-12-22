// Statistik → Bedah Taktik → Arah serangan. Sumber: komentar laga ESPN.
// Sisi tembakan dan xG adalah ESTIMASI dari zona di komentar; total xG disetel ke xG FotMob bila ada.
import { JUVE_ID } from '../core/espn';
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import { norm } from '../analisa/pemain';
import type { Match } from '../core/types';
import { parseMinute, parseShot, scaleXg, type Shot } from '../pusat-laga/pusatlaga';
import { fetchXg } from '../statistik/xg-server';

export type Sisi = 'kiri' | 'tengah' | 'kanan';
export interface BarisSisi { sisi: Sisi; tembakan: number; xg: number; gol: number; umpan: number }
export interface SeranganResponse { matches: number; total: number; rows: BarisSisi[] }

/** y bertambah ke kanan penyerang; kotak tengah = selebar area gawang ±9 m */
const sisiTembakan = (y: number): Sisi => (y < 25 ? 'kiri' : y > 43 ? 'kanan' : 'tengah');

/** LB/LM/LW → kiri, RB/RM/RW → kanan; CD-L, CM-R, dst. tetap tengah */
const sisiPosisi = (pos: string): Sisi => (/^(LB|LWB|LM|LW|LF)$/.test(pos) ? 'kiri' : /^(RB|RWB|RM|RW|RF)$/.test(pos) ? 'kanan' : 'tengah');

export async function fetchSerangan(): Promise<SeranganResponse> {
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const xg = await fetchXg().catch(() => null);
  const xgById = new Map((xg?.matches ?? []).map((m) => [m.id, m.xgFor]));

  const rows: BarisSisi[] = (['kiri', 'tengah', 'kanan'] as const).map((sisi) => ({ sisi, tembakan: 0, xg: 0, gol: 0, umpan: 0 }));
  const row = (s: Sisi) => rows.find((r) => r.sisi === s)!;
  const assists: string[] = [];
  const posisi = new Map<string, Map<string, number>>();
  let matches = 0;

  const read = async (m: Match) => {
    const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
    const squad = (summary?.rosters ?? []).find((r: any) => String(r?.team?.id) === String(JUVE_ID));
    for (const p of squad?.roster ?? []) {
      const pos = String(p?.position?.abbreviation ?? '');
      if (!pos || pos === 'SUB') continue;
      const key = norm(String(p?.athlete?.displayName ?? ''));
      const seen = posisi.get(key) ?? new Map<string, number>();
      posisi.set(key, seen.set(pos, (seen.get(pos) ?? 0) + 1));
    }

    const shots: Shot[] = [];
    let adaTembakan = false;
    (summary?.commentary ?? []).forEach((x: any, i: number) => {
      const text = String(x?.text ?? '').trim();
      const shot = parseShot({ text, ...parseMinute(String(x?.time?.displayValue ?? '')) }, m.opponent, i);
      if (!shot) return;
      adaTembakan = true;
      if (shot.team !== 'juve') return;
      shots.push(shot);
      const a = /Assisted by (.+?)(?= with | following |[.,]|$)/i.exec(text);
      if (a) assists.push(norm(a[1]));
    });
    if (!adaTembakan) return;
    matches += 1;
    scaleXg(shots, { juve: xgById.get(m.id) ?? null });
    for (const s of shots) {
      const r = row(s.note === 'penalti' ? 'tengah' : sisiTembakan(s.y));
      r.tembakan += 1;
      r.xg += s.xg;
      if (s.outcome === 'goal') r.gol += 1;
    }
  };
  for (let i = 0; i < done.length; i += 6) await Promise.all(done.slice(i, i + 6).map(read));

  // posisi yang paling sering ditempati pemberi umpan
  for (const name of assists) {
    const top = [...(posisi.get(name) ?? [])].sort((a, b) => b[1] - a[1])[0];
    if (top) row(sisiPosisi(top[0])).umpan += 1;
  }
  return { matches, total: done.length, rows };
}
