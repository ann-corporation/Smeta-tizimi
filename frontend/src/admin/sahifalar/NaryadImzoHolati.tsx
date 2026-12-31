/**
 * Naryad qabulidan oldingi imzolar: usta va brigadir o'z telefonida imzolagan-imzolamagani. Qaysi o'rin shart ekanini server aytadi (ustasi yoki brigadiri yo'q firmada shart emas).
 * Bu faqat ko'rsatish: qoidani bazaning o'zi tekshiradi. Server hali aytmasa (eski baza) hech narsa chizilmaydi va qabul avvalgidek ishlaydi.
 */
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { naryadImzolariOl, type ImzoOrni } from '../../api/t2-maydon';
import { naryadImzolari } from '../../lib/quruvchi/maydon';
import type { Naryad } from '../../lib/naryad';
import { t } from '../../i18n/til';

export const ORIN_NOMI: Record<ImzoOrni, string> = { master: 'Usta', brigadir: 'Brigadir' };
type Satr = { orin: ImzoOrni; holat: 'bor' | 'eskirgan' | 'yoq'; sana: string | null; /** faqat shu odam imzolaydi */ ism: string | null; /** obyektda bunday odam yo'q */ odamsiz: boolean };

/** null - noma'lum yoki shart emas. `kutilmoqda` bo'sh - qabul qilsa bo'ladi. */
export function useNaryadImzolari(kid: number, n: Pick<Naryad, 'id' | 'obyekt_id' | 'holat' | 'versiya'>) {
  const [satrlar, setSatrlar] = useState<Satr[] | null>(null);
  const [soni, setSoni] = useState(0);
  const kerakmi = n.holat === 'berildi' || n.holat === 'bajarildi';
  useEffect(() => {
    let faol = true; setSatrlar(null);
    if (!kerakmi) return;
    void naryadImzolariOl(kid, n.obyekt_id).then((r) => {
      if (!faol || !r.ok || !r.kerak?.length) return;
      const h = naryadImzolari(r.qatorlar, n.id); const x = r.naryadlar?.find((y) => y.id === n.id);
      setSatrlar(r.kerak.map((orin) => ({ orin, holat: !h[orin] ? 'yoq' : h[orin]!.ozgargan ? 'eskirgan' : 'bor', sana: h[orin]?.imzolandi.slice(0, 10) ?? null, ism: orin === 'brigadir' ? x?.brigadir_ism ?? null : null, odamsiz: !!x?.biriktirilmagan?.includes(orin) })));
    }, () => undefined);
    return () => { faol = false; };
  }, [kid, n.id, n.obyekt_id, n.versiya, kerakmi, soni]);
  return { satrlar, kutilmoqda: (satrlar ?? []).filter((s) => s.holat !== 'bor').map((s) => s.orin), qayta: () => setSoni((x) => x + 1) };
}

export function NaryadImzoHolati({ holat, satrlar, qayta }: { holat: Naryad['holat']; satrlar: Satr[] | null; qayta: () => void }) {
  if (!satrlar) return null;
  const qolgan = satrlar.filter((s) => s.holat !== 'bor'); const odamsiz = qolgan.filter((s) => s.odamsiz);
  return (
    <div className="mt-3 rounded-md border border-border p-2" data-testid="naryad-imzo-holati">
      <div className="flex flex-wrap items-center gap-2">
        {satrlar.map((s) => <span key={s.orin} className={`inline-flex min-h-8 items-center rounded border px-2 text-[12px] ${s.holat === 'bor' ? 'border-ok text-ok' : 'border-border text-text-dim'}`}>
          {s.holat === 'bor' ? `✓ ${t(ORIN_NOMI[s.orin])} · ${s.sana}` : `${t(ORIN_NOMI[s.orin])}${s.ism ? ` ${s.ism}` : ''}: ${s.odamsiz ? t('obyektga biriktirilmagan') : s.holat === 'eskirgan' ? t('imzosi eskirgan') : t('imzo kutilmoqda')}`}</span>)}
        {qolgan.length > 0 && <button type="button" onClick={qayta} className="inline-flex min-h-11 items-center gap-1 rounded border border-border px-2 text-[12px]"><RefreshCw size={14} aria-hidden="true" />{t('Yangilash')}</button>}
      </div>
      {qolgan.length > 0 && <p className="m-0 mt-1 text-[12px] text-text-dim" role="status">{holat === 'berildi' ? t('Avval bajarilgan hajmni belgilang. Keyin usta va brigadir telefonidagi «Bugun» sahifasida imzolaydi, shundan so‘ng qabul qilasiz.')
        : t('Qabul imzodan keyin ochiladi: ular telefonidagi «Bugun» sahifasida imzolaydi.')}</p>}
      {odamsiz.length > 0 && <p className="m-0 mt-1 text-[12px] text-warning" role="alert">{t('Bu obyektga biriktirilmagan: {kim}. Avval «Odamlar» oynasidan qo‘shing, shunda imzolay oladi. Ruxsatingiz bo‘lmasa, rahbaringizga ayting.', { kim: odamsiz.map((s) => t(ORIN_NOMI[s.orin])).join(', ') })}</p>}
    </div>
  );
}
