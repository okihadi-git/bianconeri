import { NextResponse } from 'next/server';
import { loadJuve } from '@/lib/core/juve';
import { fetchXg } from '@/lib/statistik/xg-server';
import type { Match } from '@/lib/core/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const BESAR = /^(inter|internazionale|inter milan|ac milan|milan|napoli|as roma|roma|atalanta)$/i;
const jamWib = (iso: string) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Jakarta' }).format(new Date(iso)));

/** Ubah di sini kalau batas jam atau daftar klub besar perlu diganti. */
const KONDISI: [string, (m: Match) => boolean][] = [
  ['Kandang', (m) => m.isHome],
  ['Tandang', (m) => !m.isHome],
  ['Lawan klub besar', (m) => BESAR.test(m.opponent.trim())],
  ['Lawan lainnya', (m) => !BESAR.test(m.opponent.trim())],
  ['Kick-off sebelum 21.00 WIB', (m) => jamWib(m.iso) >= 12 && jamWib(m.iso) < 21],
  ['21.00–00.59 WIB', (m) => jamWib(m.iso) >= 21 || jamWib(m.iso) < 1],
  ['Dini hari (01.00 WIB+)', (m) => jamWib(m.iso) >= 1 && jamWib(m.iso) < 12],
  ['Serie A', (m) => m.league === 'ita.1'],
  ['Eropa & piala', (m) => m.league !== 'ita.1'],
];

const rata = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);

export async function GET() {
  try {
    const { past } = await loadJuve();
    // hanya laga resmi, pramusim tidak dihitung
    const done = past.filter((m) => m.status === 'post' && /^(ita\.|uefa\.|fifa\.cwc)/.test(m.league));
    const xg = await fetchXg().catch(() => null);
    const xgById = new Map((xg?.matches ?? []).map((m) => [m.id, m]));

    const cards = KONDISI.map(([label, cocok]) => {
      const list = done.filter(cocok);
      const w = list.filter((m) => m.juveScore > m.opponentScore).length;
      const s = list.filter((m) => m.juveScore === m.opponentScore).length;
      const x = list.flatMap((m) => xgById.get(m.id) ?? []);
      return {
        label,
        n: list.length,
        w,
        s,
        k: list.length - w - s,
        poin: list.length ? (w * 3 + s) / list.length : null,
        gol: rata(list.map((m) => m.juveScore)),
        bobol: rata(list.map((m) => m.opponentScore)),
        xgFor: rata(x.map((m) => m.xgFor)),
        xgAgainst: rata(x.map((m) => m.xgAgainst)),
      };
    });
    return NextResponse.json({ total: done.length, cards }, { headers: { 'Cache-Control': done.length ? 's-maxage=600, stale-while-revalidate=3600' : 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
