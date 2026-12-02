// Analitik → sumber data cadangan dari ESPN (publik, tanpa kunci), dipakai karena FotMob membalas 401 dari server.
// Pendekatan: laga ESPN diubah ke bentuk "matchDetails" yang sudah dipahami parser Analitik (parseMatchFlow, parseMatchResult,
// parseMatchPadat, parseMatchPossession), jadi logika hitung dan UI tidak perlu diubah.
// Yang TIDAK ada di ESPN: xG, koordinat tembakan, umpan kunci/xA. Bagian itu null dan parser sudah menanganinya.
import { COMPETITIONS, ESPN_BASE, JUVE_ID, eventState, toNum } from '../core/espn';
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';

/** Nama kompetisi dalam bahasa Inggris, sama seperti yang sebelumnya dikirim FotMob (dipakai pencocokan nama di parser). */
const LEAGUE_NAME: Record<string, string> = {
  'ita.1': 'Serie A',
  'uefa.europa': 'Europa League',
  'uefa.champions': 'Champions League',
  'ita.coppa_italia': 'Coppa Italia',
  'ita.super_cup': 'Supercoppa Italiana',
};

/** id kompetisi aman untuk query string (route membuang karakter selain huruf, angka, _ dan -). */
export const leagueIdOf = (slug: string) => slug.replace(/[^\w-]/g, '-');

/** "45'+2'" → { time: 45, over: 2 }; "67'" → { time: 67, over: 0 }. Null bila tidak terbaca. */
export function parseClock(raw: unknown): { time: number; over: number } | null {
  const s = String(raw ?? '').replace(/[′’]/g, "'");
  const m = /^\s*(\d{1,3})\s*'?\s*(?:\+\s*(\d{1,2}))?/.exec(s);
  if (!m) return null;
  return { time: Number(m[1]), over: m[2] ? Number(m[2]) : 0 };
}

interface RawGoal {
  teamId: string;
  own: boolean;
  time: number;
  over: number;
  sec: number;
  who: string;
  whoId: string;
  assist: string;
}

const normName = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
const tick = (s: unknown) => String(s ?? '').replace(/[′’]/g, "'").trim();

/** Gol dari `details` scoreboard ESPN (hanya gol resmi, bukan adu penalti), urut waktu. */
function goalsFromDetails(comp: any): RawGoal[] {
  const out: RawGoal[] = [];
  for (const d of comp?.details ?? []) {
    if (!d?.scoringPlay) continue;
    if (/shootout/i.test(String(d?.type?.text ?? ''))) continue;
    const c = parseClock(d?.clock?.displayValue);
    if (!c || c.time > 130) continue;
    out.push({
      teamId: String(d?.team?.id ?? ''),
      own: Boolean(d?.ownGoal),
      time: c.time,
      over: c.over,
      sec: Number.isFinite(Number(d?.clock?.value)) ? Number(d.clock.value) : (c.time + c.over / 100) * 60,
      who: String(d?.athletesInvolved?.[0]?.displayName ?? d?.athletesInvolved?.[0]?.shortName ?? '').trim(),
      whoId: String(d?.athletesInvolved?.[0]?.id ?? ''),
      assist: '',
    });
  }
  return out.sort((a, b) => a.sec - b.sec);
}

/** Gol dari `keyEvents` summary ESPN: sama seperti details, ditambah id pencetak dan nama pemberi assist. */
function goalsFromKeyEvents(summary: any): RawGoal[] {
  const out: RawGoal[] = [];
  for (const e of Array.isArray(summary?.keyEvents) ? summary.keyEvents : []) {
    if (!e?.scoringPlay) continue;
    if (Number(e?.period?.number ?? 0) >= 5) continue; // adu penalti
    const c = parseClock(tick(e?.clock?.displayValue));
    if (!c || c.time > 130) continue;
    const text = String(e?.text ?? '');
    const kind = `${e?.type?.type ?? ''} ${e?.type?.text ?? ''}`;
    const assist = /assisted by\s+(.+?)(?:\s+with\b|\s+following\b|\s+from\b|\.|$)/i.exec(text)?.[1] ?? '';
    out.push({
      teamId: String(e?.team?.id ?? ''),
      own: /own.?goal/i.test(kind) || /own goal/i.test(text),
      time: c.time,
      over: c.over,
      sec: Number.isFinite(Number(e?.clock?.value)) ? Number(e.clock.value) : (c.time + c.over / 100) * 60,
      who: String(e?.participants?.[0]?.athlete?.displayName ?? '').trim(),
      whoId: String(e?.participants?.[0]?.athlete?.id ?? ''),
      assist: assist.trim(),
    });
  }
  return out.sort((a, b) => a.sec - b.sec);
}

