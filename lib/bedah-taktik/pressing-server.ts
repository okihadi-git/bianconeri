// Statistik → Bedah Taktik → Pressing. Sumber: komentar laga ESPN.
// Tanpa data posisi bola: pelanggaran yang didapat di area lawan hanya indikator kasar intensitas pressing.
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import type { Match } from '../core/types';
import { sideOf } from '../pusat-laga/pusatlaga';

export interface LagaPressing { id: string; date: string; lawan: string; juve: number; opp: number; pojok: number; pojokLawan: number }
export interface PressingResponse { total: number; laga: LagaPressing[] }

export async function fetchPressing(): Promise<PressingResponse> {
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const laga: LagaPressing[] = [];

  const read = async (m: Match) => {
    const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
    const row: LagaPressing = { id: m.id, date: String(summary?.header?.competitions?.[0]?.date ?? ''), lawan: m.opponent, juve: 0, opp: 0, pojok: 0, pojokLawan: 0 };
    let ada = false;
    for (const x of summary?.commentary ?? []) {
      const text = String(x?.text ?? '').trim();
      const corner = /^Corner,\s*([^.]+)\./i.exec(text);
      // "attacking half" dan sayap = area lawan dari sudut pandang pemain yang dilanggar
      const foul = /\(([^)]+)\) wins a free kick (in the attacking half|on the (?:left|right) wing|in the defensive half)/i.exec(text);
      const side = sideOf((corner ?? foul)?.[1] ?? '', m.opponent);
      if (!side) continue;
      ada = true;
      if (corner) row[side === 'juve' ? 'pojok' : 'pojokLawan'] += 1;
      else if (!/defensive/i.test(foul![2])) row[side] += 1;
    }
    if (ada) laga.push(row);
  };
  for (let i = 0; i < done.length; i += 6) await Promise.all(done.slice(i, i + 6).map(read));

  laga.sort((a, b) => a.date.localeCompare(b.date));
  return { total: done.length, laga };
}
