import { NextResponse } from 'next/server';
import { FOTMOB_TEAM_ID } from '@/lib/core/squad';
import { finishedFixtureIds } from '@/lib/analitik/kreator-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Diagnostik sementara: buka /api/debug/fotmob di situs yang sudah deploy (Vercel), lalu kirim hasil JSON-nya.
// Hapus file ini setelah masalah FotMob selesai.

const VARIANTS: Record<string, Record<string, string>> = {
  // header yang dipakai kode sekarang
  sekarang: {
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'User-Agent': 'Mozilla/5.0 (compatible; bianconeri-matchday-hub)',
  },
  // header mirip browser sungguhan
  browser: {
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    Referer: 'https://www.fotmob.com/',
    Origin: 'https://www.fotmob.com',
  },
};

async function probe(url: string, headers: Record<string, string>) {
  const t0 = Date.now();
  try {
    const res = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* bukan JSON */ }
    return {
      status: res.status,
      ok: res.ok,
      ms: Date.now() - t0,
      contentType: res.headers.get('content-type'),
      server: res.headers.get('server'),
      isJson: json != null,
      bytes: text.length,
      snippet: json ? undefined : text.slice(0, 200).replace(/\s+/g, ' '),
      json,
    };
  } catch (e) {
    return { status: 0, ok: false, ms: Date.now() - t0, error: String((e as Error)?.message ?? e), json: null as any };
  }
}

export async function GET(req: Request) {
  const teamUrl = `https://www.fotmob.com/api/data/teams?id=${FOTMOB_TEAM_ID}&ccode3=IDN`;
  const out: Record<string, any> = {
    region: req.headers.get('x-vercel-id') ?? null,
    teamUrl,
    team: {},
  };

  let fixtures: { id: string; t: number }[] = [];
  for (const [name, headers] of Object.entries(VARIANTS)) {
    const r = await probe(teamUrl, headers);
    const f = r.json ? finishedFixtureIds(r.json) : [];
    if (f.length > fixtures.length) fixtures = f;
    const { json, ...rest } = r;
    out.team[name] = { ...rest, topKeys: json ? Object.keys(json).slice(0, 15) : null, finishedFixtures: f.length };
  }

  // coba satu matchDetails dari laga terakhir yang selesai
  const last = fixtures[fixtures.length - 1];
  if (last) {
    const url = `https://www.fotmob.com/api/data/matchDetails?matchId=${last.id}`;
    out.matchDetails = {};
    for (const [name, headers] of Object.entries(VARIANTS)) {
      const r = await probe(url, headers);
      const { json, ...rest } = r;
      out.matchDetails[name] = { ...rest, matchId: last.id, contentKeys: json?.content ? Object.keys(json.content).slice(0, 15) : null };
    }
  } else {
    out.matchDetails = 'dilewati: tidak ada laga selesai yang terbaca dari data tim';
  }

  return NextResponse.json(out, { headers: { 'Cache-Control': 'no-store' } });
}
