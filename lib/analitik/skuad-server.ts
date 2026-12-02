// Analitik → Profil skuad Juventus. Sumber: ESPN. Menit per pemain dari summary tiap laga (susunan + pergantian + kartu merah,
// tanpa tambahan waktu), usia dan negara dari roster ESPN. FotMob tidak dipakai lagi karena membalas 401 dari server.
// ESPN tidak punya riwayat karier, jadi status lulusan akademi tidak tersedia (UI menampilkannya sebagai tidak tersedia).
import { ESPN_EMPTY, espnFinishedMatches, fetchEspnRoster } from './espn-source';
import { aggregate, birthOf, type PlayerMinutes, type SkuadResponse } from './skuad';

export async function fetchSkuad(): Promise<SkuadResponse> {
  const empty = (warning: string): SkuadResponse => ({ ...aggregate([]), warnings: [warning], updatedAt: new Date().toISOString() });

  const { data, total } = await espnFinishedMatches({ withSummary: true });
  if (!data.length) return empty(ESPN_EMPTY);

  const acc = new Map<string, { id: string; name: string; minutes: number }>();
  let withLineup = 0;
  for (const d of data) {
    const list: { id: string; name: string; minutes: number }[] | undefined = d?._minutes;
    if (!list?.length) continue;
    withLineup += 1;
    for (const p of list) {
      const cur = acc.get(p.id) ?? { id: p.id, name: p.name, minutes: 0 };
      cur.minutes += p.minutes;
      acc.set(p.id, cur);
    }
  }
  if (!acc.size) return empty('ESPN tidak mengirim susunan pemain untuk laga Juventus.');

  const roster = await fetchEspnRoster();
  let noProfile = 0;
  const rows: PlayerMinutes[] = [...acc.values()].map((p) => {
    const prof = roster.get(p.id);
    if (!prof) noProfile += 1;
    return { id: p.id, name: p.name, minutes: p.minutes, birthIso: birthOf(prof?.birthIso), country: prof?.country ?? null, academy: null };
  });

  const body = aggregate(rows);
  const warnings: string[] = [];
  if (withLineup < total) warnings.push(`Susunan pemain hanya tersedia untuk ${withLineup} dari ${total} laga resmi selesai, jadi total menit lebih rendah dari kenyataan.`);
  if (noProfile) warnings.push(`Usia dan negara ${noProfile} dari ${rows.length} pemain tidak ada di roster ESPN (mungkin sudah pindah); mereka tidak ikut hitungan usia dan negara.`);
  warnings.push('Menit dihitung dari susunan dan pergantian ESPN tanpa tambahan waktu, jadi sedikit lebih rendah dari data FotMob. Status lulusan akademi tidak tersedia dari ESPN.');
  return { ...body, warnings, updatedAt: new Date().toISOString() };
}
