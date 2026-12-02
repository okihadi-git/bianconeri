import { NextResponse } from 'next/server';
import { fetchXg } from '@/lib/statistik/xg-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Statistik → xG: xG Juventus dan lawan per laga selesai (peta tembakan FotMob). */
export async function GET() {
  try {
    const body = await fetchXg();
    return NextResponse.json(body, { headers: { 'Cache-Control': body.matches.length ? 's-maxage=900, stale-while-revalidate=3600' : 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
