/**
 * NamunaJurnal.tsx — namunalar jurnali: hamma sinovlar (kelgusi / bugun / muddati o'tgan / bajarilgan), filtrlar va «bu hafta sinaladi» tasmasi.
 */
import { useState } from 'react';
import type { LabNamuna } from '../../api/t2-lab-namuna';
import { KLASSLAR, kunQosh } from '../../lib/laboratoriya/kub-statistika';
import { jurnalQatorlari, type JurnalBandi, type JurnalHolat } from '../../lib/laboratoriya/yosh-talab';
import { DataTable, DateText, StatusBadge, type Column } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import { inp } from '../zakazchik/tomon-yordam';

const HOLAT: Record<JurnalHolat, [ 'late' | 'progress' | 'draft' | 'done', string ]> = { kechikkan: ['late', 'Muddati o‘tgan'], bugun: ['progress', 'Bugun'], kelgusi: ['draft', 'Kutilmoqda'], bajarildi: ['done', 'Bajarilgan'] };
const NATIJA: Record<string, string> = { mos: 'Mos', mos_emas: 'Mos emas', nomalum: 'Noma‘lum' };
type Band = JurnalBandi<LabNamuna>;

export function NamunaJurnal({ namunalar, bugun, onProtokol }: { namunalar: readonly LabNamuna[]; bugun: string; onProtokol: (b: Band) => void }) {
  const [f, setF] = useState({ obyekt: '', matn: '', klass: '', holat: '', dan: '', gacha: '' });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const hammasi = jurnalQatorlari(namunalar, bugun);
  const hafta = Array.from({ length: 7 }, (_, i) => kunQosh(bugun, i));
  const obyektlar = [...new Set(namunalar.map((n) => n.obyekt_nom).filter((x): x is string => !!x))];
  const qatorlar = hammasi.filter((b) => (!f.obyekt || b.namuna.obyekt_nom === f.obyekt) && (!f.matn || b.namuna.konstruksiya.toLowerCase().includes(f.matn.toLowerCase()))
    && (!f.klass || b.namuna.klass === f.klass) && (!f.holat || b.holat === f.holat) && (!f.dan || b.sana >= f.dan) && (!f.gacha || b.sana <= f.gacha));
  const ustunlar: Column<Band>[] = [
    { key: 'sana', header: t('Sinov kuni'), render: (b) => <DateText value={b.sana} /> },
    { key: 'kons', header: t('Konstruksiya / qism'), primary: true, value: (b) => b.namuna.konstruksiya, truncate: true },
    { key: 'obyekt', header: t('Obyekt'), value: (b) => b.namuna.obyekt_nom, truncate: true },
    { key: 'klass', header: t('Klass'), value: (b) => b.namuna.klass },
    { key: 'kun', header: t('Sinov yoshi'), render: (b) => `${b.kun} ${t('kun')}` },
    { key: 'holat', header: t('Holat'), type: 'status', render: (b) => <StatusBadge tone={HOLAT[b.holat][0]}>{t(HOLAT[b.holat][1])}</StatusBadge> },
    { key: 'natija', header: t('Natija'), render: (b) => (b.oraliq ? `${t('oraliq')}: ${b.oraliq} MPa` : b.natija ? t(NATIJA[b.natija] ?? b.natija) : '—') },
    { key: 'amal', header: '', type: 'actions', render: (b) => b.holat === 'bajarildi' || b.namuna.obyekt_id == null || bugun < b.sana ? null
      : <button type="button" className="fz-btn fz-btn--sm" onClick={() => onProtokol(b)}>{t('Protokol yozish')}</button> },
  ];
  const kir = `${inp} mt-1 block w-full min-w-0`;
  return (
    <section className="space-y-2" data-testid="namuna-jurnal">
      <h3 className="m-0 text-sm font-semibold">{t('Namunalar jurnali')} ({namunalar.length})</h3>
      <div className="text-xs text-text-dim">{t('Bu hafta sinaladi')}</div>
      <div className="grid grid-cols-4 gap-1 md:grid-cols-7" data-testid="hafta">
        {hafta.map((k) => {
          const soni = hammasi.filter((b) => b.sana === k && b.holat !== 'bajarildi').length;
          const tanlandi = f.dan === k && f.gacha === k;
          return <button key={k} type="button" aria-pressed={tanlandi} className={`fz-card p-2 text-left ${tanlandi ? 'ring-2 ring-accent' : ''}`}
            onClick={() => setF((x) => ({ ...x, dan: tanlandi ? '' : k, gacha: tanlandi ? '' : k }))}>
            <span className="block text-[11px] text-text-dim">{k === bugun ? t('Bugun') : `${k.slice(8, 10)}.${k.slice(5, 7)}`}</span>
            <span className="block text-lg font-semibold tabular-nums">{soni}</span></button>;
        })}
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
        <label className="text-xs text-text-dim">{t('Obyekt')}<select className={kir} value={f.obyekt} onChange={(e) => set('obyekt', e.target.value)}><option value="">—</option>{obyektlar.map((o) => <option key={o} value={o}>{o}</option>)}</select></label>
        <label className="text-xs text-text-dim">{t('Konstruksiya')}<input className={kir} value={f.matn} onChange={(e) => set('matn', e.target.value)} /></label>
        <label className="text-xs text-text-dim">{t('Klass')}<select className={kir} value={f.klass} onChange={(e) => set('klass', e.target.value)}><option value="">—</option>{KLASSLAR.map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
        <label className="text-xs text-text-dim">{t('Holat')}<select className={kir} value={f.holat} onChange={(e) => set('holat', e.target.value)}><option value="">—</option>{Object.entries(HOLAT).map(([k, v]) => <option key={k} value={k}>{t(v[1])}</option>)}</select></label>
        <label className="text-xs text-text-dim">{t('Sanadan')}<input type="date" className={kir} value={f.dan} onChange={(e) => set('dan', e.target.value)} /></label>
        <label className="text-xs text-text-dim">{t('Sanagacha')}<input type="date" className={kir} value={f.gacha} onChange={(e) => set('gacha', e.target.value)} /></label>
      </div>
      <DataTable<Band> label={t('Namunalar jurnali')} columns={ustunlar} rows={qatorlar} rowKey={(b) => `j-${b.namuna.id}-${b.kun}`} empty={{ title: t('Jurnalda bunday namuna yo‘q') }} />
    </section>
  );
}
