// Statistik → Bedah Taktik → Ringkasan taktik. Sumber: ESPN (formasi, penguasaan bola, pelanggaran). FotMob tidak dipakai lagi karena membalas 401 dari server.
// ESPN tidak punya xG, koordinat, maupun situasi tembakan, jadi poin ringkasan berbasis tembakan (arah serangan, situasi, pemain xG,
// xG vs lawan, bola mati) tidak dibuat; poin hanya muncul bila datanya benar-benar ada.
import { JUVE_ID } from '../core/espn';
import { ESPN_EMPTY, espnFinishedMatches } from '../analitik/espn-source';
import { buildRingkasan, parseTaktik, type TaktikMatch } from './taktik';

export interface TaktikResponse {
  musim: string;
  matches: number;
  ringkasan: string[];
  warnings: string[];
  updatedAt: string;
}

export async function fetchTaktik(): Promise<TaktikResponse> {
  const base = { musim: '', matches: 0, ringkasan: [] as string[], updatedAt: new Date().toISOString() };
  const { data, total } = await espnFinishedMatches({ withSummary: true });
  if (!data.length) return { ...base, warnings: [ESPN_EMPTY] };

  const matches: TaktikMatch[] = [];
  for (const d of data) {
    const m = parseTaktik(d, JUVE_ID);
    if (m) matches.push(m);
  }
  if (!matches.length) return { ...base, warnings: ['ESPN tidak mengirim formasi atau statistik laga Juventus.'] };

  const warnings: string[] = [];
  if (matches.length < total) warnings.push(`Data tersedia untuk ${matches.length} dari ${total} laga selesai.`);
  warnings.push('Poin berbasis xG dan peta tembakan tidak tersedia dari ESPN, jadi hanya formasi, penguasaan bola, dan pelanggaran yang diringkas.');
  return { ...base, matches: matches.length, ringkasan: buildRingkasan(matches), warnings };
}
