// Analitik → Peluang diciptakan Juventus. Komentar laga ESPN ("Assisted by …") digabung dengan xG tim ESPN + database gaji (opsional).
// getJson dan finishedFixtureIds di bawah masih dipakai modul lain.
import { fetchFotmob } from '../core/squad';
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import type { Match } from '../core/types';
import { parseMinute, parseShot, scaleXg, type Shot } from '../pusat-laga/pusatlaga';
import { fetchXg } from '../statistik/xg-server';
import { fetchSalaries } from '../pemain/salaries-server';
import { salaryFrom, yearlyOf } from '../pemain/salaries';
import { aggregate, type KreatorResponse, type MatchChance, type PlayerMatchLine } from './kreator';
import { leagueIdOf } from './espn-source';

const HEADERS = {
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Referer: 'https://www.fotmob.com/',
  Origin: 'https://www.fotmob.com',
};

export async function getJson(url: string, revalidate: number): Promise<any | null> {
  // Dicoba dua kali (jeda singkat) karena FotMob kadang menolak permintaan pertama; alasan gagal dicatat di log server.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, next: { revalidate }, signal: AbortSignal.timeout(10_000) });
      if (res.ok) return await res.json();
      console.error(`[fotmob] ${res.status} ${url}`);
      if (res.status !== 429 && res.status < 500) return null;
    } catch (e) {
      console.error(`[fotmob] gagal ${url}: ${(e as Error)?.message}`);
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  return null;
}

/** Semua laga Juventus yang sudah selesai di data tim FotMob (tanpa asumsi letak cabangnya). */
export function finishedFixtureIds(team: any): { id: string; t: number }[] {
  const out = new Map<string, number>();
  const walk = (n: any, depth = 0) => {
    if (!n || typeof n !== 'object' || depth > 8) return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, depth + 1));
    const t = new Date(n?.status?.utcTime ?? '').getTime();
    if (n?.id != null && Number.isFinite(t) && (n.home || n.away) && n.status?.finished === true && !n.status?.cancelled) out.set(String(n.id), t);
    for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v, depth + 1);
  };
  walk(team);
  return [...out.entries()].map(([id, t]) => ({ id, t })).sort((a, b) => a.t - b.t);
}

const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Cara peluang tercipta, dari kalimat "Assisted by …". Urutan penting: situasi dulu, baru jenis umpan. */
export function passType(text: string): string {
  if (/following a corner/i.test(text)) return 'Sepak pojok';
  if (/fast break/i.test(text)) return 'Serangan balik';
  if (/set.piece|free kick/i.test(text)) return 'Bola mati';
  if (/with a cross/i.test(text)) return 'Umpan silang';
  if (/through ball/i.test(text)) return 'Umpan terobosan';
  if (/headed pass/i.test(text)) return 'Umpan sundulan';
  return 'Umpan biasa';
}

/** Satu laga → peluang yang diciptakan pemain Juventus. `teamXg` = xG resmi ESPN (bila ada) untuk menyetel estimasi per tembakan. */
export function parseChances(comments: any[], opponent: string, teamXg: number | null): { players: PlayerMatchLine[]; situations: Record<string, number> } {
  const found: { shot: Shot; text: string }[] = [];
  comments.forEach((x, i) => {
    const text = String(x?.text ?? '').trim();
    const shot = parseShot({ text, ...parseMinute(String(x?.time?.displayValue ?? '')) }, opponent, i);
    if (shot?.team === 'juve') found.push({ shot, text });
  });
  scaleXg(found.map((f) => f.shot), { juve: teamXg });

  const by = new Map<string, PlayerMatchLine>();
  const situations: Record<string, number> = {};
  for (const { shot, text } of found) {
    const name = /Assisted by\s+(.+?)(?:\s+with\b|\s+following\b|\.|$)/i.exec(text)?.[1]?.trim();
    if (!name) continue;
    const type = passType(text);
    const p = by.get(norm(name)) ?? { id: norm(name), name, chances: 0, xa: 0, assists: 0, big: 0, types: {} as Record<string, number> };
    p.chances = (p.chances ?? 0) + 1;
    p.xa = (p.xa ?? 0) + shot.xg;
    if (shot.outcome === 'goal') p.assists = (p.assists ?? 0) + 1;
    if (shot.xg >= 0.3) p.big = (p.big ?? 0) + 1;
    p.types![type] = (p.types![type] ?? 0) + 1;
    situations[type] = (situations[type] ?? 0) + 1;
    by.set(p.id, p);
  }
  return { players: [...by.values()], situations };
}

export async function fetchKreator(comp = 'all'): Promise<KreatorResponse> {
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const xg = await fetchXg().catch(() => null);
  const xgById = new Map((xg?.matches ?? []).map((m) => [m.id, m.xgFor]));

  const read = async (m: Match): Promise<MatchChance | null> => {
    const summary: any = await fetchSummary(m.league, m.id, false).catch(() => null);
    const comments: any[] = summary?.commentary ?? [];
    if (!comments.length) return null;
    return { id: m.id, leagueId: leagueIdOf(m.league), leagueName: m.competition, ...parseChances(comments, m.opponent, xgById.get(m.id) ?? null) };
  };
  const found: (MatchChance | null)[] = [];
  for (let i = 0; i < done.length; i += 6) found.push(...(await Promise.all(done.slice(i, i + 6).map(read))));
  const matches = found.filter((m): m is MatchChance => m !== null);

  const warnings: string[] = [];
  if (!matches.length) warnings.push('Komentar laga belum bisa dimuat dari ESPN.');
  else if (matches.length < done.length) warnings.push(`Komentar tersedia untuk ${matches.length} dari ${done.length} laga selesai.`);
  const noXg = matches.filter((m) => !xgById.has(m.id)).length;
  if (matches.length && noXg) warnings.push(`${noXg} laga tanpa xG tim dari ESPN, xA-nya murni estimasi.`);

  const compMap = new Map<string, { id: string; name: string; matches: number }>();
  for (const m of matches) {
    const c = compMap.get(m.leagueId) ?? { id: m.leagueId, name: m.leagueName, matches: 0 };
    c.matches += 1;
    compMap.set(m.leagueId, c);
  }
  const competitions = [...compMap.values()].sort((a, b) => b.matches - a.matches);
  const picked = comp === 'all' ? matches : matches.filter((m) => m.leagueId === comp);

  // Foto saja (opsional): kalau gagal, kartu memakai inisial.
  const squad = await fetchFotmob().catch(() => null);
  const photos = new Map((squad?.players ?? []).map((p) => [norm(p.name), p.photo]));
  // Database gaji dipakai bila ada; kalau tidak, kolom gaji kosong.
  const salaries = await fetchSalaries().catch(() => null);
  const salaryOf = (p: { name: string }) => {
    const s = salaryFrom(salaries, { name: p.name, ids: {} });
    return s ? yearlyOf(s) : null;
  };

  const body = aggregate(picked, { photo: (id) => photos.get(id) ?? '', salaryOf });
  return { ...body, competitions, comp, warnings, updatedAt: new Date().toISOString() };
}
