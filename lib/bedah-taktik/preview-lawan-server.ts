// Statistik → Bedah Taktik → Preview taktik lawan. Lawan Serie A berikutnya Juventus, dibaca dari klasemen ESPN dan
// komentar/susunan 4 laga liga terakhir lawan itu. Isinya berganti sendiri setiap Juventus punya calon lawan baru.
// xG per tembakan dan posisi tembakan adalah ESTIMASI dari zona yang disebut komentar (tanpa penyetelan ke xG resmi,
// karena xG resmi ESPN hanya ada untuk laga Juventus). Poin saran dibuat hanya bila datanya cukup.
import { isCompleted, toNum } from '../core/espn';
import { loadJuve } from '../core/juve';
import { fetchSummary } from '../core/live';
import { shortDate, timeLabel } from '../core/wib';
import { record, splits, type TeamMatch } from '../analisa/lawan';
import { loadSeason } from '../kompetisi/peluang-server';
import { parseMinute, parseShot, type Shot } from '../pusat-laga/pusatlaga';
import { spKindOf } from '../statistik/bola-mati-server';

const LEAGUE = 'ita.1';
const LAST_N = 4;

export interface CountRow {
  label: string;
  n: number;
}

export interface PreviewLawanResponse {
  match: {
    id: string;
    iso: string;
    /** mis. "13 Des Min" */
    dateText: string;
    /** mis. "21:00 WIB" */
    timeText: string;
    isHome: boolean;
    venue: string;
    opp: { id: string; name: string; logo: string };
  } | null;
  season: {
    position: number | null;
    points: number;
    played: number;
    w: number;
    d: number;
    l: number;
    gfPerGame: number;
    gaPerGame: number;
    cleanSheets: number;
    /** rekor lawan di sisi yang sama dengan laga ini (tandang bila Juventus tuan rumah) */
    venueSide: 'tandang' | 'kandang';
    venueWins: number;
    venuePlayed: number;
  } | null;
  recent: {
    /** laga liga terakhir yang dipakai */
    matches: number;
    /** laga yang komentarnya terbaca (untuk xG dan jenis gol) */
    analysed: number;
    formation: { name: string; n: number } | null;
    results: { score: string; res: 'M' | 'S' | 'K'; opp: string; home: boolean }[];
    xgFor: number | null;
    xgAgainst: number | null;
    scoredFrom: CountRow[];
    concededFrom: CountRow[];
  } | null;
  insights: { icon: string; title: string; text: string }[];
  warnings: string[];
  updatedAt: string;
}

const KIND_LABEL: Record<string, string> = {
  open: 'permainan terbuka',
  counter: 'serangan balik',
  corner: 'sepak pojok',
  freekick: 'tendangan bebas',
  other: 'bola mati lain',
  penalty: 'penalti',
  owngoal: 'gol bunuh diri',
};
const SET_PIECE_KINDS = ['corner', 'freekick', 'other'];

const nrm = (s: string) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const isTeam = (name: string, names: string[]) => {
  const n = nrm(name);
  return Boolean(n) && names.some((o) => {
    const x = nrm(o);
    return Boolean(x) && (n === x || n.includes(x) || x.includes(n));
  });
};
const teamNames = (team: any): string[] => [...new Set([team?.displayName, team?.shortDisplayName, team?.name].map((v) => String(v ?? '').trim()).filter(Boolean))];

interface Fin extends TeamMatch {
  id: string;
  tNames: string[];
  oNames: string[];
}

