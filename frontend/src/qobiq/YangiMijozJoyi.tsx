/**
 * Yangi mijozning boshlash joyi (2026-12-31): kirgan odam endi /q/bosh ga tushadi, «Birinchi qadamlar» va ushlangan bonus kartasi esa
 * faqat eski /admin/bugun da qolib ketgan edi. Komponentlar AYNAN o'shalar (nusxa yo'q); ular `/admin/...` yo'llarini kutadi — SanalYonaltirgich ichida.
 * Hamma qadam va telefon tayyor bo'lsa hech narsa chizilmaydi va kodi ham yuklanmaydi (bitta yengil holat so'rovi, 60 s kesh).
 */
import { Suspense, lazy } from 'react';
import { useKompaniya } from '../umumiy/kontekst/KompaniyaKontekst';
import { useFaollikHolat } from '../api/t2-faollik';
import { SanalYonaltirgich } from './nativ/SanalYonaltirgich';

const BirinchiQadamlar = lazy(() => import('../components/modullarim/BirinchiQadamlar').then((m) => ({ default: m.BirinchiQadamlar })));
const TelefonBonusKarta = lazy(() => import('../components/telefon/TelefonBonusKarta').then((m) => ({ default: m.TelefonBonusKarta })));

/** Boshlash joyi kerakmi: direktor, va biror asosiy qadam yoki telefon tasdig'i qolgan. */
export function useYangiMijozKerak(qadamlar: boolean): boolean {
  const k = useKompaniya();
  const h = useFaollikHolat(!k.globalRejim && !k.superadmin && k.joriy?.is_director ? k.joriy.id : null).data;
  return !!h && !(h.telefon && (h.tayyor || !qadamlar));
}

/** `qadamlar` — pudratchi ish joyida cheklist; boshqa tomonlarda Bosh'ning o'z bloki bor, u yerda faqat bonus kartasi. */
export function YangiMijozJoyi({ qadamlar, className = '' }: { qadamlar: boolean; className?: string }) {
  const k = useKompaniya();
  const kid = !k.globalRejim && !k.superadmin && k.joriy?.is_director ? k.joriy.id : null;
  const h = useFaollikHolat(kid).data;
  const kerak = useYangiMijozKerak(qadamlar);
  if (!h || !kerak) return null;
  return (
    <SanalYonaltirgich>
      <Suspense fallback={null}>
        <div className={className} data-testid="yangi-mijoz-joyi">
          {!h.telefon && <TelefonBonusKarta />}
          {qadamlar && <BirinchiQadamlar />}
        </div>
      </Suspense>
    </SanalYonaltirgich>
  );
}
