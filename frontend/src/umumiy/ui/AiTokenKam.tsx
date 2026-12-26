/**
 * «Tokenlar yetarli emas» javobi ostidagi holat: joriy balans (mavjud token_holat_v1), nima kerakligi va tarif sahifasi.
 * Narx/hisob mantig'i yo'q — server qoidasi (balans 0 dan katta bo'lishi kerak) faqat tushuntiriladi.
 */
import { useEffect, useState } from 'react';
import { tokenHolatOl } from '../../api/t2-token';
import { balansMatni, balansSoni } from '../../qobiq/balans';
import { t } from '../../i18n/til';
import { BEPUL_SAVOLLAR } from '../../lib/raqam-manba/tez-savol';

export function AiTokenKam({ kompaniyaId, onTarif }: { kompaniyaId: number; onTarif: () => void }) {
  const [balans, setBalans] = useState<number | null>(null);
  useEffect(() => {
    let tirik = true;
    void Promise.resolve(tokenHolatOl(kompaniyaId))
      .then((r) => { if (tirik && r?.ok) setBalans(balansSoni(r.natija?.balans)); })
      .catch(() => { /* balans o'qilmadi — «—» qoladi */ });
    return () => { tirik = false; };
  }, [kompaniyaId]);
  return (
    <div className="fz-note fz-note--info mt-2 flex-col items-start gap-1 text-xs" data-testid="ai-token-kam">
      <span>{t('Joriy balans')}: <b className="tabular-nums">{balansMatni(balans)}</b></span>
      <span>{t('Savol yuborish uchun balans 0 dan katta bo‘lishi kerak; sarf javob uzunligiga bog‘liq. Savolingiz yozish maydonida saqlandi.')}</span>
      <span>{t('Bu savollar bepul, tokensiz javob beriladi:')} {BEPUL_SAVOLLAR().join(' · ')}</span>
      <button type="button" className="fz-btn fz-btn--sm" onClick={onTarif}>{t('Tarif va hisobni to‘ldirish')}</button>
    </div>
  );
}
