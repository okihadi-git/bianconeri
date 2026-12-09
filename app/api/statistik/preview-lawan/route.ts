import { NextResponse } from 'next/server';
import { fetchPreviewLawan } from '@/lib/bedah-taktik/preview-lawan-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Statistik → Bedah Taktik → Preview taktik lawan: lawan Serie A berikutnya Juventus dan 4 laga liga terakhirnya (ESPN). */
export async function GET() {
  try {
    const body = await fetchPreviewLawan();
    return NextResponse.json(body, { headers: { 'Cache-Control': body.recent ? 's-maxage=600, stale-while-revalidate=3600' : 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