/** Laga selesai satu tim dari daftar event ESPN, urut waktu. */
function finished(events: any[], teamId: string): Fin[] {
  const out: Fin[] = [];
  for (const e of events.filter(isCompleted)) {
    const comps: any[] = e?.competitions?.[0]?.competitors ?? [];
    const me = comps.find((c) => String(c?.team?.id) === teamId);
    const other = comps.find((c) => String(c?.team?.id) !== teamId);
    if (!me || !other || !e.date) continue;
    out.push({
      id: String(e.id),
      iso: String(e.date),
      home: me.homeAway === 'home',
      oppId: String(other.team?.id),
      oppName: String(other.team?.shortDisplayName ?? other.team?.displayName ?? ''),
      gf: toNum(me.score),
      ga: toNum(other.score),
      tNames: teamNames(me.team),
      oNames: teamNames(other.team),
    });
  }
  return out.sort((a, b) => a.iso.localeCompare(b.iso));
}

type Zone = 'kiri' | 'tengah' | 'kanan';

interface ReadMatch {
  xgFor: number;
  xgAgainst: number;
  scored: Record<string, number>;
  conceded: Record<string, number>;
  zones: Record<Zone, number>;
  shotsAgainst: number;
  formation: string;
  goals: { for: number; against: number };
}

/** Tembakan di komentar → milik tim (mine) atau lawannya. parseShot hanya mengenal Juventus atau satu nama lawan, jadi dicoba dua kali. */
function classify(text: string, minute: { minute: number; added: number }, idx: number, t: string[], o: string[]): { shot: Shot; mine: boolean } | null {
  for (const n of t) {
    const s = parseShot({ text, ...minute }, n, idx);
    if (s?.team === 'opp') return { shot: s, mine: true };
    if (s?.team === 'juve') return { shot: s, mine: false }; // lawannya Juventus
  }
  for (const n of o) {
    const s = parseShot({ text, ...minute }, n, idx);
    if (s?.team === 'opp') return { shot: s, mine: false };
  }
  return null;
}

function readSummary(summary: any, teamId: string, m: Fin): ReadMatch | null {
  const comments: any[] = summary?.commentary ?? [];
  if (!comments.length) return null;
  const r: ReadMatch = { xgFor: 0, xgAgainst: 0, scored: {}, conceded: {}, zones: { kiri: 0, tengah: 0, kanan: 0 }, shotsAgainst: 0, formation: '', goals: { for: 0, against: 0 } };
  const add = (rec: Record<string, number>, k: string) => (rec[k] = (rec[k] ?? 0) + 1);

  comments.forEach((x, i) => {
    const text = String(x?.text ?? '').trim();
    const own = /^Own Goal by\s+.+?,\s*([^.]+)\./i.exec(text);
    if (own) {
      // tim yang disebut = tim pelaku, jadi golnya untuk tim satunya
      if (isTeam(own[1], m.tNames)) {
        add(r.conceded, 'owngoal');
        r.goals.against += 1;
      } else if (isTeam(own[1], m.oNames)) {
        add(r.scored, 'owngoal');
        r.goals.for += 1;
      }
      return;
    }
    const c = classify(text, parseMinute(String(x?.time?.displayValue ?? '')), i, m.tNames, m.oNames);
    if (!c) return;
    const { shot, mine } = c;
    if (mine) r.xgFor += shot.xg;
    else {
      r.xgAgainst += shot.xg;
      r.shotsAgainst += 1;
      if (shot.note !== 'penalti') {
        // sisi dari sudut pandang penyerang (kanan penyerang = positif)
        const dy = shot.team === 'juve' ? shot.y - 34 : 34 - shot.y;
        r.zones[dy > 7 ? 'kanan' : dy < -7 ? 'kiri' : 'tengah'] += shot.xg;
      }
    }
    if (shot.outcome === 'goal') {
      const kind = spKindOf(text) ?? (/fast break/i.test(text) ? 'counter' : 'open');
      add(mine ? r.scored : r.conceded, kind);
      if (mine) r.goals.for += 1;
      else r.goals.against += 1;
    }
  });

  const roster = (Array.isArray(summary?.rosters) ? summary.rosters : []).find((x: any) => String(x?.team?.id) === teamId);
  const fm = String(roster?.formation?.name ?? roster?.formation ?? '').trim();
  r.formation = /^\d(-\d){2,4}$/.test(fm) ? fm : '';
  return r;
}