/**
 * Susun kejadian gol berformat FotMob. Gol bunuh diri: ESPN kadang mencatatnya atas tim pelaku, kadang atas tim penerima,
 * jadi kedua kemungkinan dicoba dan dipilih yang jumlah golnya cocok dengan skor akhir. `ok` = jumlah gol cocok dengan skor akhir.
 */
function fotmobEvents(raw: RawGoal[], homeId: string, hs: number, as: number): { events: any[]; ok: boolean } {
  const build = (flipOwn: boolean) => {
    let h = 0;
    let a = 0;
    const events = raw.map((g) => {
      const isHome = (g.teamId === homeId) !== (g.own && flipOwn);
      if (isHome) h += 1;
      else a += 1;
      return {
        type: 'Goal',
        time: g.time,
        overloadTime: g.over || null,
        isHome,
        homeScore: h,
        awayScore: a,
        ownGoal: g.own,
        player: { name: g.who, id: g.whoId || undefined },
        assistStr: g.assist || undefined,
      };
    });
    return { events, ok: h === hs && a === as };
  };
  const first = build(false);
  if (first.ok) return first;
  if (raw.some((g) => g.own)) {
    const second = build(true);
    if (second.ok) return second;
  }
  return first;
}

/** Pilih daftar gol yang cocok dengan skor akhir: keyEvents (lebih lengkap) dulu, lalu details scoreboard. */
function pickGoalEvents(comp: any, summary: any | null, homeId: string, hs: number, as: number): any[] {
  const candidates = [summary ? goalsFromKeyEvents(summary) : [], goalsFromDetails(comp)].filter((c) => c.length || hs + as === 0);
  let fallback: any[] | null = null;
  for (const raw of candidates) {
    const r = fotmobEvents(raw, homeId, hs, as);
    if (r.ok) return r.events;
    fallback = fallback ?? r.events;
  }
  return fallback ?? [];
}

/* ---------- susunan pemain & menit main (summary ESPN) ---------- */

export interface EspnLineup {
  side: 'home' | 'away';
  /** mis. "4-2-3-1"; kosong bila ESPN tidak mengirim */
  formation: string;
  starters: { id: string; name: string }[];
  subs: { id: string; name: string; timeSubbedOn: number | null }[];
  /** menit bermain per pemain Juventus (tanpa tambahan waktu) */
  minutes: { id: string; name: string; minutes: number }[];
}

