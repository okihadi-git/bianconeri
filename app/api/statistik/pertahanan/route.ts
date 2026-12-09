import { NextResponse } from 'next/server';
import { fetchPertahanan } from '@/lib/bedah-taktik/pertahanan-server';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET() {
  try {
    const body = await fetchPertahanan();
    return NextResponse.json(body, { headers: { 'Cache-Control': body.matches ? 's-maxage=600, stale-while-revalidate=3600' : 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