const rows = (rec: Record<string, number>): CountRow[] =>
  Object.entries(rec)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => ({ label: KIND_LABEL[k] ?? k, n }))
    .sort((a, b) => b.n - a.n);

const dec = (n: number, d = 2) => n.toFixed(d).replace('.', ',');

export async function fetchPreviewLawan(): Promise<PreviewLawanResponse> {
  const updatedAt = new Date().toISOString();
  const warnings: string[] = [];
  const empty = { match: null, season: null, recent: null, insights: [], warnings, updatedAt };

  const [juve, season] = await Promise.all([loadJuve().catch(() => null), loadSeason(LEAGUE).catch(() => null)]);
  if (!juve) return { ...empty, warnings: ['Jadwal Juventus belum bisa dimuat dari ESPN.'] };
  const next = juve.upcoming.find((m) => m.league === LEAGUE);
  if (!next) return { ...empty, warnings: ['Belum ada laga Serie A berikutnya di jadwal.'] };

  const raw = juve.juveEvents.find((e: any) => String(e.id) === String(next.id));
  const compO = raw?.competitions?.[0]?.competitors?.find((c: any) => String(c?.team?.id) !== '111');
  const oppId = String(compO?.team?.id ?? next.opponentId ?? '');
  const d = new Date(next.iso);
  const weekday = new Intl.DateTimeFormat('id-ID', { weekday: 'short', timeZone: 'Asia/Jakarta' }).format(d);
  const match = {
    id: String(next.id),
    iso: next.iso,
    dateText: `${shortDate(next.iso)} ${weekday}`,
    timeText: timeLabel(next.iso),
    isHome: next.isHome,
    venue: String(raw?.competitions?.[0]?.venue?.fullName ?? next.venue ?? ''),
    opp: { id: oppId, name: next.opponent, logo: String(compO?.team?.logos?.[0]?.href ?? compO?.team?.logo ?? next.opponentLogo ?? '') },
  };

  if (!season) return { ...empty, match, warnings: ['Klasemen dan jadwal Serie A belum bisa dimuat dari ESPN.'] };
  const all = finished(season.events, oppId);
  if (!all.length) return { ...empty, match, warnings: [`Belum ada laga liga selesai ${next.opponent} di data ESPN.`] };

  /* ---- musim ini ---- */
  const sp = splits(all);
  const row = season.rows.find((r) => r.id === oppId);
  const sideRec = next.isHome ? sp.away : sp.home;
  const seasonOut: NonNullable<PreviewLawanResponse['season']> = {
    position: row?.position ?? null,
    points: row?.points ?? sp.all.w * 3 + sp.all.d,
    played: row?.played ?? sp.all.played,
    w: sp.all.w,
    d: sp.all.d,
    l: sp.all.l,
    gfPerGame: sp.all.gf / sp.all.played,
    gaPerGame: sp.all.ga / sp.all.played,
    cleanSheets: all.filter((m) => m.ga === 0).length,
    venueSide: next.isHome ? 'tandang' : 'kandang',
    venueWins: sideRec.w,
    venuePlayed: sideRec.played,
  };

  /* ---- N laga liga terakhir ---- */
  const last = all.slice(-LAST_N);
  const reads = await Promise.all(last.map(async (m) => readSummary(await fetchSummary(LEAGUE, m.id, false).catch(() => null), oppId, m)));
  const ok = reads.filter((x): x is ReadMatch => x !== null);
  if (!ok.length) warnings.push('Komentar laga terakhir lawan belum bisa dimuat dari ESPN, jadi xG, jenis gol, dan saran serangan tidak tersedia.');
  else if (ok.length < last.length) warnings.push(`Komentar tersedia untuk ${ok.length} dari ${last.length} laga terakhir.`);

  const sum = (f: (r: ReadMatch) => number) => ok.reduce((n, r) => n + f(r), 0);
  const merge = (pick: (r: ReadMatch) => Record<string, number>) => {
    const out: Record<string, number> = {};
    for (const r of ok) for (const [k, n] of Object.entries(pick(r))) out[k] = (out[k] ?? 0) + n;
    return out;
  };
  const scored = merge((r) => r.scored);
  const conceded = merge((r) => r.conceded);

  const forms = new Map<string, { n: number; last: number }>();
  last.forEach((_, i) => {
    const f = reads[i]?.formation;
    if (f) forms.set(f, { n: (forms.get(f)?.n ?? 0) + 1, last: i });
  });
  const topForm = [...forms.entries()].sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last)[0];

  // gol dari komentar harus cocok dengan skor akhir; kalau tidak, jenis gol di bawah tidak sepenuhnya akurat
  const mismatch = last.filter((m, i) => reads[i] && (reads[i]!.goals.for !== m.gf || reads[i]!.goals.against !== m.ga)).length;
  if (mismatch) warnings.push(`Di ${mismatch} laga, jumlah gol dari komentar tidak cocok dengan skor akhir.`);

  const recent: NonNullable<PreviewLawanResponse['recent']> = {
    matches: last.length,
    analysed: ok.length,
    formation: topForm ? { name: topForm[0], n: topForm[1].n } : null,
    results: last.map((m) => ({ score: `${m.gf}-${m.ga}`, res: m.gf > m.ga ? 'M' : m.gf === m.ga ? 'S' : 'K', opp: m.oppName, home: m.home })),
    xgFor: ok.length ? sum((r) => r.xgFor) / ok.length : null,
    xgAgainst: ok.length ? sum((r) => r.xgAgainst) / ok.length : null,
    scoredFrom: rows(scored),
    concededFrom: rows(conceded),
  };

  /* ---- saran: hanya yang datanya ada ---- */
  const insights: PreviewLawanResponse['insights'] = [];
  const zoneTotal = sum((r) => r.zones.kiri + r.zones.tengah + r.zones.kanan);
  if (ok.length && sum((r) => r.shotsAgainst) >= 8 && zoneTotal > 0) {
    const z = (['kiri', 'tengah', 'kanan'] as Zone[]).map((k) => ({ k, v: sum((r) => r.zones[k]) })).sort((a, b) => b.v - a.v)[0];
    insights.push({
      icon: z.k === 'tengah' ? '↔️' : z.k === 'kiri' ? '⬅️' : '➡️',
      title: `Serang sisi ${z.k} pertahanan mereka`,
      text: ` (dari arah penyerang): ${Math.round((z.v / zoneTotal) * 100)}% xG yang mereka kebobolan datang dari sana.`,
    });
  }
  if ((scored.counter ?? 0) > 0) {
    insights.push({ icon: '⚠️', title: 'Waspadai serangan balik:', text: ` ${scored.counter} gol mereka di ${ok.length} laga terakhir dari serangan cepat.` });
  }
  if (recent.xgFor != null && recent.xgFor >= 1.5) insights.push({ icon: '🔥', title: 'Lini serang mereka tajam:', text: ` rata-rata ${dec(recent.xgFor)} xG per laga.` });
  else if (recent.xgFor != null && recent.xgFor <= 0.9) insights.push({ icon: '🧊', title: 'Lini serang mereka tumpul:', text: ` rata-rata ${dec(recent.xgFor)} xG per laga.` });
  const spConceded = SET_PIECE_KINDS.reduce((n, k) => n + (conceded[k] ?? 0), 0);
  if (spConceded > 0) insights.push({ icon: '🚩', title: 'Celah bola mati:', text: ` ${spConceded} gol mereka kebobolan dari bola mati di ${ok.length} laga terakhir.` });

  return { match, season: seasonOut, recent, insights, warnings, updatedAt };
}
