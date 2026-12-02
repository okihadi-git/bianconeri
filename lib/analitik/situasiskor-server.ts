// Analitik → Situasi skor Juventus. Sumber: ESPN (kejadian gol di scoreboard). FotMob tidak dipakai lagi karena membalas 401 dari server.
import { JUVE_ID } from '../core/espn';
import { ESPN_EMPTY, espnFinishedMatches } from './espn-source';
import { aggregate, parseMatchFlow, type MatchFlow, type SituasiSkorResponse } from './situasiskor';

export async function fetchSituasiSkor(comp = 'all'): Promise<SituasiSkorResponse> {
  const empty = (warning: string): SituasiSkorResponse => ({
    ...aggregate([]), competitions: [], comp, warnings: [warning], updatedAt: new Date().toISOString(),
  });

  const { data, total } = await espnFinishedMatches();
  if (!data.length) return empty(ESPN_EMPTY);

  const flows: MatchFlow[] = [];
  for (const d of data) {
    const m = parseMatchFlow(d, JUVE_ID);
    if (m) flows.push(m);
  }

  if (!flows.length) return empty('ESPN tidak mengirim kejadian gol yang cocok dengan skor akhir untuk laga Juventus.');
  const warnings: string[] = [];
  if (flows.length < total) warnings.push(`Kejadian gol lengkap hanya tersedia untuk ${flows.length} dari ${total} laga selesai.`);

  const compMap = new Map<string, { id: string; name: string; matches: number }>();
  for (const m of flows) {
    const c = compMap.get(m.leagueId) ?? { id: m.leagueId, name: m.leagueName, matches: 0 };
    c.matches += 1;
    compMap.set(m.leagueId, c);
  }
  const competitions = [...compMap.values()].sort((a, b) => b.matches - a.matches);
  const picked = comp === 'all' ? flows : flows.filter((m) => m.leagueId === comp);

  return { ...aggregate(picked), competitions, comp, warnings, updatedAt: new Date().toISOString() };
}
