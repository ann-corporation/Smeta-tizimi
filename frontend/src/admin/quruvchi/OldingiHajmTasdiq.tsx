/**
 * OldingiHajmTasdiq — oldingi (ko'pincha imzolangan) aktda hajm yozilmagan: server qoldiqni bilmaydi va qoralama ochmaydi.
 * Operator qog'ozdagi hajmni kiritib tasdiqlaydi; eski akt o'zgarmaydi, tasdiq yangi akt izohiga yoziladi (20270303162000).
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import type { QoralamaOtkaz } from '../../api/t2-slichitelniy-asos';
import { hajmMatni } from '../../lib/ijro-toplam/qamrov';

/** «4,5» → 4.5; bo'sh, 0 yoki son emas — null (0 deb yuborilmaydi). */
const musbat = (s: string): number | null => { const x = s.replace(/\s/g, '').replace(',', '.'); const v = Number(x); return x && Number.isFinite(v) && v > 0 ? v : null; };

export function OldingiHajmTasdiq({ otkaz, band, onTasdiq }: { otkaz: QoralamaOtkaz; band: boolean; onTasdiq(hajm: number): void }) {
  const [q, setQ] = useState('');
  const v = musbat(q), kop = v != null && otkaz.jami != null && v > otkaz.jami;
  const aktlar = (otkaz.aktlar ?? []).map((a) => `№ ${a.raqam || a.id}`).join(', ');
  return (
    <div className="flex flex-col gap-1 rounded border border-border p-2 text-[12px]" data-testid="oldingi-hajm">
      <span className="text-warn">{t('Oldingi aktda hajm yozilmagan: {a}. Shu aktlar jami qancha ish yopganini qog‘ozdan ko‘rib kiriting.', { a: aktlar || '—' })}</span>
      <div className="flex flex-wrap items-end gap-1">
        <label className="text-text-mute">{t('Oldingi aktlar yopgan hajm')}{otkaz.birlik ? `, ${otkaz.birlik}` : ''}
          <input className="mt-0.5 block min-h-[44px] w-32 rounded border border-border bg-transparent px-2 text-[14px]" inputMode="decimal" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button type="button" className="fz-btn fz-btn--sm min-h-[44px]" disabled={band || v == null || kop} onClick={() => v != null && onTasdiq(v)}>{band ? t('Tayyorlanmoqda…') : t('Tasdiqlash va qolganiga qoralama')}</button>
      </div>
      {kop && <span role="alert" className="text-danger">{t('Jami {j} {b} — bundan ko‘p bo‘lmaydi', { j: hajmMatni(otkaz.jami), b: otkaz.birlik ?? '' })}</span>}
      {otkaz.taklif != null && <span className="text-text-mute">{t('Akt ulushi bo‘yicha taxminan {n} {b} — tekshirib kiriting', { n: hajmMatni(otkaz.taklif), b: otkaz.birlik ?? '' })}</span>}
      <span className="text-text-mute">{t('Eski akt o‘zgarmaydi. Kiritilgan hajm saqlanadi va qayta so‘ralmaydi.')}</span>
    </div>
  );
}
