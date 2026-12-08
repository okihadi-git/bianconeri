// Analisa → Pemain: form terkini pemain (rating estimasi 5 laga terakhir vs rata-rata musim) dan kontribusi gol per 90 menit.
// Murni fungsi atas PlayerStatsResponse. Rating bukan data resmi: estimasi dari statistik ESPN (lib/core/ratings.ts).
import type { PlayerRow, PosGroup } from '../pemain/playerstats';

export const FORM_WINDOW = 5;
/** minimal laga dengan rating agar pemain masuk daftar, dan minimal menit agar G+A/90 dipakai */
export const MIN_RATED = 4;
export const MIN_MINUTES_P90 = 270;
/** selisih rating (form − rata-rata musim) yang dianggap naik/turun */
export const TREND_EDGE = 0.2;

export interface FormRow {
  id: string;
  name: string;
  group: PosGroup;
  pos: string;
  photo?: string;
  rated: number;
  seasonAvg: number;
  /** rata-rata FORM_WINDOW laga terakhir yang ia mainkan */
  formAvg: number;
  /** formAvg − rata-rata laga sebelum itu (null bila belum ada laga sebelumnya) */
  delta: number | null;
  last: number[];
  minutes: number;
  goals: number;
  assists: number | null;
  /** (gol + assist) per 90 menit; null bila menit < MIN_MINUTES_P90 atau assist tidak dilaporkan */
  ga90: number | null;
  /** berapa kali rating tertinggi di antara pemain Juventus */
  best: number;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function buildForm(players: PlayerRow[]): FormRow[] {
  const out: FormRow[] = [];
  for (const p of players) {
    const rs = (p.ratings ?? [])
      .filter((r) => r.rating != null && r.minutes >= 20)
      .sort((a, b) => a.iso.localeCompare(b.iso));
    if (rs.length < MIN_RATED) continue;
    const vals = rs.map((r) => r.rating as number);
    const last = vals.slice(-FORM_WINDOW);
    const before = vals.slice(0, -FORM_WINDOW);
    const lines = Object.values(p.by);
    const minutes = lines.reduce((n, l) => n + l.minutes, 0);
    const goals = lines.reduce((n, l) => n + l.goals, 0);
    const reported = lines.filter((l) => l.assists != null);
    const assists = reported.length ? reported.reduce((n, l) => n + (l.assists as number), 0) : null;
    out.push({
      id: p.id,
      name: p.name,
      group: p.group,
      pos: p.pos,
      photo: p.photo,
      rated: vals.length,
      seasonAvg: avg(vals),
      formAvg: avg(last),
      delta: before.length ? avg(last) - avg(before) : null,
      last,
      minutes,
      goals,
      assists,
      ga90: minutes >= MIN_MINUTES_P90 && assists != null ? ((goals + assists) / minutes) * 90 : null,
      best: rs.filter((r) => r.best).length,
    });
  }
  return out.sort((a, b) => b.formAvg - a.formAvg || b.minutes - a.minutes);
}

export interface Highlights {
  hot: FormRow | null;
  rising: FormRow | null;
  falling: FormRow | null;
  mvp: FormRow | null;
}

export function highlights(rows: FormRow[]): Highlights {
  const pick = (f: (r: FormRow) => number | null, dir: 1 | -1, ok: (v: number) => boolean) => {
    let best: FormRow | null = null;
    let bv = 0;
    for (const r of rows) {
      const v = f(r);
      if (v == null || !ok(v)) continue;
      if (best == null || (v - bv) * dir > 0) {
        best = r;
        bv = v;
      }
    }
    return best;
  };
  return {
    hot: pick((r) => r.formAvg, 1, () => true),
    rising: pick((r) => r.delta, 1, (v) => v >= TREND_EDGE),
    falling: pick((r) => r.delta, -1, (v) => v <= -TREND_EDGE),
    mvp: pick((r) => r.best, 1, (v) => v > 0),
  };
}
