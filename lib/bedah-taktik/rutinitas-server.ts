// Statistik → Bedah Taktik → Rutinitas bola mati. Sumber: komentar laga ESPN.
// Tembakan Juventus dari sepak pojok, tendangan bebas, dan bola mati lain (penalti tidak dihitung).
// Pengambil = pemberi umpan di kalimat "Assisted by …"; untuk tendangan bebas langsung, penendangnya sendiri.
// Target = penembak di kotak penalti. xG per tembakan adalah ESTIMASI dari zona yang disebut komentar,
// lalu total xG tiap laga disetel ke xG resmi ESPN bila ada.
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import type { Match } from '../core/types';
import { parseMinute, parseShot, scaleXg, type Shot } from '../pusat-laga/pusatlaga';
import { spKindOf } from '../statistik/bola-mati-server';
import { fetchXg } from '../statistik/xg-server';

export interface PengambilRow {
  name: string;
  /** jumlah bola mati yang berujung tembakan */
  n: number;
}

export interface TargetRow {
  name: string;
  shots: number;
  heads: number;
  goals: number;
  xg: number;
}

export interface RutinitasResponse {
  matches: number;
  shots: number;
  goals: number;
  xg: number;
  xgPerShot: number;
  takers: PengambilRow[];
  targets: TargetRow[];
  warnings: string[];
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
const r2 = (n: number) => Math.round(n * 100) / 100;

export async function fetchRutinitas(): Promise<RutinitasResponse> {
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const xg = await fetchXg().catch(() => null);
  const xgById = new Map((xg?.matches ?? []).map((m) => [m.id, { juve: m.xgFor, opp: m.xgAgainst }]));

  const takers = new Map<string, PengambilRow>();
  const targets = new Map<string, TargetRow>();
  let matches = 0;
  let shots = 0;
  let goals = 0;
  let xgSum = 0;

  const read = async (m: Match) => {
    const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
    const comments: any[] = summary?.commentary ?? [];
    const found: { shot: Shot; text: string }[] = [];
    comments.forEach((x, i) => {
      const text = String(x?.text ?? '').trim();
      const shot = parseShot({ text, ...parseMinute(String(x?.time?.displayValue ?? '')) }, m.opponent, i);
      if (shot) found.push({ shot, text });
    });
    if (!found.length) return;
    matches += 1;
    const f = xgById.get(m.id);
    scaleXg(found.map((s) => s.shot), { juve: f?.juve ?? null, opp: f?.opp ?? null });

    for (const { shot, text } of found) {
      if (shot.team !== 'juve') continue;
      const kind = spKindOf(text);
      if (!kind || kind === 'penalty') continue;

      shots += 1;
      xgSum += shot.xg;
      if (shot.outcome === 'goal') goals += 1;

      const assist = /Assisted by\s+(.+?)(?:\s+with\b|\s+following\b|\.|$)/i.exec(text)?.[1]?.trim();
      const taker = assist || (kind === 'freekick' ? shot.player : '');
      if (taker) {
        const row = takers.get(norm(taker)) ?? { name: taker, n: 0 };
        row.n += 1;
        takers.set(norm(taker), row);
      }

      // tendangan bebas langsung: penendang = penembak, jadi bukan "target" di kotak
      if (kind === 'freekick' && !assist) continue;
      const row = targets.get(norm(shot.player)) ?? { name: shot.player, shots: 0, heads: 0, goals: 0, xg: 0 };
      row.shots += 1;
      if (/header/i.test(text)) row.heads += 1;
      if (shot.outcome === 'goal') row.goals += 1;
      row.xg += shot.xg;
      targets.set(norm(shot.player), row);
    }
  };
  for (let i = 0; i < done.length; i += 6) await Promise.all(done.slice(i, i + 6).map(read));

  const warnings: string[] = [];
  if (!matches) warnings.push('Komentar laga belum bisa dimuat dari ESPN.');
  else if (matches < done.length) warnings.push(`Komentar tersedia untuk ${matches} dari ${done.length} laga selesai.`);
  else if (!shots) warnings.push('Belum ada tembakan dari bola mati di komentar laga.');

  return {
    matches,
    shots,
    goals,
    xg: r2(xgSum),
    xgPerShot: shots ? xgSum / shots : 0,
    takers: [...takers.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).slice(0, 5),
    targets: [...targets.values()]
      .map((t) => ({ ...t, xg: r2(t.xg) }))
      .sort((a, b) => b.xg - a.xg || b.shots - a.shots)
      .slice(0, 6),
    warnings,
  };
}
