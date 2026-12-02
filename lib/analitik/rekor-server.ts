// Analitik → Rekor beruntun Juventus. Sumber: ESPN (skor + kompetisi). FotMob tidak dipakai lagi karena membalas 401 dari server.
// Hanya laga resmi (Serie A, Liga Champions, Liga Europa, Coppa Italia, Supercoppa) yang sudah selesai.
import { JUVE_ID } from '../core/espn';
import { ESPN_EMPTY, espnFinishedMatches } from './espn-source';
import { aggregate, parseMatchResult, type RekorMatch, type RekorResponse } from './rekor';

export async function fetchRekor(): Promise<RekorResponse> {
  const empty = (warning: string): RekorResponse => ({ ...aggregate([]), warnings: [warning], updatedAt: new Date().toISOString() });

  const { data, total } = await espnFinishedMatches();
  if (!data.length) return empty(ESPN_EMPTY);

  const matches: RekorMatch[] = [];
  for (const d of data) {
    const m = parseMatchResult(d, JUVE_ID);
    if (m) matches.push(m);
  }

  if (!matches.length) return empty('ESPN tidak mengirim hasil laga Juventus.');
  const warnings: string[] = [];
  // Bila ada laga yang gagal dimuat, rentetan bisa terlihat putus padahal tidak: peringatan wajib tampil.
  if (matches.length < total) warnings.push(`Hasil hanya tersedia untuk ${matches.length} dari ${total} laga resmi selesai, jadi rentetan bisa terlihat lebih pendek dari kenyataan.`);
  const body = aggregate(matches);
  if (!body.target) warnings.push('Laga Serie A belum ditemukan di data ESPN, jadi target kemenangan tidak ditampilkan.');
  return { ...body, warnings, updatedAt: new Date().toISOString() };
}
