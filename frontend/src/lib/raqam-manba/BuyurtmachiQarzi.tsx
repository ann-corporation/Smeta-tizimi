/** Qarzdorlik sahifasidagi buyurtmachi qarzi: rahbar paneli bilan bir xil paket, bir xil tanlovchi. */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { Money } from '../../umumiy/ui/tizim';
import { rahbarPanelOl, type RahbarPanel } from '../../api/t2-rahbar-panel';
import { TARIF, avansQismi, qarz, qarzQismi } from './index';
import { Qanday } from './Qanday';
import { QabulBelgisiz } from './QabulBelgisiz';

export function BuyurtmachiQarziKorinishi({ p }: { p: RahbarPanel }) {
  const q = qarz(p);
  const av = q.qiymat != null && q.qiymat < 0;
  return (
    <div data-testid="buyurtmachi-qarzi-qiymat">
      <p className="text-[12px] text-text-mute">{av ? t('Buyurtmachidan avans / ortiqcha to‘lov (QQS bilan)') : t('Buyurtmachi qarzi (QQS bilan)')}</p>
      <p className="text-[20px] font-semibold"><Money value={av ? avansQismi(q.qiymat) : qarzQismi(q.qiymat)} /></p>
      {q.asos === 'qabul' && <p className="text-[12.5px]" data-testid="qabul-qilinmagan">{t('Qabul kutilmoqda (qarzga kirmaydi)')}: <Money value={q.qabulQilinmagan} /></p>}
      {q.asos === 'belgisiz' && <QabulBelgisiz />}
      <Qanday matn={TARIF.qarz(q.asos)} />
    </div>
  );
}

export function BuyurtmachiQarzi({ kid }: { kid: number }) {
  const [h, setH] = useState<{ kid: number; p: RahbarPanel | null } | null>(null);
  useEffect(() => {
    let bekor = false;
    void rahbarPanelOl({ kompaniyaId: kid }).then((r) => { if (!bekor) setH({ kid, p: r.ok && r.natija.kartalar?.debitor ? r.natija : null }); });
    return () => { bekor = true; };
  }, [kid]);
  const joriy = h?.kid === kid ? h : null;
  // Shartlar JSX dan oldin.
  let tana = <p role="status" className="text-[12px] text-text-mute">{t('Buyurtmachi qarzi hisoblanmoqda…')}</p>;
  if (joriy?.p) tana = <BuyurtmachiQarziKorinishi p={joriy.p} />;
  else if (joriy) tana = <p className="text-[12.5px] text-text-mute">{t('Buyurtmachi qarzi')}: — · {t('o‘qib bo‘lmadi')}</p>;
  return (
    <section className="fz-panel" aria-label={t('Buyurtmachi qarzi')} data-testid="buyurtmachi-qarzi">{tana}</section>
  );
}
