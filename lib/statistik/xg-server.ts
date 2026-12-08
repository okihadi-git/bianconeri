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

/** Penembak terbanyak Juventus (ESPN "Match Leaders → Total Shots") beserta xG-nya. xg = null bila ESPN tidak mencantumkan. */
export function topShooter(summary: any): XgTop | null {
  const team = (summary?.leaders ?? []).find((t: any) => String(t?.team?.id) === JUVE_ID);
  const top = (team?.leaders ?? []).find((c: any) => c?.name === 'totalShots')?.leaders?.[0];
  const name = String(top?.athlete?.displayName ?? '');
  const shots = num(top?.displayValue);
  if (!name || !shots) return null;
  // xG ada di daftar statistik, atau hanya di teks ringkasan ("1 SOG, 0.30 xG")
  const xg = pick(top?.statistics, XG) ?? num(/([\d.]+)\s*xG\b/i.exec(String(top?.summary ?? ''))?.[1]);
  return { name, xg, shots };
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
    top: topShooter(summary),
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
