'use client';

import { useFetch } from '@/components/shared/kp';
import type { PressingResponse } from '@/lib/bedah-taktik/pressing-server';

const angka = (v: number, d = 1) => v.toFixed(d).replace('.', ',');
const tanggal = (s: string) => (s ? new Date(s).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }) : '–');

export default function Pressing() {
  const { data: d, loading, error } = useFetch<PressingResponse>('/api/statistik/pressing');
  if (loading) return <div className="bt-empty">Memuat data pressing…</div>;
  if (error || !d || !d.laga.length) return <div className="bt-empty">Data pressing belum bisa dimuat dari ESPN. Coba muat ulang beberapa saat lagi.</div>;

  const n = d.laga.length;
  const sum = (k: 'juve' | 'opp' | 'pojok' | 'pojokLawan') => d.laga.reduce((a, l) => a + l[k], 0);
  const max = Math.max(1, ...d.laga.flatMap((l) => [l.juve, l.opp]));
  const kartu = [
    ['Pelanggaran di area lawan yang didapat', angka(sum('juve') / n), 'per laga · indikasi pressing tinggi'],
    ['Diberikan ke lawan', angka(sum('opp') / n), 'di area Juventus, per laga'],
    ['Rasio', sum('opp') ? angka(sum('juve') / sum('opp'), 2) : '–', '>1 = Juventus lebih sering menekan di depan'],
    ['Sepak pojok per laga', angka(sum('pojok') / n), `lawan ${angka(sum('pojokLawan') / n)}`],
  ];

  return (
    <div className="pr-wrap">
      <div className="pr-cards">
        {kartu.map(([label, val, sub], i) => (
          <div key={label} className={i ? 'pt-card' : 'pt-card pr-main'}>
            <div className="pt-lab">{label}</div>
            <p className="pt-val">{val}</p>
            <div className="pt-sub">{sub}</div>
          </div>
        ))}
      </div>

      <ul className="pr-list">
        {d.laga.map((l) => (
          <li key={l.id}>
            <span>{tanggal(l.date)} · {l.lawan}</span>
            <b>{l.juve}</b>
            <i className="kiri"><u style={{ width: `${(l.juve / max) * 100}%` }} /></i>
            <i><u style={{ width: `${(l.opp / max) * 100}%` }} /></i>
            <b>{l.opp}</b>
          </li>
        ))}
      </ul>

      <p className="as-note">
        <span className="pr-dot" /> Juventus dilanggar di area lawan <span className="pr-dot opp" /> lawan dilanggar di area Juventus. Tanpa data posisi bola, ini indikator kasar intensitas pressing ({n} dari {d.total} laga).
      </p>
    </div>
  );
}
