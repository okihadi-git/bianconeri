// Analitik → Bola mati Juventus. Komentar laga ESPN (tembakan kedua tim + gol bunuh diri), disetel ke xG tim ESPN bila ada.
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import type { Match } from '../core/types';
import { parseMinute, parseShot, scaleXg, sideOf, type Shot } from '../pusat-laga/pusatlaga';
import { spKindOf } from '../statistik/bola-mati-server';
import { fetchXg } from '../statistik/xg-server';
import { leagueIdOf } from './espn-source';
import { aggregate, SET_PIECE, type Counts, type Kind, type MatchSetPieces, type SetPiecesResponse } from './bolamati';

const zero = (): Counts => ({ open: 0, counter: 0, corner: 0, freekick: 0, other: 0, penalty: 0, owngoal: 0 });

/** Satu laga → gol per jenis, tembakan bola mati, dan penalti kedua tim. */
export function readSetPieces(comments: any[], opponent: string, xg: { juve: number | null; opp: number | null }) {
  const m = { scored: zero(), conceded: zero(), spFor: { shots: 0, xg: 0 }, spAgainst: { shots: 0, xg: 0 }, penFor: 0, penAgainst: 0 };
  const found: { shot: Shot; kind: Kind }[] = [];

  comments.forEach((x, i) => {
    const text = String(x?.text ?? '').trim();
    const own = /^Own Goal by\s+.+?,\s*([^.]+)\./i.exec(text);
    if (own) {
      // tim yang disebut = tim pelaku, jadi golnya untuk tim satunya
      const side = sideOf(own[1], opponent);
      if (side) (side === 'juve' ? m.conceded : m.scored).owngoal += 1;
      return;
    }
    const shot = parseShot({ text, ...parseMinute(String(x?.time?.displayValue ?? '')) }, opponent, i);
    if (shot) found.push({ shot, kind: spKindOf(text) ?? (/fast break/i.test(text) ? 'counter' : 'open') });
  });
  scaleXg(found.map((f) => f.shot), xg);

  for (const { shot, kind } of found) {
    const mine = shot.team === 'juve';
    if (shot.outcome === 'goal') (mine ? m.scored : m.conceded)[kind] += 1;
    if (SET_PIECE.includes(kind)) {
      const t = mine ? m.spFor : m.spAgainst;
      t.shots += 1;
      t.xg += shot.xg;
    }
    if (kind === 'penalty') {
      if (mine) m.penFor += 1;
      else m.penAgainst += 1;
    }
  }
  return m;
}

const goals = (c: Counts) => Object.values(c).reduce((a, b) => a + b, 0);

export async function fetchBolaMati(comp = 'all'): Promise<SetPiecesResponse> {
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const xg = await fetchXg().catch(() => null);
  const xgById = new Map((xg?.matches ?? []).map((m) => [m.id, { juve: m.xgFor, opp: m.xgAgainst }]));

  let mismatch = 0;
  const read = async (m: Match): Promise<MatchSetPieces | null> => {
    const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
    const comments: any[] = summary?.commentary ?? [];
    if (!comments.length) return null;
    const r = readSetPieces(comments, m.opponent, xgById.get(m.id) ?? { juve: null, opp: null });
    if (goals(r.scored) !== m.juveScore || goals(r.conceded) !== m.opponentScore) mismatch += 1;
    return { id: m.id, leagueId: leagueIdOf(m.league), leagueName: m.competition, ...r };
  };
  const found: (MatchSetPieces | null)[] = [];
  for (let i = 0; i < done.length; i += 6) found.push(...(await Promise.all(done.slice(i, i + 6).map(read))));
  const matches = found.filter((m): m is MatchSetPieces => m !== null);

  const warnings: string[] = [];
  if (!matches.length) warnings.push('Komentar laga belum bisa dimuat dari ESPN.');
  else if (matches.length < done.length) warnings.push(`Komentar tersedia untuk ${matches.length} dari ${done.length} laga selesai.`);
  if (mismatch) warnings.push(`Di ${mismatch} laga, jumlah gol dari komentar tidak cocok dengan skor akhir.`);

  const compMap = new Map<string, { id: string; name: string; matches: number }>();
  for (const m of matches) {
    const c = compMap.get(m.leagueId) ?? { id: m.leagueId, name: m.leagueName, matches: 0 };
    c.matches += 1;
    compMap.set(m.leagueId, c);
  }
  const competitions = [...compMap.values()].sort((a, b) => b.matches - a.matches);
  const picked = comp === 'all' ? matches : matches.filter((m) => m.leagueId === comp);

  return { ...aggregate(picked), competitions, comp, warnings, updatedAt: new Date().toISOString() };
}
