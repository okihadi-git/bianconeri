// Analisa → Pola laga: ringkasan dari PolaGame (murni, aman dipakai di browser). Tidak ada angka yang tidak berasal dari data.
import type { PolaGame, PolaGoal } from './pola';

export const BUCKETS = [
  { label: '1–15', from: 1, to: 15 },
  { label: '16–30', from: 16, to: 30 },
  { label: '31–45+', from: 31, to: 45 },
  { label: '46–60', from: 46, to: 60 },
  { label: '61–75', from: 61, to: 75 },
  { label: '76–90+', from: 76, to: 999 },
] as const;

export interface Record3 {
  n: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
}

export interface PolaSummary {
  n: number;
  /** laga dengan menit gol yang cocok dengan skor akhir */
  timelineN: number;
  total: Record3;
  buckets: { label: string; f: number; a: number }[];
  halves: { f1: number; a1: number; f2: number; a2: number };
  late: { f: number; a: number };
  /** hasil bila Juventus mencetak gol pertama / kebobolan lebih dulu (hanya laga dengan timeline valid) */
  scoredFirst: Record3;
  concededFirst: Record3;
  goalless: number;
  home: Record3;
  away: Record3;
  /** lawan Serie A menurut peringkat klasemen sekarang */
  tiers: { label: string; rec: Record3 }[];
  xg: { n: number; f: number; a: number; goals: number; conceded: number } | null;
}

const rec = (): Record3 => ({ n: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
function add(r: Record3, g: PolaGame) {
  r.n += 1;
  r.gf += g.gf;
  r.ga += g.ga;
  if (g.gf > g.ga) {
    r.w += 1;
    r.pts += 3;
  } else if (g.gf === g.ga) {
    r.d += 1;
    r.pts += 1;
  } else r.l += 1;
}

const TIERS = [
  { label: 'Papan atas (1–6)', from: 1, to: 6 },
  { label: 'Papan tengah (7–14)', from: 7, to: 14 },
  { label: 'Papan bawah (15–20)', from: 15, to: 20 },
];

export const ppg = (r: Record3) => (r.n ? r.pts / r.n : null);

export function summarizePola(games: PolaGame[], positions: Record<string, number>): PolaSummary {
  const total = rec();
  const home = rec();
  const away = rec();
  const scoredFirst = rec();
  const concededFirst = rec();
  const tierRecs = TIERS.map((t) => ({ label: t.label, rec: rec() }));
  const buckets = BUCKETS.map((b) => ({ label: b.label, f: 0, a: 0 }));
  const halves = { f1: 0, a1: 0, f2: 0, a2: 0 };
  const late = { f: 0, a: 0 };
  let goalless = 0;
  let timelineN = 0;
  const xg = { n: 0, f: 0, a: 0, goals: 0, conceded: 0 };

  for (const g of games) {
    add(total, g);
    add(g.home ? home : away, g);
    const pos = g.league === 'ita.1' ? positions[g.oppId] : undefined;
    if (pos != null) {
      const i = TIERS.findIndex((t) => pos >= t.from && pos <= t.to);
      if (i >= 0) add(tierRecs[i].rec, g);
    }
    if (g.xgFor != null && g.xgAgainst != null) {
      xg.n += 1;
      xg.f += g.xgFor;
      xg.a += g.xgAgainst;
      xg.goals += g.gf;
      xg.conceded += g.ga;
    }
    if (!g.timeline) continue;
    timelineN += 1;
    const goals: PolaGoal[] = g.goals.filter((x) => x.min > 0);
    for (const x of goals) {
      const b = buckets[BUCKETS.findIndex((k) => x.min >= k.from && x.min <= k.to)];
      if (b) x.mine ? (b.f += 1) : (b.a += 1);
      if (x.min <= 45) x.mine ? (halves.f1 += 1) : (halves.a1 += 1);
      else x.mine ? (halves.f2 += 1) : (halves.a2 += 1);
      if (x.min >= 76) x.mine ? (late.f += 1) : (late.a += 1);
    }
    if (g.gf + g.ga === 0) goalless += 1;
    else if (goals.length) add(goals[0].mine ? scoredFirst : concededFirst, g);
  }

  return {
    n: games.length,
    timelineN,
    total,
    buckets,
    halves,
    late,
    scoredFirst,
    concededFirst,
    goalless,
    home,
    away,
    tiers: tierRecs,
    xg: xg.n ? xg : null,
  };
}
