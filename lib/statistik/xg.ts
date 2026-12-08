// Statistik → xG: xG Juventus vs lawan per laga, dari peta tembakan FotMob (cara yang sama dengan Pola laga dan Kiper).
// Murni fungsi (tanpa fetch), aman dipakai di server maupun browser.

export interface XgTop {
  name: string;
  /** jumlah xG semua tembakannya di laga itu */
  xg: number | null;
  shots: number;
}

/** Hasil baca satu laga FotMob (sudut pandang Juventus). */
export interface XgDetail {
  xgFor: number;
  xgAgainst: number;
  shotsFor: number | null;
  shotsAgainst: number | null;
  onTargetFor: number | null;
  onTargetAgainst: number | null;
  /** penguasaan bola Juventus (%) */
  possession: number | null;
  top: XgTop | null;
}

/** Satu laga selesai: data laga dari ESPN + xG dari FotMob. Hanya laga yang punya xG. */
export interface XgMatch extends XgDetail {
  id: string;
  iso: string;
  /** slug ESPN, mis. ita.1 (dipakai filter kompetisi di halaman) */
  league: string;
  competition: string;
  opp: string;
  oppAbbr: string;
  home: boolean;
  gf: number;
  ga: number;
}

export interface XgResponse {
  /** urut dari laga paling awal */
  matches: XgMatch[];
  coverage: { games: number; withDetail: number; withXg: number };
  warnings: string[];
  updatedAt: string;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace('%', '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Pasangan [tuan rumah, tamu] dari satu baris statistik FotMob (cari berdasarkan key/judul di mana pun dalam `content.stats`). */
function pairOf(stats: any, keyRe: RegExp, titleRe: RegExp): [number, number] | null {
  let found: [number, number] | null = null;
  const walk = (n: any, depth: number) => {
    if (found || !n || typeof n !== 'object' || depth > 7) return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, depth + 1));
    if ((keyRe.test(String(n.key ?? '')) || titleRe.test(String(n.title ?? ''))) && Array.isArray(n.stats) && n.stats.length >= 2) {
      const a = num(n.stats[0]);
      const b = num(n.stats[1]);
      if (a != null && b != null) {
        found = [a, b];
        return;
      }
    }
    for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v, depth + 1);
  };
  walk(stats, 0);
  return found;
}

/**
 * Baca `matchDetails` FotMob. xG = jumlah expectedGoals semua tembakan (adu penalti tidak dihitung); bila peta tembakan
 * tidak ada, dipakai angka "Expected goals (xG)" di statistik tim. `home` = apakah Juventus tuan rumah (untuk urutan statistik).
 * null bila xG tidak bisa ditemukan sama sekali.
 */
export function parseXgDetail(detail: any, teamId: string, home: boolean): XgDetail | null {
  const content = detail?.content;
  const all: any[] = Array.isArray(content?.shotmap?.shots) ? content.shotmap.shots : [];
  // adu penalti dan gol bunuh diri bukan tembakan bernilai xG
  const shots = all.filter((s) => String(s?.period ?? '').toLowerCase() !== 'penaltyshootout' && s?.isFromPenaltyShootout !== true && s?.isOwnGoal !== true);
  const mine = shots.filter((s) => String(s?.teamId) === String(teamId));
  const theirs = shots.filter((s) => String(s?.teamId) !== String(teamId));
  const sumXg = (list: any[]) => list.reduce((n, s) => n + (num(s?.expectedGoals) ?? 0), 0);
  const onTarget = (list: any[]) => list.filter((s) => s?.isOnTarget === true || /^(goal|attemptsaved)$/i.test(String(s?.eventType ?? ''))).length;

  let xgFor: number | null = null;
  let xgAgainst: number | null = null;
  if (shots.length && shots.some((s) => num(s?.expectedGoals) != null)) {
    xgFor = sumXg(mine);
    xgAgainst = sumXg(theirs);
  } else {
    const p = pairOf(content?.stats, /^expected_goals$/i, /^expected goals( \(xg\))?$/i);
    if (p) {
      xgFor = home ? p[0] : p[1];
      xgAgainst = home ? p[1] : p[0];
    }
  }
  if (xgFor == null || xgAgainst == null) return null;

  // pemain dengan xG tertinggi di laga itu (seri → tembakan lebih banyak)
  const byPlayer = new Map<string, XgTop & { xg: number }>();
  for (const s of mine) {
    const key = String(s?.playerId ?? s?.playerName ?? '');
    const name = String(s?.playerName ?? '').trim();
    if (!key || !name) continue;
    const e = byPlayer.get(key) ?? { name, xg: 0, shots: 0 };
    e.xg += num(s?.expectedGoals) ?? 0;
    e.shots += 1;
    byPlayer.set(key, e);
  }
  const top = [...byPlayer.values()].sort((a, b) => b.xg - a.xg || b.shots - a.shots)[0] ?? null;

  const poss = pairOf(content?.stats, /^ballpossesion$|^ball_possession$/i, /^ball possession$/i);
  const hasShots = shots.length > 0;
  return {
    xgFor: r2(xgFor),
    xgAgainst: r2(xgAgainst),
    shotsFor: hasShots ? mine.length : null,
    shotsAgainst: hasShots ? theirs.length : null,
    onTargetFor: hasShots ? onTarget(mine) : null,
    onTargetAgainst: hasShots ? onTarget(theirs) : null,
    possession: poss ? (home ? poss[0] : poss[1]) : null,
    top: top ? { name: top.name, xg: r2(top.xg), shots: top.shots } : null,
  };
}

/* ---------- ringkasan & grafik ---------- */

export interface XgSummary {
  n: number;
  xgFor: number;
  xgAgainst: number;
  goals: number;
  conceded: number;
  perMatch: number | null;
  perMatchAgainst: number | null;
  /** gol dikurangi xG */
  diff: number;
  /** laga dengan xG Juventus lebih tinggi dari lawan */
  ahead: number;
  verdict: string;
}

/** Selisih gol–xG sampai ±2 dianggap wajar; di luar itu finishing tajam/kurang tajam. */
export const DIFF_TOLERANCE = 2;

export function summarize(list: XgMatch[]): XgSummary {
  const n = list.length;
  const xgFor = list.reduce((a, m) => a + m.xgFor, 0);
  const xgAgainst = list.reduce((a, m) => a + m.xgAgainst, 0);
  const goals = list.reduce((a, m) => a + m.gf, 0);
  const conceded = list.reduce((a, m) => a + m.ga, 0);
  const diff = goals - xgFor;
  return {
    n,
    xgFor,
    xgAgainst,
    goals,
    conceded,
    perMatch: n ? xgFor / n : null,
    perMatchAgainst: n ? xgAgainst / n : null,
    diff,
    ahead: list.filter((m) => m.xgFor > m.xgAgainst).length,
    verdict: !n ? '' : diff > DIFF_TOLERANCE ? 'mencetak di atas kualitas peluang' : diff < -DIFF_TOLERANCE ? 'kurang tajam dibanding kualitas peluang' : 'sesuai kualitas peluang',
  };
}

/** Batas atas sumbu grafik: kelipatan 0,5 di atas nilai tertinggi (minimal 1,0). */
export function chartMax(list: XgMatch[]): number {
  const top = Math.max(0, ...list.flatMap((m) => [m.xgFor, m.xgAgainst]));
  return Math.max(1, Math.ceil(top * 2) / 2);
}
