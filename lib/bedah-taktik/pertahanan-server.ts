// Statistik → Bedah Taktik → Pertahanan. Sumber: ESPN.
// Tembakan lawan dibaca dari komentar laga: posisi dan xG per tembakan adalah ESTIMASI dari zona yang disebut,
// lalu total xG disetel ke xG lawan ESPN bila ada. Gol kebobolan per menit dari daftar gol (termasuk bunuh diri).
import { JUVE_ID } from '../core/espn';
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import type { Match } from '../core/types';
import { parseMinute, parseShot, scaleXg, type Shot } from '../pusat-laga/pusatlaga';
import { fetchXg } from '../statistik/xg-server';
import { espnFinishedMatches } from '../analitik/espn-source';

export interface TembakanLawan {
  /** meter dari garis gawang Juventus */
  d: number;
  /** posisi melebar 0..68 */
  u: number;
  xg: number;
  outcome: 'goal' | 'saved' | 'miss' | 'blocked';
  info: string;
}

export interface PertahananResponse {
  matches: number;
  shots: TembakanLawan[];
  perLaga: number;
  xgPerLaga: number;
  /** 0..1 */
  luarKotak: number;
  peluangEmas: number;
  kebobolan: { label: string; n: number }[];
  warnings: string[];
}

const BUCKETS = ['0–15', '16–30', '31–45', '46–60', '61–75', '76–90+'];

export async function fetchPertahanan(): Promise<PertahananResponse> {
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const xg = await fetchXg().catch(() => null);
  const xgById = new Map((xg?.matches ?? []).map((m) => [m.id, m.xgAgainst]));

  const shots: TembakanLawan[] = [];
  let matches = 0;
  let luar = 0;

  const read = async (m: Match) => {
    const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
    const found: { shot: Shot; text: string }[] = [];
    let adaTembakan = false;
    (summary?.commentary ?? []).forEach((x: any, i: number) => {
      const text = String(x?.text ?? '').trim();
      const shot = parseShot({ text, ...parseMinute(String(x?.time?.displayValue ?? '')) }, m.opponent, i);
      if (!shot) return;
      adaTembakan = true;
      if (shot.team === 'opp') found.push({ shot, text });
    });
    if (!adaTembakan) return;
    matches += 1;
    scaleXg(found.map((f) => f.shot), { opp: xgById.get(m.id) ?? null });
    for (const { shot, text } of found) {
      const pen = shot.note === 'penalti';
      if (!pen && /outside the box|long range|(more than|over) \d+ yards|direct free kick/i.test(text)) luar += 1;
      shots.push({
        d: pen ? 11 : shot.x, // lawan menyerang ke x = 0, jadi x = jarak dari gawang Juventus
        u: pen ? 34 : shot.y,
        xg: Math.round(shot.xg * 1000) / 1000,
        outcome: shot.outcome === 'goal' || shot.outcome === 'saved' || shot.outcome === 'blocked' ? shot.outcome : 'miss',
        info: `${shot.minute}' ${shot.player} (${m.opponent})`,
      });
    }
  };
  for (let i = 0; i < done.length; i += 6) await Promise.all(done.slice(i, i + 6).map(read));

  const { data, total } = await espnFinishedMatches({ withSummary: true });
  const kebobolan = BUCKETS.map((label) => ({ label, n: 0 }));
  for (const d of data) {
    const juveHome = d.general.homeTeam.id === JUVE_ID;
    for (const e of d.content.matchFacts.events.events) {
      if (e.isHome === juveHome) continue;
      kebobolan[Math.min(5, Math.max(0, Math.ceil(e.time / 15) - 1))].n += 1;
    }
  }

  const warnings: string[] = [];
  if (!matches) warnings.push('Komentar laga belum bisa dimuat dari ESPN.');
  else if (matches < total) warnings.push(`Data tembakan tersedia untuk ${matches} dari ${total} laga selesai.`);

  return {
    matches,
    shots,
    perLaga: matches ? shots.length / matches : 0,
    xgPerLaga: matches ? shots.reduce((n, s) => n + s.xg, 0) / matches : 0,
    luarKotak: shots.length ? luar / shots.length : 0,
    peluangEmas: shots.filter((s) => s.xg >= 0.3).length,
    kebobolan,
    warnings,
  };
}
