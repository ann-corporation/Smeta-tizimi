/**
 * Rahbarning birinchi ekrani: bugungi pul va 7 kunlik to'lov. Manba — buxgalteriyaning mavjud o'qishi (ОСВ):
 * kassa/bank hisoblari (50xx, 51xx, 52xx) bugungi qoldig'i. Manba yo'q bo'lsa «—» va sababi (0 emas).
 */
import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { Money } from '../../umumiy/ui/tizim';
import { buxOsvOl, type BuxOsvQator } from '../../api/t2-bux-hisob';
import { bugunToshkent } from '../aosr-sana';
import { yigindi2 } from '../hisob-yadro/yaxlit';

/** Kassa va bank hisoblari qoldig'i; bunday hisobda provodka yo'q bo'lsa — null (0 emas). */
export function pulQoldigi(qatorlar: readonly BuxOsvQator[]): number | null {
  const pul = qatorlar.filter((q) => /^5[012]/.test(q.kod));
  return pul.length ? yigindi2(pul.map((q) => q.yopilish)) : null;
}

export function PulBugunKorinishi({ pul, sabab }: { pul: number | null; sabab: string | null }) {
  return (
    <section className="fz-panel grid gap-3 sm:grid-cols-2" aria-label={t('Bugungi pul')} data-testid="pul-bugun">
      <div data-testid="pul-kassa">
        <p className="text-[12px] text-text-mute">{t('Bugun kassa va bankda')}</p>
        <p className="text-[20px] font-semibold"><Money value={pul} /></p>
        <p className="text-[11px] text-text-mute">{sabab ?? t('Buxgalteriya kassa va bank hisoblari qoldig‘i.')}</p>
      </div>
      <div data-testid="pul-7kun">
        <p className="text-[12px] text-text-mute">{t('7 kunda to‘lanadi (yetkazuvchi va subpudratchi)')}</p>
        <p className="text-[20px] font-semibold">—</p>
        <p className="text-[11px] text-text-mute">{t('Yetkazib berish va subpudrat hujjatlarida to‘lov muddati saqlanmaydi.')}</p>
      </div>
    </section>
  );
}

export function PulBugun({ kid }: { kid: number }) {
  const [h, setH] = useState<{ kid: number; pul: number | null; sabab: string | null } | null>(null);
  useEffect(() => {
    let bekor = false;
    const oqilmadi = () => { if (!bekor) setH({ kid, pul: null, sabab: t('Buxgalteriyani o‘qib bo‘lmadi yoki ruxsat yo‘q.') }); };
    void buxOsvOl(kid, { dan: '2000-01-01', gacha: bugunToshkent() }).then((r) => {
      if (bekor) return;
      if (!r?.ok || !Array.isArray(r.natija?.qatorlar)) { oqilmadi(); return; }
      const pul = pulQoldigi(r.natija.qatorlar);
      setH({ kid, pul, sabab: pul == null ? t('Kassa va bank bo‘yicha provodka kiritilmagan.') : null });
    }, oqilmadi);
    return () => { bekor = true; };
  }, [kid]);
  const joriy = h?.kid === kid ? h : null;
  return <PulBugunKorinishi pul={joriy?.pul ?? null} sabab={joriy ? joriy.sabab : t('Yuklanmoqda…')} />;
}
