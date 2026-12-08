// Statistik → Bola mati: laga selesai dan tembakan dari komentar laga, keduanya dari ESPN. Kegagalan = data kosong + peringatan.
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import type { Match } from '../core/types';
import { parseMinute, parseShot } from '../pusat-laga/pusatlaga';
import type { BolaMatiStatResponse, SpKind, SpMatch, SpShot } from './bola-mati';

/** Jenis bola mati dari kalimat komentar ESPN. Null = permainan terbuka. */
export function spKindOf(text: string): SpKind | null {
  if (/converts the penalty|^penalty (saved|missed)/i.test(text)) return 'penalty';
  if (/(following|from) a corner/i.test(text)) return 'corner';
  if (/direct free kick|from a free kick/i.test(text)) return 'freekick';
  if (/set.piece|following a (free kick|throw)/i.test(text)) return 'other';
  return null;
}

/** Null bila ESPN tidak punya komentar laga ini (beda dengan "tidak ada tembakan bola mati"). */
async function readMatch(m: Match): Promise<SpMatch | null> {
  const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
  const comments: any[] = summary?.commentary ?? [];
  if (!comments.length) return null;

  const shots: SpShot[] = [];
  comments.forEach((x, i) => {
    const text = String(x?.text ?? '').trim();
    const shot = parseShot({ text, ...parseMinute(String(x?.time?.displayValue ?? '')) }, m.opponent, i);
    const kind = shot ? spKindOf(text) : null;
    if (!shot || !kind) return;
    shots.push({
      mine: shot.team === 'juve',
      kind,
      goal: shot.outcome === 'goal',
      onTarget: shot.onTarget,
      xg: 0, // ESPN API tidak memberi xG per tembakan; tidak ditampilkan
      playerId: '',
      name: shot.player,
    });
  });
  return { id: m.id, league: m.league, shots };
}

export async function fetchBolaMatiStat(): Promise<BolaMatiStatResponse> {
  const updatedAt = new Date().toISOString();
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');

  const found: (SpMatch | null)[] = [];
  for (let i = 0; i < done.length; i += 6) found.push(...(await Promise.all(done.slice(i, i + 6).map(readMatch))));
  const matches = found.filter((m): m is SpMatch => m !== null);

  const warnings: string[] = [];
  if (!done.length) warnings.push('Belum ada laga selesai musim ini di data ESPN.');
  else if (!matches.length) warnings.push('ESPN tidak memberi komentar untuk laga-laga ini.');
  else if (matches.length < done.length) warnings.push(`Komentar laga tersedia untuk ${matches.length} dari ${done.length} laga selesai.`);
  return { matches, coverage: { games: done.length, withDetail: matches.length, withShots: matches.length }, warnings, updatedAt };
}
