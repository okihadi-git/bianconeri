// Analitik → Penguasaan bola Juventus. Sumber: ESPN (summary: boxscore). FotMob tidak dipakai lagi karena membalas 401 dari server.
// ESPN tidak punya xG, jadi grafik xG kosong; penguasaan bola, skor, dan poin tetap dihitung.
import { JUVE_ID } from '../core/espn';
import { ESPN_EMPTY, espnFinishedMatches } from './espn-source';
import { aggregate, parseMatchPossession, type PossMatch, type PossessionResponse } from './penguasaan';

export async function fetchPenguasaan(comp = 'all'): Promise<PossessionResponse> {
  const empty = (warning: string): PossessionResponse => ({
    ...aggregate([]), competitions: [], comp, warnings: [warning], updatedAt: new Date().toISOString(),
  });

  const { data, total } = await espnFinishedMatches({ withSummary: true });
  if (!data.length) return empty(ESPN_EMPTY);

  const matches: PossMatch[] = [];
  for (const d of data) {
    const m = parseMatchPossession(d, JUVE_ID);
    if (m) matches.push(m);
  }

  if (!matches.length) return empty('ESPN tidak mengirim statistik penguasaan bola untuk laga Juventus.');
  const warnings: string[] = [];
  if (matches.length < total) warnings.push(`Penguasaan bola hanya tersedia untuk ${matches.length} dari ${total} laga resmi selesai.`);

  const compMap = new Map<string, { id: string; name: string; matches: number }>();
  for (const m of matches) {
    const c = compMap.get(m.leagueId) ?? { id: m.leagueId, name: m.leagueName, matches: 0 };
    c.matches += 1;
    compMap.set(m.leagueId, c);
  }
  const competitions = [...compMap.values()].sort((a, b) => b.matches - a.matches);
  const picked = comp === 'all' ? matches : matches.filter((m) => m.leagueId === comp);

  const body = aggregate(picked);
  if (picked.length && picked.some((m) => m.xgFor == null)) warnings.push('xG tidak tersedia dari ESPN, jadi grafik xG tidak ditampilkan.');
  return { ...body, competitions, comp, warnings, updatedAt: new Date().toISOString() };
}
