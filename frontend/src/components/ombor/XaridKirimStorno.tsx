/**
 * Kelgan xarid kirimini bekor qilish oynasi: nima bo'lishi oldindan aytiladi, sabab majburiy (serverda ham). Xarid ro'yxati («Kelgan xaridlar»)
 * va «Qabul qilish» natijasi shu bitta oynani ochadi. Rad bo'lsa — oddiy gap va keyingi qadam (lib/xarid-storno.ts), hech narsa o'zgarmaydi.
 */
import { useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { yangiOperationId } from '../../api/supabase';
import { xaridKirimStorno, type StornoTayyor } from '../../api/t2-xarid-storno';
import { SABAB_KAMIDA, stornoRadMatni } from '../../lib/xarid-storno';
import { OpsOyna } from '../kompaniya-ops/OpsUi';

export type StornoXarid = { id: number; nomi: string; birligi: string; miqdor: number | null; obyekt: string | null };

export function XaridKirimStorno({ kompaniyaId, xarid, onYop, onTayyor }: { kompaniyaId: number; xarid: StornoXarid; onYop: () => void; onTayyor: (r: StornoTayyor) => void }) {
  const [sabab, setSabab] = useState('');
  // Bir oyna — bitta amal raqami: javob yo'qolib qayta bosilsa kirim ikkinchi marta qaytarilmaydi.
  const [op] = useState(() => yangiOperationId());
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState<string | null>(null);
  const yetarli = sabab.trim().length >= SABAB_KAMIDA;

  const yubor = async () => {
    if (!yetarli) { setXato(t('Sababni yozing (kamida {n} belgi).', { n: SABAB_KAMIDA })); return; }
    setBand(true); setXato(null);
    const r = await xaridKirimStorno({ kompaniyaId, xaridId: xarid.id, sabab: sabab.trim(), operationId: op });
    if (!r.ok) { setBand(false); setXato(stornoRadMatni(r)); return; }
    onTayyor(r);
  };
  const n = xarid.miqdor == null ? '—' : raqamFormatla(xarid.miqdor, { maximumFractionDigits: 3 });
  return (
    <OpsOyna ochiq sarlavha={t('Kirimni bekor qilish')} onYop={onYop} band={band}
      amallar={<>
        <button type="button" className="fz-btn min-h-[48px] px-4" disabled={band} onClick={onYop}>{t('Yopish')}</button>
        <button type="button" className="fz-btn fz-btn--danger min-h-[48px] px-4" disabled={band || !yetarli} onClick={() => void yubor()}>{t('Ha, kirimni bekor qilish')}</button>
      </>}>
      <p className="m-0 text-[13px] font-semibold text-text">{xarid.nomi} — {n} {xarid.birligi}</p>
      <ul className="m-0 list-disc space-y-1 pl-5 text-[13px] text-text-dim" data-testid="storno-oqibat">
        <li>{t('{n} {b} «{obyekt}» obyekt ombori qoldig‘idan chiqadi.', { n, b: xarid.birligi, obyekt: xarid.obyekt ?? '—' })}</li>
        <li>{t('Xarid yana «sotib olindi, kelishi kutilmoqda» holatiga qaytadi: to‘g‘ri miqdor bilan qayta qabul qilish yoki xaridni bekor qilish mumkin.')}</li>
        <li>{t('Kirish nazorati yozuvi ham bekor bo‘ladi. Asl kirim o‘chirilmaydi, tarixda «bekor» bo‘lib qoladi.')}</li>
        <li>{t('Xarid «to‘landi» deb belgilangan bo‘lsa, avval buxgalter to‘lov belgisini qaytaradi.')}</li>
      </ul>
      <label className="block text-[12px] font-medium text-text-dim">{t('Sabab (majburiy)')}
        <textarea value={sabab} maxLength={500} placeholder={t('Masalan: boshqa mol kelgan')} onChange={(e) => { setSabab(e.target.value); setXato(null); }}
          className="mt-1 min-h-[88px] w-full rounded-md border border-[var(--border-strong)] bg-bg p-3 text-[13px] text-text" />
      </label>
      {xato && <p className="m-0 text-[13px] text-danger" role="alert">{xato}</p>}
    </OpsOyna>
  );
}
