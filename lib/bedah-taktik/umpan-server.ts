// Statistik → Bedah Taktik → Jaringan umpan kunci. Sumber: komentar laga ESPN ("Assisted by ...").
// xG per tembakan adalah ESTIMASI dari zona di komentar, disetel ke xG FotMob bila ada.
import { JUVE_ID } from '../core/espn';
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import { norm } from '../analisa/pemain';
import type { Match } from '../core/types';
import { parseMinute, parseShot, scaleXg, type Shot } from '../pusat-laga/pusatlaga';
import { fetchXg } from '../statistik/xg-server';

export interface Kombinasi { dari: string; ke: string; n: number; xg: number }
export interface UmpanResponse { matches: number; total: number; pairs: Kombinasi[]; players: { name: string; pos: string }[] }

export async function fetchUmpan(): Promise<UmpanResponse> {
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const xg = await fetchXg().catch(() => null);
  const xgById = new Map((xg?.matches ?? []).map((m) => [m.id, m.xgFor]));

  const pairs = new Map<string, Kombinasi>();
  const roster = new Map<string, { name: string; pos: Map<string, number> }>();
  let matches = 0;

  const read = async (m: Match) => {
    const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
    const squad = (summary?.rosters ?? []).find((r: any) => String(r?.team?.id) === String(JUVE_ID));
    for (const p of squad?.roster ?? []) {
      const name = String(p?.athlete?.displayName ?? '');
      const pos = String(p?.position?.abbreviation ?? '');
      const e = roster.get(norm(name)) ?? { name, pos: new Map<string, number>() };
      if (pos && pos !== 'SUB') e.pos.set(pos, (e.pos.get(pos) ?? 0) + 1);
      roster.set(norm(name), e);
    }

    const found: { shot: Shot; from: string | null }[] = [];
    let adaTembakan = false;
    (summary?.commentary ?? []).forEach((x: any, i: number) => {
      const text = String(x?.text ?? '').trim();
      const shot = parseShot({ text, ...parseMinute(String(x?.time?.displayValue ?? '')) }, m.opponent, i);
      if (!shot) return;
      adaTembakan = true;
      if (shot.team !== 'juve') return;
      const a = /Assisted by (.+?)(?= with | following |[.,]|$)/i.exec(text);
      found.push({ shot, from: a ? a[1] : null });
    });
    if (!adaTembakan) return;
    matches += 1;
    scaleXg(found.map((f) => f.shot), { juve: xgById.get(m.id) ?? null });
    for (const { shot, from } of found) {
      if (!from) continue;
      const key = `${norm(from)}>${norm(shot.player)}`;
      const p = pairs.get(key) ?? { dari: from, ke: shot.player, n: 0, xg: 0 };
      p.n += 1;
      p.xg += shot.xg;
      pairs.set(key, p);
    }
  };
  for (let i = 0; i < done.length; i += 6) await Promise.all(done.slice(i, i + 6).map(read));

  const top = [...pairs.values()].sort((a, b) => b.xg - a.xg).slice(0, 8);
  const players = [...new Set(top.flatMap((p) => [p.dari, p.ke]))].map((name) => {
    const seen = [...(roster.get(norm(name))?.pos ?? [])].sort((a, b) => b[1] - a[1])[0];
    return { name, pos: seen?.[0] ?? '' };
  });
  return { matches, total: done.length, pairs: top, players };
}
