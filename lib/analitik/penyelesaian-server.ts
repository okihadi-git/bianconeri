// Analitik → Penyelesaian Juventus. Komentar laga ESPN: posisi dan xG tiap tembakan diperkirakan dari zona yang disebut,
// lalu total xG disetel ke xG tim ESPN bila ada. Kegagalan = data kosong + peringatan.
import { fetchFotmob } from '../core/squad';
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import type { Match } from '../core/types';
import { parseMinute, parseShot, scaleXg, type Shot as TextShot } from '../pusat-laga/pusatlaga';
import { fetchXg } from '../statistik/xg-server';
import { leagueIdOf } from './espn-source';
import { aggregate, type MatchShots, type PenyelesaianResponse, type RawShot } from './penyelesaian';

const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Semua tembakan Juventus dalam satu laga. */
export function readShots(comments: any[], opponent: string, teamXg: number | null): RawShot[] {
  const found: { shot: TextShot; text: string }[] = [];
  comments.forEach((x, i) => {
    const text = String(x?.text ?? '').trim();
    const shot = parseShot({ text, ...parseMinute(String(x?.time?.displayValue ?? '')) }, opponent, i);
    if (shot?.team === 'juve') found.push({ shot, text });
  });
  scaleXg(found.map((f) => f.shot), { juve: teamXg });

  return found.map(({ shot, text }) => {
    const penalty = shot.note === 'penalti';
    return {
      playerId: norm(shot.player),
      playerName: shot.player,
      x: penalty ? 94 : shot.x,
      y: penalty ? 34 : shot.y,
      xg: Math.round(shot.xg * 1000) / 1000,
      outcome: shot.outcome === 'goal' || shot.outcome === 'saved' || shot.outcome === 'blocked' ? shot.outcome : 'miss',
      head: /header/i.test(text),
      penalty,
      inBox: penalty || !/outside the box|long range|(more than|over) \d+ yards|direct free kick/i.test(text),
      min: shot.minute,
      situation: shot.note,
      opp: opponent,
      goalY: null,
    };
  });
}

export async function fetchPenyelesaian(comp = 'all'): Promise<PenyelesaianResponse> {
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const xg = await fetchXg().catch(() => null);
  const xgById = new Map((xg?.matches ?? []).map((m) => [m.id, m.xgFor]));

  const read = async (m: Match): Promise<MatchShots | null> => {
    const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
    const shots = readShots(summary?.commentary ?? [], m.opponent, xgById.get(m.id) ?? null);
    return shots.length ? { id: m.id, leagueId: leagueIdOf(m.league), leagueName: m.competition, shots } : null;
  };
  const found: (MatchShots | null)[] = [];
  for (let i = 0; i < done.length; i += 6) found.push(...(await Promise.all(done.slice(i, i + 6).map(read))));
  const matches = found.filter((m): m is MatchShots => m !== null);

  const warnings: string[] = [];
  if (!matches.length) warnings.push('Komentar laga belum bisa dimuat dari ESPN.');
  else if (matches.length < done.length) warnings.push(`Data tembakan tersedia untuk ${matches.length} dari ${done.length} laga selesai.`);

  const compMap = new Map<string, { id: string; name: string; matches: number }>();
  for (const m of matches) {
    const c = compMap.get(m.leagueId) ?? { id: m.leagueId, name: m.leagueName, matches: 0 };
    c.matches += 1;
    compMap.set(m.leagueId, c);
  }
  const competitions = [...compMap.values()].sort((a, b) => b.matches - a.matches);
  const picked = comp === 'all' ? matches : matches.filter((m) => m.leagueId === comp);

  // Foto saja (opsional).
  const squad = await fetchFotmob().catch(() => null);
  const photos = new Map((squad?.players ?? []).map((p) => [norm(p.name), p.photo]));
  const body = aggregate(picked, { photo: (id) => photos.get(id) ?? '' });

  return { ...body, matches: picked.length, competitions, comp, warnings, updatedAt: new Date().toISOString() };
}
