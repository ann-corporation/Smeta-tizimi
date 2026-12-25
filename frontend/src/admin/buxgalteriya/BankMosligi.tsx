import { useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { buxOsvOl, buxTolovOl } from '../../api/t2-bux-hisob';
import { bankMosligi, type BankMosligi as Moslik } from '../../lib/buxgalteriya/tekshiruv';
import { Son } from './umumiy';
import { BankFarqHujjatlar } from './BankFarqHujjatlar';
import type { Davr } from './yordamchi';

/** Ikki raqam va farq — qayerdan kelgani bilan. */
export function BankFarqMatni({ m }: { m: Moslik }) {
  return (
    <div className="text-[12.5px]" data-testid="bank-farq">
      <p className="font-semibold text-danger">{t('Bank qoldig‘i to‘lovlar bilan mos emas')}: {t('farq')} <Son v={m.farq} qalin /></p>
      <p>{t('5110 hisobning davr harakati (Dt − Kt)')}: <Son v={m.kitob} /> · {t('to‘lovlar reestri (kirim − chiqim)')}: <Son v={m.reestr} /></p>
      <p className="text-text-mute">{t('Farqni quyidagi hujjatlar tashkil qiladi.')}{m.provodkasiz > 0 ? ` ${t('{n} ta to‘lov hali provodkaga aylanmagan.', { n: m.provodkasiz })}` : ''}</p>
    </div>
  );
}

/** ОСВ va balans ustidagi ogohlantirish: faqat farq topilganda ko'rinadi (mos yoki o'qilmagan bo'lsa — jim, yashil belgi qo'ymaydi). */
export function BankOgoh({ kid, davr, versiya }: { kid: number; davr: Davr; versiya: number }) {
  const [m, setM] = useState<Moslik | null>(null);
  useEffect(() => {
    let tirik = true;
    const oqi = async () => {
      try {
        const [o, p] = await Promise.all([buxOsvOl(kid, { dan: davr.dan, gacha: davr.gacha }), buxTolovOl(kid, { dan: davr.dan, gacha: davr.gacha })]);
        if (tirik) setM(bankMosligi(o.ok && Array.isArray(o.natija?.qatorlar) ? o.natija : null, p.ok && Array.isArray(p.natija?.tolovlar) ? p.natija : null));
      } catch { if (tirik) setM(null); }
    };
    void oqi();
    return () => { tirik = false; };
  }, [kid, davr.dan, davr.gacha, versiya]);
  if (m?.holat !== 'farq') return null;
  return <div role="alert" className="rounded-md border border-danger/40 bg-danger/5 px-3 py-2"><BankFarqMatni m={m} /><BankFarqHujjatlar kid={kid} davr={davr} versiya={versiya} /></div>;
}