/** Susunan Juventus dari summary ESPN: siapa starter, siapa masuk menit berapa, menit main tiap pemain. Null bila tidak ada. */
export function parseSummaryLineup(summary: any, homeIsJuve: boolean, duration: number): EspnLineup | null {
  const roster = (Array.isArray(summary?.rosters) ? summary.rosters : []).find((r: any) => String(r?.team?.id) === JUVE_ID);
  const all: any[] = Array.isArray(roster?.roster) ? roster.roster : [];
  if (!all.length) return null;

  const people = all
    .map((p) => ({ id: String(p?.athlete?.id ?? ''), name: String(p?.athlete?.displayName ?? p?.athlete?.shortName ?? '').trim(), starter: p?.starter === true }))
    .filter((p) => p.id && p.name);
  const byName = new Map(people.map((p) => [normName(p.name), p]));
  const byId = new Map(people.map((p) => [p.id, p]));

  const on = new Map<string, number>();
  const off = new Map<string, number>();
  for (const e of Array.isArray(summary?.keyEvents) ? summary.keyEvents : []) {
    if (String(e?.team?.id ?? '') !== JUVE_ID) continue;
    const kind = `${e?.type?.type ?? ''} ${e?.type?.text ?? ''}`.toLowerCase();
    const c = parseClock(tick(e?.clock?.displayValue));
    if (!c) continue;
    if (/substitution/.test(kind)) {
      const m = /\.\s*(.+?)\s+replaces\s+(.+?)(?:\s+because\b.*|\.\s*$|$)/i.exec(String(e?.text ?? ''));
      const p0 = String(e?.participants?.[0]?.athlete?.id ?? '');
      const p1 = String(e?.participants?.[1]?.athlete?.id ?? '');
      const inP = (m && byName.get(normName(m[1]))) || byId.get(p0);
      const outP = (m && byName.get(normName(m[2]))) || byId.get(p1);
      if (inP) on.set(inP.id, c.time);
      if (outP) off.set(outP.id, c.time);
    } else if (/red.?card|yellow.?red|second.?yellow/.test(kind)) {
      const p = byId.get(String(e?.participants?.[0]?.athlete?.id ?? ''));
      if (p) off.set(p.id, Math.min(off.get(p.id) ?? duration, c.time));
    }
  }

  const minutes: EspnLineup['minutes'] = [];
  for (const p of people) {
    const from = p.starter ? 0 : on.get(p.id);
    if (from == null) continue; // tidak masuk lapangan
    const to = Math.max(from, Math.min(duration, off.get(p.id) ?? duration));
    if (to - from > 0) minutes.push({ id: p.id, name: p.name, minutes: to - from });
  }

  const fm = String(roster?.formation?.name ?? roster?.formation ?? '').trim();
  return {
    side: homeIsJuve ? 'home' : 'away',
    formation: /^\d(-\d){2,4}$/.test(fm) ? fm : '',
    starters: people.filter((p) => p.starter).map((p) => ({ id: p.id, name: p.name })),
    subs: people.filter((p) => !p.starter).map((p) => ({ id: p.id, name: p.name, timeSubbedOn: on.get(p.id) ?? null })),
    minutes,
  };
}

function shortReason(event: any): string {
  const t = event?.competitions?.[0]?.status?.type ?? event?.status?.type ?? {};
  const d = `${t.detail ?? ''} ${t.shortDetail ?? ''} ${t.description ?? ''}`;
  if (/pen/i.test(d)) return 'PEN';
  if (/aet|extra/i.test(d)) return 'AET';
  return 'FT';
}

/** Ubah satu event ESPN yang sudah selesai menjadi objek berbentuk matchDetails FotMob. Null bila bukan laga Juventus. */
export function toMatchData(event: any, summary: any | null = null): any | null {
  const comp = event?.competitions?.[0];
  const competitors: any[] = comp?.competitors ?? [];
  const home = competitors.find((c) => c?.homeAway === 'home');
  const away = competitors.find((c) => c?.homeAway === 'away');
  if (!home || !away) return null;
  if (String(home?.team?.id) !== JUVE_ID && String(away?.team?.id) !== JUVE_ID) return null;

  const slug = String(event?._league ?? '');
  const hs = toNum(home?.score);
  const as = toNum(away?.score);
  const homeId = String(home?.team?.id);
  const reason = shortReason(event);
  const duration = reason === 'FT' ? 90 : 120;
  const lineup = summary ? parseSummaryLineup(summary, homeId === JUVE_ID, duration) : null;

  // statistik laga dari summary ESPN (opsional): penguasaan bola
  const stats: any[] = [];
  const boxTeams: any[] = summary?.boxscore?.teams ?? [];
  const stat = (teamId: string, name: string) => {
    const t = boxTeams.find((x) => String(x?.team?.id) === teamId);
    const v = t?.statistics?.find((s: any) => s?.name === name)?.displayValue;
    const n = parseFloat(String(v ?? '').replace('%', ''));
    return Number.isFinite(n) ? n : null;
  };
  const awayId = String(away?.team?.id);
  const ph = stat(homeId, 'possessionPct');
  const pa = stat(awayId, 'possessionPct');
  if (ph != null && pa != null) stats.push({ key: 'ball_possession', title: 'Ball possession', stats: [ph, pa] });
  const fh = stat(homeId, 'foulsCommitted');
  const fa = stat(awayId, 'foulsCommitted');
  if (fh != null && fa != null) stats.push({ key: 'fouls', title: 'Fouls', stats: [fh, fa] });

  return {
    general: {
      matchId: String(event?.id ?? ''),
      homeTeam: { id: homeId, name: String(home?.team?.displayName ?? home?.team?.name ?? '') },
      awayTeam: { id: String(away?.team?.id), name: String(away?.team?.displayName ?? away?.team?.name ?? '') },
      leagueId: leagueIdOf(slug),
      leagueName: LEAGUE_NAME[slug] ?? slug,
      matchTimeUTCDate: new Date(event?.date).toISOString(),
    },
    header: {
      teams: [{ score: hs }, { score: as }],
      status: { finished: true, cancelled: false, reason: { short: reason } },
    },
    content: {
      matchFacts: { events: { events: pickGoalEvents(comp, summary, homeId, hs, as) } },
      // bentuk FotMob: content.stats.Periods.All.stats[grup].stats[statistik]
      stats: stats.length ? { Periods: { All: { stats: [{ key: 'top_stats', title: 'Top stats', stats }] } } } : undefined,
      lineup: lineup ? { [lineup.side === 'home' ? 'homeTeam' : 'awayTeam']: { formation: lineup.formation || undefined, starters: lineup.starters, subs: lineup.subs, coach: { name: '' } } } : undefined,
      // sengaja tanpa shotmap / xG: ESPN tidak punya
    },
    /** menit main pemain Juventus di laga ini (untuk Profil skuad); undefined bila summary tidak ada */
    _minutes: lineup?.minutes,
  };
}

