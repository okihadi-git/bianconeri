import { NextResponse } from 'next/server';
import { fetchRutinitas } from '@/lib/bedah-taktik/rutinitas-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Statistik → Bedah Taktik → Rutinitas bola mati: pengambil dan target bola mati Juventus (komentar laga ESPN). */
export async function GET() {
  try {
    const body = await fetchRutinitas();
    return NextResponse.json(body, { headers: { 'Cache-Control': body.matches ? 's-maxage=600, stale-while-revalidate=3600' : 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
