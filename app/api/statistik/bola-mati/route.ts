import { NextResponse } from 'next/server';
import { fetchBolaMatiStat } from '@/lib/statistik/bola-mati-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Statistik → Bola mati: penembak dan bahaya bola mati Juventus per pemain (peta tembakan FotMob). */
export async function GET() {
  try {
    const body = await fetchBolaMatiStat();
    return NextResponse.json(body, { headers: { 'Cache-Control': body.matches.length ? 's-maxage=900, stale-while-revalidate=3600' : 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
