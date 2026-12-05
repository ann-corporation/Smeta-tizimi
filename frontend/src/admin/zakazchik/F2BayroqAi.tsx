/**
 * F2BayroqAi.tsx — F-2 qizil bayroqlarga «AI izohi» (egasi 2026-12-05). Mavjud umumiy `AiYordamchiPanel` (agent sikli,
 * `/api/smeta-ai` `sahifa_suhbat`) qayta ishlatiladi; kontekst va o'qish vositasi `f2-bayroq-ai.ts` da.
 * AI tahlili pullik (pul modeli v3): tugmada taxminiy token narxi ko'rsatiladi, haqiqiy sarf serverda (`aiHisobli`).
 * Yozuv amali yo'q — AI faqat izohlaydi va pudratchidan nima so'rashni aytadi.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { t } from '../../i18n/til';
import { AiYordamchiPanel } from '../../umumiy/ui/ai-yordamchi/AiYordamchiPanel';
import type { SahifaVositalar } from '../../lib/ai-yordamchi/sikl';
import { buyruqTokenTaxmini } from '../../lib/ai-yordamchi/buyruq-narx';
import { tokenHolatOl, type TokenHolat } from '../../api/t2-token';
import { bayroqAiAmalTekshir, bayroqAiKontekst, bayroqAiOqi, type BayroqAiNatija } from './f2-bayroq-ai';

const namunalar = () => [
  t('Bayroqlarni izohla: nima sabab va pudratchidan nima so‘rash kerak?'),
  t('Qaysi aktni birinchi ko‘rib chiqish kerak va nega?'),
  t('АОСР yo‘q yashirin ishlar ro‘yxatini ber'),
];

export default function F2BayroqAi({ kompaniyaId, natijalar }: { kompaniyaId: number; natijalar: readonly BayroqAiNatija[] }) {
  const [ochiq, setOchiq] = useState(false);
  const [holat, setHolat] = useState<TokenHolat | null>(null);
  const nRef = useRef(natijalar); nRef.current = natijalar;

  useEffect(() => {
    let bekor = false;
    void tokenHolatOl(kompaniyaId).then((r) => { if (!bekor && r.ok) setHolat(r.natija); });
    return () => { bekor = true; };
  }, [kompaniyaId]);

  const kontekst = useMemo(() => bayroqAiKontekst(natijalar), [natijalar]);
  const taxmin = buyruqTokenTaxmini(holat, namunalar()[0], kontekst.length);

  const vositalar = useMemo((): SahifaVositalar => ({
    sahifa: 'f2',
    kontekst: () => bayroqAiKontekst(nRef.current),
    oqi: (s) => bayroqAiOqi(nRef.current, s),
    tekshir: bayroqAiAmalTekshir,
    nomi: (a) => a.izoh || a.tur,
    bajar: async () => [],
  }), []);

  return (
    <>
      <button type="button" className="fz-btn fz-btn--sm inline-flex items-center gap-1" onClick={() => setOchiq(true)} data-testid="f2-bayroq-ai"
        title={t('AI server tekshiruvini o‘qib, bayroqlarni izohlaydi va pudratchidan nima so‘rashni aytadi. Yozuv qilmaydi.')}>
        <Sparkles size={13} className="text-accent" />{t('AI izohi')}
        {taxmin != null && <span className="text-text-mute" data-testid="f2-bayroq-ai-narx">· ≈ {taxmin} {t('token')}</span>}
      </button>
      {/* Yopiq panel o'zining suzuvchi tugmasini chizadi — bu yerda faqat ochiq paytda (suhbat localStorage da saqlanadi). */}
      {ochiq && <AiYordamchiPanel kompaniyaId={kompaniyaId} vositalar={vositalar} saqlashKalit={`f2-bayroq:${kompaniyaId}`}
        ochiq={ochiq} onOchiq={setOchiq} sarlavha={t('F-2 bayroqlari: AI izohi')} namunalar={namunalar()} />}
    </>
  );
}
