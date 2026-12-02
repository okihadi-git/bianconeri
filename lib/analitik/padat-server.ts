// Analitik → Jadwal padat Juventus. Sumber: ESPN (skor, kompetisi, tanggal). FotMob tidak dipakai lagi karena membalas 401 dari server.
// ESPN tidak punya xG, jadi selisih xG per kelompok jeda kosong; poin per laga dan jumlah laga tetap dihitung.
import { JUVE_ID } from '../core/espn';
import { ESPN_EMPTY, espnFinishedMatches } from './espn-source';
import { aggregate, parseMatchPadat, type PadatMatch, type PadatResponse } from './padat';

export async function fetchPadat(): Promise<PadatResponse> {
  const empty = (warning: string): PadatResponse => ({ ...aggregate([]), warnings: [warning], updatedAt: new Date().toISOString() });

  const { data, total } = await espnFinishedMatches();
  if (!data.length) return empty(ESPN_EMPTY);

  const matches: PadatMatch[] = [];
  for (const d of data) {
    const m = parseMatchPadat(d, JUVE_ID);
    if (m) matches.push(m);
  }

  if (!matches.length) return empty('ESPN tidak mengirim hasil laga Juventus.');
  const warnings: string[] = [];
  // Laga yang gagal dimuat membuat jeda laga sesudahnya salah hitung, jadi peringatan wajib tampil.
  if (matches.length < total) warnings.push(`Hasil hanya tersedia untuk ${matches.length} dari ${total} laga resmi selesai, jadi sebagian jeda bisa terhitung lebih panjang dari kenyataan.`);
  const body = aggregate(matches);
  if (body.withXg < body.total) warnings.push('Data xG tidak tersedia dari ESPN, jadi perbandingan xG tidak ditampilkan; poin per laga dan jeda tetap dihitung.');
  return { ...body, warnings, updatedAt: new Date().toISOString() };
}
