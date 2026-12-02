// Statistik → xG: menggabungkan laga selesai (ESPN) dengan peta tembakan FotMob.
import { loadJuve } from '../core/juve';
import { FOTMOB_TEAM_ID } from '../core/squad';
import type { Match } from '../core/types';
import { fotmobDetails } from '../analisa/fotmob';
import { parseXgDetail, type XgMatch, type XgResponse } from './xg';

/** Gabungkan laga ESPN (`past`) dengan detail FotMob (kunci = id laga ESPN). Hanya laga yang xG-nya bisa dibaca. */
export function buildXg(past: Match[], details: Map<string, any>, teamId = FOTMOB_TEAM_ID): XgMatch[] {
  const out: XgMatch[] = [];
  for (const m of past) {
    const d = details.get(m.id);
    if (!d) continue;
    const x = parseXgDetail(d, teamId, m.isHome);
    if (!x) continue;
    out.push({
      ...x,
      id: m.id,
      iso: m.iso,
      league: m.league,
      competition: m.competition,
      opp: m.opponent,
      oppAbbr: m.opponentAbbr || m.opponent.slice(0, 3).toUpperCase(),
      home: m.isHome,
      gf: m.juveScore,
      ga: m.opponentScore,
    });
  }
  return out.sort((a, b) => a.iso.localeCompare(b.iso));
}

export async function fetchXg(): Promise<XgResponse> {
  const updatedAt = new Date().toISOString();
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const { details } = await fotmobDetails(done.map((m) => ({ id: m.id, iso: m.iso })));
  const matches = buildXg(done, details);

  const warnings: string[] = [];
  if (!done.length) warnings.push('Belum ada laga selesai musim ini di data ESPN.');
  else if (!details.size) warnings.push('Detail laga dari FotMob tidak bisa dimuat, jadi xG belum tersedia.');
  else if (!matches.length) warnings.push('FotMob tidak memberi peta tembakan atau xG untuk laga-laga ini.');
  else if (matches.length < done.length) warnings.push(`xG tersedia untuk ${matches.length} dari ${done.length} laga selesai.`);
  return { matches, coverage: { games: done.length, withDetail: details.size, withXg: matches.length }, warnings, updatedAt };
}
