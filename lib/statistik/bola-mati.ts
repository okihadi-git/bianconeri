// Statistik → Bola mati: siapa yang menembak dari bola mati dan seberapa berbahaya, dari peta tembakan FotMob.
// Murni fungsi (tanpa fetch), aman dipakai di server maupun browser. Jenis situasi memakai kindOf dari Analitik → Bola mati.
import { kindOf, SET_PIECE, type Kind } from '../analitik/bolamati';

export type SpKind = Extract<Kind, 'corner' | 'freekick' | 'other' | 'penalty'>;
export const SP_KINDS: { key: SpKind; label: string }[] = [
  { key: 'corner', label: 'Sepak pojok' },
  { key: 'freekick', label: 'Tendangan bebas langsung' },
  { key: 'other', label: 'Bola mati lain' },
  { key: 'penalty', label: 'Penalti' },
];

export interface SpShot {
  /** true = tembakan Juventus, false = tembakan lawan */
  mine: boolean;
  kind: SpKind;
  goal: boolean;
  onTarget: boolean;
  xg: number;
  playerId: string;
  name: string;
}

export interface SpMatch {
  id: string;
  /** slug ESPN, mis. ita.1 (dipakai filter kompetisi di halaman) */
  league: string;
  shots: SpShot[];
}

export interface SpPlayer {
  id: string;
  name: string;
  shots: number;
  goals: number;
  onTarget: number;
  xg: number;
  byKind: Record<SpKind, number>;
  /** gol per jenis, khusus penalti dipakai untuk "penalti masuk" */
  goalsByKind: Record<SpKind, number>;
}

export interface SpKindRow {
  kind: SpKind;
  label: string;
  shotsFor: number;
  goalsFor: number;
  xgFor: number;
  shotsAgainst: number;
  goalsAgainst: number;
  xgAgainst: number;
}

export interface SpSummary {
  matches: number;
  shotsFor: number;
  goalsFor: number;
  xgFor: number;
  onTargetFor: number;
  shotsAgainst: number;
  goalsAgainst: number;
  xgAgainst: number;
  byKind: SpKindRow[];
  players: SpPlayer[];
}

export interface BolaMatiStatResponse {
  matches: SpMatch[];
  coverage: { games: number; withDetail: number; withShots: number };
  warnings: string[];
  updatedAt: string;
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const zeroKinds = (): Record<SpKind, number> => ({ corner: 0, freekick: 0, other: 0, penalty: 0 });

/** Semua tembakan bola mati (kedua tim) dalam satu laga FotMob. Null bila peta tembakan tidak ada atau Juventus tidak ditemukan. */
export function parseSpShots(data: any, teamId: string): SpShot[] | null {
  const list: any[] = Array.isArray(data?.content?.shotmap?.shots) ? data.content.shotmap.shots : [];
  if (!list.length) return null;
  const home = String(data?.general?.homeTeam?.id ?? '');
  const away = String(data?.general?.awayTeam?.id ?? '');
  if (teamId !== home && teamId !== away) return null;

  const out: SpShot[] = [];
  for (const s of list) {
    if (s?.isOwnGoal || /own/i.test(String(s?.eventType ?? ''))) continue; // gol bunuh diri bukan tembakan pemain
    if (/shootout/i.test(String(s?.period ?? ''))) continue; // adu penalti tidak dihitung
    const kind = kindOf(String(s?.situation ?? ''));
    if (!kind || !SET_PIECE.includes(kind)) continue;
    const ev = String(s?.eventType ?? '');
    const goal = /^goal$/i.test(ev);
    out.push({
      mine: String(s?.teamId) === teamId,
      kind: kind as SpKind,
      goal,
      onTarget: goal || s?.isOnTarget === true || /saved/i.test(ev),
      xg: num(s?.expectedGoals),
      playerId: String(s?.playerId ?? ''),
      name: String(s?.playerName ?? '').trim(),
    });
  }
  return out;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function summarizeSp(matches: SpMatch[]): SpSummary {
  const kinds = new Map<SpKind, SpKindRow>(SP_KINDS.map((k) => [k.key, { kind: k.key, label: k.label, shotsFor: 0, goalsFor: 0, xgFor: 0, shotsAgainst: 0, goalsAgainst: 0, xgAgainst: 0 }]));
  const players = new Map<string, SpPlayer>();
  let onTargetFor = 0;

  for (const m of matches) {
    for (const s of m.shots) {
      const row = kinds.get(s.kind)!;
      if (s.mine) {
        row.shotsFor += 1;
        row.xgFor += s.xg;
        if (s.goal) row.goalsFor += 1;
        if (s.onTarget) onTargetFor += 1;
        if (!s.name) continue;
        const key = s.playerId || s.name;
        const p = players.get(key) ?? { id: key, name: s.name, shots: 0, goals: 0, onTarget: 0, xg: 0, byKind: zeroKinds(), goalsByKind: zeroKinds() };
        p.shots += 1;
        p.xg += s.xg;
        p.byKind[s.kind] += 1;
        if (s.goal) {
          p.goals += 1;
          p.goalsByKind[s.kind] += 1;
        }
        if (s.onTarget) p.onTarget += 1;
        players.set(key, p);
      } else {
        row.shotsAgainst += 1;
        row.xgAgainst += s.xg;
        if (s.goal) row.goalsAgainst += 1;
      }
    }
  }

  const byKind = [...kinds.values()].map((r) => ({ ...r, xgFor: r2(r.xgFor), xgAgainst: r2(r.xgAgainst) }));
  const sum = (f: (r: SpKindRow) => number) => byKind.reduce((n, r) => n + f(r), 0);
  return {
    matches: matches.length,
    shotsFor: sum((r) => r.shotsFor),
    goalsFor: sum((r) => r.goalsFor),
    xgFor: r2(sum((r) => r.xgFor)),
    onTargetFor,
    shotsAgainst: sum((r) => r.shotsAgainst),
    goalsAgainst: sum((r) => r.goalsAgainst),
    xgAgainst: r2(sum((r) => r.xgAgainst)),
    byKind,
    players: [...players.values()].map((p) => ({ ...p, xg: r2(p.xg) })).sort((a, b) => b.goals - a.goals || b.xg - a.xg || b.shots - a.shots || a.name.localeCompare(b.name)),
  };
}