export interface EspnMatches {
  /** objek berbentuk matchDetails FotMob, urut waktu */
  data: any[];
  /** jumlah laga resmi Juventus yang sudah selesai di ESPN (untuk peringatan data tidak lengkap) */
  total: number;
}

/** Semua laga resmi Juventus yang sudah selesai musim ini. `withSummary`: ambil juga statistik laga (1 permintaan per laga, di-cache). */
export async function espnFinishedMatches(opts: { withSummary?: boolean } = {}): Promise<EspnMatches> {
  const { juveEvents } = await loadJuve();
  const done = juveEvents
    .filter((e: any) => eventState(e) === 'post' && COMPETITIONS.some((c) => c.slug === e._league))
    .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const data: any[] = [];
  for (let i = 0; i < done.length; i += 6) {
    const batch = done.slice(i, i + 6);
    const summaries = opts.withSummary
      ? await Promise.all(batch.map((e: any) => fetchSummary(String(e._league), String(e.id), false).catch(() => null)))
      : batch.map(() => null);
    batch.forEach((e: any, k: number) => {
      const d = toMatchData(e, summaries[k]);
      if (d) data.push(d);
    });
  }
  return { data, total: done.length };
}

/* ---------- profil pemain (usia, negara) dari roster ESPN ---------- */

export interface EspnPlayerProfile {
  birthIso: string | null;
  country: string | null;
}

/** Roster Juventus di ESPN: tanggal lahir dan kewarganegaraan per id pemain ESPN. Kosong bila gagal. */
export async function fetchEspnRoster(): Promise<Map<string, EspnPlayerProfile>> {
  const out = new Map<string, EspnPlayerProfile>();
  try {
    const res = await fetch(`${ESPN_BASE}/site/v2/sports/soccer/ita.1/teams/${JUVE_ID}/roster`, { next: { revalidate: 12 * 3600 } });
    if (!res.ok) return out;
    const data = await res.json();
    const list: any[] = [];
    for (const a of Array.isArray(data?.athletes) ? data.athletes : []) {
      if (Array.isArray(a?.items)) list.push(...a.items); // bila dikelompokkan per posisi
      else list.push(a);
    }
    for (const a of list) {
      const id = String(a?.id ?? '');
      if (!id) continue;
      const dob = String(a?.dateOfBirth ?? '').slice(0, 10);
      out.set(id, { birthIso: /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob : null, country: String(a?.citizenship ?? a?.birthPlace?.country ?? '').trim() || null });
    }
  } catch {
    /* tanpa profil: usia dan negara kosong */
  }
  return out;
}

/** Peringatan standar bila data ESPN tidak lengkap atau tidak ada. */
export const ESPN_EMPTY = 'Jadwal laga selesai Juventus belum bisa dimuat dari ESPN.';
