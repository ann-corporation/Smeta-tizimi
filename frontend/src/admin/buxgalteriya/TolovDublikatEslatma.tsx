import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { dublikatSababMatni, tolovDublikatTekshir, type DublikatTolov } from '../../api/t2-tolov-dublikat';
import { ddmmyyyy } from './yordamchi';

/**
 * Kiritish paytida (saqlashdan OLDIN) eslatma: «shu shartnomada shunday to'lov allaqachon bor». Hech narsani bloklamaydi — «Qo'shish» tugmasi
 * avvalgidek ishlaydi. Maydonlar to'liq bo'lmasa yoki server javob bermasa (migratsiya yo'q, tarmoq) — jim.
 */
export function TolovDublikatEslatma({ kid, shartnomaId, summa, sana, tur, hujjatRaqam }: { kid: number; shartnomaId: number | null; summa: number; sana: string; tur?: string; hujjatRaqam?: string | null }) {
  const [royxat, setRoyxat] = useState<DublikatTolov[]>([]);
  useEffect(() => {
    let bekor = false;
    if (!shartnomaId || !Number.isFinite(summa) || summa <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(sana)) { setRoyxat([]); return; }
    const taymer = setTimeout(() => {
      void tolovDublikatTekshir({ kompaniyaId: kid, shartnomaId, summa, sana, hujjatRaqam, tur }).then((r) => { if (!bekor) setRoyxat(r.ok ? r.dublikatlar : []); });
    }, 400);
    return () => { bekor = true; clearTimeout(taymer); };
  }, [kid, shartnomaId, summa, sana, tur, hujjatRaqam]);
  if (royxat.length === 0) return null;
  const birinchi = royxat[0];
  return (
    <p role="status" className="m-0 text-[12.5px] text-warn">
      {t('Diqqat: shu shartnomada xuddi shunday to‘lov bor ({sana}, {sabab}). Agar bu boshqa to‘lov bo‘lsa, davom eting — saqlanadi.', { sana: birinchi.sana ? ddmmyyyy(birinchi.sana) : '—', sabab: dublikatSababMatni(birinchi.sabab, t) })}
      {royxat.length > 1 ? ` ${t('Yana {n} ta.', { n: royxat.length - 1 })}` : ''}
    </p>
  );
}
