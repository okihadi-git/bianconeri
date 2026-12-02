// Analitik → Pemain pengganti Juventus. Sumber: ESPN (summary: susunan pemain + kejadian). FotMob tidak dipakai lagi karena membalas 401 dari server.
import { JUVE_ID } from '../core/espn';
import { ESPN_EMPTY, espnFinishedMatches } from './espn-source';
import { aggregate, parseMatchSubs, type PenggantiResponse, type SubMatch } from './pengganti';

export async function fetchPengganti(comp = 'all'): Promise<PenggantiResponse> {
  const empty = (warning: string): PenggantiResponse => ({
    ...aggregate([]), competitions: [], comp, warnings: [warning], updatedAt: new Date().toISOString(),
  });

  const { data, total } = await espnFinishedMatches({ withSummary: true });
  if (!data.length) return empty(ESPN_EMPTY);

  const matches: SubMatch[] = [];
  for (const d of data) {
    const m = parseMatchSubs(d, JUVE_ID);
    if (m) matches.push(m);
  }

  if (!matches.length) return empty('ESPN tidak mengirim susunan pemain untuk laga Juventus.');
  const warnings: string[] = [];
  if (matches.length < total) warnings.push(`Susunan pemain hanya tersedia untuk ${matches.length} dari ${total} laga selesai.`);

  const compMap = new Map<string, { id: string; name: string; matches: number }>();
  for (const m of matches) {
    const c = compMap.get(m.leagueId) ?? { id: m.leagueId, name: m.leagueName, matches: 0 };
    c.matches += 1;
    compMap.set(m.leagueId, c);
  }
  const competitions = [...compMap.values()].sort((a, b) => b.matches - a.matches);
  const picked = comp === 'all' ? matches : matches.filter((m) => m.leagueId === comp);

  const body = aggregate(picked);
  if (!body.totals.subs) warnings.push('Tidak ada data pergantian untuk pilihan ini.');
  return { ...body, competitions, comp, warnings, updatedAt: new Date().toISOString() };
}
