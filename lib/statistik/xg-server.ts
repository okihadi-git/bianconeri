// Statistik → xG: laga selesai dan xG, keduanya dari ESPN.
import { loadJuve } from '../core/juve';
import { JUVE_ID } from '../core/espn';
import { fetchSummary } from '../core/live';
import type { Match } from '../core/types';
import type { XgMatch, XgResponse, XgTop } from './xg';

const CORE = 'https://sports.core.api.espn.com/v2/sports/soccer/leagues';

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace('%', ''));
  return Number.isFinite(n) ? n : null;
};

/** Cari satu statistik (berdasarkan name) dalam daftar ESPN. */
const pick = (list: any, re: RegExp): number | null => {
  const s = (Array.isArray(list) ? list : []).find((x: any) => re.test(String(x?.name ?? '')));
  return s ? num(s.value ?? s.displayValue) : null;
};

// Cocok persis: xGOT, xG open play, dan xG kebobolan kiper tidak boleh ikut terbaca.
const XG = /^(expectedGoals|xG)$/i;

export const coreStatsUrl = (league: string, id: string, teamId: string) =>
  `${CORE}/${league}/events/${id}/competitions/${id}/competitors/${teamId}/statistics`;

/** Statistik satu tim dari core API ESPN, diratakan jadi satu daftar. Kosong bila gagal. */
async function coreStats(league: string, id: string, teamId: string): Promise<any[]> {
  try {
    const res = await fetch(coreStatsUrl(league, id, teamId), { next: { revalidate: 6 * 3600 }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.splits?.categories ?? []).flatMap((c: any) => c?.stats ?? []);
  } catch {
    return [];
  }
}

/** Pemain Juventus dengan xG tertinggi, bila summary membawa statistik per pemain. */
function topPlayer(summary: any): XgTop | null {
  const roster = (summary?.rosters ?? []).find((r: any) => String(r?.team?.id) === JUVE_ID)?.roster ?? [];
  const list: XgTop[] = roster
    .map((p: any) => ({ name: String(p?.athlete?.displayName ?? ''), xg: pick(p?.stats, XG) ?? 0, shots: pick(p?.stats, /^totalShots$/i) ?? 0 }))
    .filter((p: XgTop) => p.name && p.xg > 0);
  return list.sort((a, b) => b.xg - a.xg)[0] ?? null;
}

async function readMatch(m: Match): Promise<XgMatch | null> {
  const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
  const teams: any[] = summary?.boxscore?.teams ?? [];
  let mine: any[] = teams.find((t) => String(t?.team?.id) === JUVE_ID)?.statistics ?? [];
  let theirs: any[] = teams.find((t) => String(t?.team?.id) !== JUVE_ID)?.statistics ?? [];

  // summary tidak selalu memuat xG: ambil dari core API
  if (pick(mine, XG) == null || pick(theirs, XG) == null) {
    const oppId = String(
      teams.find((t) => String(t?.team?.id) !== JUVE_ID)?.team?.id ??
        summary?.header?.competitions?.[0]?.competitors?.find((c: any) => String(c?.id) !== JUVE_ID)?.id ??
        '',
    );
    if (!oppId) return null;
    const [a, b] = await Promise.all([coreStats(m.league, m.id, JUVE_ID), coreStats(m.league, m.id, oppId)]);
    mine = [...a, ...mine];
    theirs = [...b, ...theirs];
  }

  const xgFor = pick(mine, XG);
  const xgAgainst = pick(theirs, XG);
  if (xgFor == null || xgAgainst == null) return null;
  const poss = pick(mine, /^possessionPct$/i);

  return {
    xgFor,
    xgAgainst,
    shotsFor: pick(mine, /^totalShots$/i),
    shotsAgainst: pick(theirs, /^totalShots$/i),
    onTargetFor: pick(mine, /^shotsOnTarget$/i),
    onTargetAgainst: pick(theirs, /^shotsOnTarget$/i),
    // ESPN kadang mengirim pecahan (0.6), kadang persen (60)
    possession: poss != null && poss <= 1 ? poss * 100 : poss,
    top: topPlayer(summary),
    id: m.id,
    iso: m.iso,
    league: m.league,
    competition: m.competition,
    opp: m.opponent,
    oppAbbr: m.opponentAbbr || m.opponent.slice(0, 3).toUpperCase(),
    home: m.isHome,
    gf: m.juveScore,
    ga: m.opponentScore,
  };
}

export async function fetchXg(): Promise<XgResponse> {
  const updatedAt = new Date().toISOString();
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');

  const found: (XgMatch | null)[] = [];
  for (let i = 0; i < done.length; i += 6) found.push(...(await Promise.all(done.slice(i, i + 6).map(readMatch))));
  const matches = found.filter((m): m is XgMatch => m !== null).sort((a, b) => a.iso.localeCompare(b.iso));

  const warnings: string[] = [];
  if (!done.length) warnings.push('Belum ada laga selesai musim ini di data ESPN.');
  else if (!matches.length) warnings.push('xG belum bisa dibaca dari ESPN.');
  else if (matches.length < done.length) warnings.push(`xG tersedia untuk ${matches.length} dari ${done.length} laga selesai.`);
  return { matches, coverage: { games: done.length, withDetail: done.length, withXg: matches.length }, warnings, updatedAt };
}
