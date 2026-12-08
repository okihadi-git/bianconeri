import { NextResponse } from 'next/server';
import { ESPN_BASE, JUVE_ID } from '@/lib/core/espn';
import { coreStatsUrl } from '@/lib/statistik/xg-server';

export const dynamic = 'force-dynamic';

/** Cek di mana ESPN menaruh xG. Contoh: /api/debug/espn-xg?id=401875006&league=ita.1 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = (q.get('id') ?? '401875006').replace(/\D/g, '');
  const league = (q.get('league') ?? 'ita.1').replace(/[^\w.]/g, '');

  const probe = async (url: string) => {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      const text = await res.text();
      const hits = text.match(/.{0,60}(expectedGoals|Expected Goals).{0,120}/gi) ?? [];
      return { url, status: res.status, jumlah: hits.length, contoh: hits.slice(0, 5) };
    } catch (e) {
      return { url, error: String(e) };
    }
  };

  return NextResponse.json({
    summary: await probe(`${ESPN_BASE}/site/v2/sports/soccer/${league}/summary?event=${id}`),
    core: await probe(coreStatsUrl(league, id, JUVE_ID)),
  });
}
