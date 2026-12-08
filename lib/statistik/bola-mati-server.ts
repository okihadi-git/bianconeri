// Statistik → Bola mati: laga selesai (ESPN) digabung dengan peta tembakan FotMob. Kegagalan = data kosong + peringatan.
import { loadJuve } from '../core/juve';
import { FOTMOB_TEAM_ID } from '../core/squad';
import { fotmobDetails } from '../analisa/fotmob';
import { parseSpShots, type BolaMatiStatResponse, type SpMatch } from './bola-mati';

export async function fetchBolaMatiStat(): Promise<BolaMatiStatResponse> {
  const updatedAt = new Date().toISOString();
  const { past } = await loadJuve();
  const done = past.filter((m) => m.status === 'post');
  const { details } = await fotmobDetails(done.map((m) => ({ id: m.id, iso: m.iso })));

  const matches: SpMatch[] = [];
  for (const m of done) {
    const d = details.get(m.id);
    const shots = d ? parseSpShots(d, FOTMOB_TEAM_ID) : null;
    if (shots) matches.push({ id: m.id, league: m.league, shots });
  }

  const warnings: string[] = [];
  if (!done.length) warnings.push('Belum ada laga selesai musim ini di data ESPN.');
  else if (!details.size) warnings.push('Detail laga dari FotMob tidak bisa dimuat, jadi data bola mati belum tersedia.');
  else if (!matches.length) warnings.push('FotMob tidak memberi peta tembakan untuk laga-laga ini.');
  else if (matches.length < done.length) warnings.push(`Peta tembakan tersedia untuk ${matches.length} dari ${done.length} laga selesai.`);
  return { matches, coverage: { games: done.length, withDetail: details.size, withShots: matches.length }, warnings, updatedAt };
}
