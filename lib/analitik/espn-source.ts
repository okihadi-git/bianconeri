// Analitik → sumber data cadangan dari ESPN (publik, tanpa kunci), dipakai karena FotMob membalas 401 dari server.
// Pendekatan: laga ESPN diubah ke bentuk "matchDetails" yang sudah dipahami parser Analitik (parseMatchFlow, parseMatchResult,
// parseMatchPadat, parseMatchPossession), jadi logika hitung dan UI tidak perlu diubah.
// Yang TIDAK ada di ESPN: xG, koordinat tembakan, umpan kunci/xA. Bagian itu null dan parser sudah menanganinya.
import { COMPETITIONS, JUVE_ID, eventState, toNum } from '../core/espn';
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
}

/** Gol dari `details` scoreboard ESPN (hanya gol resmi, bukan adu penalti), urut waktu. */
function goalsOf(comp: any): RawGoal[] {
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
    });
  }
  return out.sort((a, b) => a.sec - b.sec);
}

/**
 * Susun kejadian gol berformat FotMob. Gol bunuh diri: ESPN kadang mencatatnya atas tim pelaku, kadang atas tim penerima,
 * jadi kedua kemungkinan dicoba dan dipilih yang jumlah golnya cocok dengan skor akhir. Kalau tidak ada yang cocok,
 * gol tetap dikirim apa adanya (parser akan menolak laga itu dan memberi peringatan, bukan menampilkan angka salah).
 */
function fotmobEvents(raw: RawGoal[], homeId: string, hs: number, as: number): any[] {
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
        player: { name: g.who },
      };
    });
    return { events, h, a };
  };
  const first = build(false);
  if (first.h === hs && first.a === as) return first.events;
  if (raw.some((g) => g.own)) {
    const second = build(true);
    if (second.h === hs && second.a === as) return second.events;
  }
  return first.events;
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

  // statistik laga dari summary ESPN (opsional): penguasaan bola
  const stats: any[] = [];
  const boxTeams: any[] = summary?.boxscore?.teams ?? [];
  const stat = (teamId: string, name: string) => {
    const t = boxTeams.find((x) => String(x?.team?.id) === teamId);
    const v = t?.statistics?.find((s: any) => s?.name === name)?.displayValue;
    const n = parseFloat(String(v ?? '').replace('%', ''));
    return Number.isFinite(n) ? n : null;
  };
  const ph = stat(homeId, 'possessionPct');
  const pa = stat(String(away?.team?.id), 'possessionPct');
  if (ph != null && pa != null) stats.push({ key: 'ball_possession', title: 'Ball possession', stats: [ph, pa] });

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
      status: { finished: true, cancelled: false, reason: { short: shortReason(event) } },
    },
    content: {
      matchFacts: { events: { events: fotmobEvents(goalsOf(comp), homeId, hs, as) } },
      stats,
      // sengaja tanpa shotmap / xG: ESPN tidak punya
    },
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

/** Peringatan standar bila data ESPN tidak lengkap atau tidak ada. */
export const ESPN_EMPTY = 'Jadwal laga selesai Juventus belum bisa dimuat dari ESPN.';
