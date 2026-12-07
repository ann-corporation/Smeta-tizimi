/**
 * QabulTayyorlikAi.tsx — «Qabul tayyorligi» paneliga «AI tekshiruvi» (egasi 2026-12-05). Mavjud umumiy `AiYordamchiPanel`
 * (agent sikli, `/api/smeta-ai` `sahifa_suhbat`) qayta ishlatiladi; kontekst va o'qish vositasi `qabul-tayyorlik-ai.ts` da.
 * AI tahlili pullik (pul modeli v3): tugmada taxminiy token narxi, haqiqiy sarf serverda. Yozuv amali yo'q.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { t } from '../../i18n/til';
import { AiYordamchiPanel } from '../../umumiy/ui/ai-yordamchi/AiYordamchiPanel';
import type { SahifaVositalar } from '../../lib/ai-yordamchi/sikl';
import { buyruqTokenTaxmini } from '../../lib/ai-yordamchi/buyruq-narx';
import { tokenHolatOl, type TokenHolat } from '../../api/t2-token';
import { qabulAiAmalTekshir, qabulAiKontekst, qabulAiOqi, type QabulAiMalumot } from './qabul-tayyorlik-ai';

const namunalar = () => [
  t('Obyekt yakuniy qabulga tayyormi? Nima yetishmaydi?'),
  t('Qabul dalolatnomasidan oldin pudratchi nima qilishi kerak?'),
  t('Texnik nazorat va laboratoriyadan nima kutilmoqda?'),
];

export default function QabulTayyorlikAi({ kompaniyaId, malumot }: { kompaniyaId: number; malumot: QabulAiMalumot }) {
  const [ochiq, setOchiq] = useState(false);
  const [holat, setHolat] = useState<TokenHolat | null>(null);
  const mRef = useRef(malumot); mRef.current = malumot;

  useEffect(() => {
    let bekor = false;
    void tokenHolatOl(kompaniyaId).then((r) => { if (!bekor && r.ok) setHolat(r.natija); }).catch(() => undefined);
    return () => { bekor = true; };
  }, [kompaniyaId]);

  const kontekst = useMemo(() => qabulAiKontekst(malumot), [malumot]);
  const taxmin = buyruqTokenTaxmini(holat, namunalar()[0], kontekst.length);

  const vositalar = useMemo((): SahifaVositalar => ({
    sahifa: 'f2',
    kontekst: () => qabulAiKontekst(mRef.current),
    oqi: (s) => qabulAiOqi(mRef.current, s),
    tekshir: qabulAiAmalTekshir,
    nomi: (a) => a.izoh || a.tur,
    bajar: async () => [],
  }), []);

  return (
    <>
      <button type="button" className="fz-btn fz-btn--sm inline-flex items-center gap-1" onClick={() => setOchiq(true)} data-testid="qabul-ai"
        title={t('AI qabul tayyorligini o‘qib, nima yetishmasligini va kim nima qilishini aytadi. Yozuv qilmaydi.')}>
        <Sparkles size={13} className="text-accent" />{t('AI tekshiruvi')}
        {taxmin != null && <span className="text-text-mute" data-testid="qabul-ai-narx">· ≈ {taxmin} {t('token')}</span>}
      </button>
      {/* Yopiq panel o'zining suzuvchi tugmasini chizadi — bu yerda faqat ochiq paytda. */}
      {ochiq && <AiYordamchiPanel kompaniyaId={kompaniyaId} vositalar={vositalar} saqlashKalit={`qabul-tayyorlik:${kompaniyaId}`}
        ochiq={ochiq} onOchiq={setOchiq} sarlavha={t('Qabul tayyorligi: AI tekshiruvi')} namunalar={namunalar()} />}
    </>
  );
}
