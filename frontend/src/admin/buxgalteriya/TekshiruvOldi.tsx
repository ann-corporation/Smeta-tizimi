import { useCallback, useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import { buxJurnalOl, buxOsvOl, buxTolovOl, type BuxJurnal, type BuxOsv, type BuxTolovRoyxat } from '../../api/t2-bux-hisob';
import { bankMosligi, tekshiruvBandlari, type TekshiruvBand } from '../../lib/buxgalteriya/tekshiruv';
import { TekshirHolat } from './TekshirHolat';
import { FakturalanmaganIshlar } from './YangiOqishlar';
import { BankFarqMatni } from './BankMosligi';
import { BankFarqHujjatlar } from './BankFarqHujjatlar';
import { HujjatHavola } from './HujjatHavola';
import { MANBA_NOM } from '../../lib/buxgalteriya/hisob';
import { Son, XatoQator } from './umumiy';
import type { Davr } from './yordamchi';

const ENG_KOP = 10;
/** Qayerda tuzatiladi: hisob kartochkasi (qoldiq), provodkalar jurnali (yozuv), ish haqi yoki QQS reyestri. */
export type TekshiruvManzil = { tab: 'kartochka' | 'jurnal' | 'ishhaqi'; hisob: string | null };
const manzil = (id: TekshiruvBand['id'], hisob: string | null): TekshiruvManzil =>
  id === 'ish_haqi' ? { tab: 'ishhaqi', hisob } : { tab: id === 'manfiy_pul' || id === 'teskari' ? 'kartochka' : 'jurnal', hisob };
const TUZATISH: Record<TekshiruvBand['id'], () => string> = {
  manfiy_pul: () => t('Kartochkani ochish'), teskari: () => t('Kartochkani ochish'),
  takror: () => t('Jurnalda ko‘rish'), bank_mos: () => t('Jurnalda ko‘rish'), qqssiz: () => t('Jurnalda ko‘rish'), ish_haqi: () => t('Ish haqini ochish'), kontragentsiz: () => t('Jurnalda ko‘rish'),
};

/** Buxgalter «tekshiruv oldi» paneli — faqat o'qish: ОСВ va jurnaldagi yozuvlardan; har qator tuzatiladigan joyga olib boradi. */
export function TekshiruvOldi({ kid, davr, versiya, onOch }: { kid: number; davr: Davr; versiya: number; onOch: (m: TekshiruvManzil) => void }) {
  const [osv, setOsv] = useState<BuxOsv | null>(null);
  const [jur, setJur] = useState<BuxJurnal | null>(null);
  const [tolov, setTolov] = useState<BuxTolovRoyxat | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [yuk, setYuk] = useState(true);
  const yukla = useCallback(async () => {
    setYuk(true); setXato(null);
    const [o, j] = await Promise.all([buxOsvOl(kid, { dan: davr.dan, gacha: davr.gacha }), buxJurnalOl(kid, { dan: davr.dan, gacha: davr.gacha, limit: 500 })]);
    /* To'lovlar o'qilmasa qolgan bandlar ishlayveradi; bank solishtiruvi ko'rsatilmaydi. */
    let p: Awaited<ReturnType<typeof buxTolovOl>> | null = null;
    try { p = await buxTolovOl(kid, { dan: davr.dan, gacha: davr.gacha }); } catch { p = null; }
    setTolov(p?.ok && Array.isArray(p.natija?.tolovlar) ? p.natija : null);
    setOsv(o.ok && Array.isArray(o.natija.qatorlar) ? o.natija : null);
    setJur(j.ok && Array.isArray(j.natija.qatorlar) ? j.natija : null);
    if (!o.ok) setXato(o.error); else if (!j.ok) setXato(j.error);
    setYuk(false);
  }, [kid, davr.dan, davr.gacha]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const bandlar = useMemo(() => tekshiruvBandlari(osv, jur?.qatorlar ?? null, jur?.jami ?? 0, tolov), [osv, jur, tolov]);
  const muammo = bandlar.filter((b) => b.holat === 'farq').length;
  const nomalum = bandlar.filter((b) => b.holat === 'nomalum').length;

  return (
    <div className="space-y-3">
      <XatoQator xato={xato} qayta={() => void yukla()} />
      {yuk ? <p role="status" className="text-[12.5px] text-text-mute">{t('Yuklanmoqda…')}</p> : <>
        <p className="text-[15px] font-semibold" data-testid="tekshiruv-bosh">
          {muammo > 0 ? t('Soliq tekshiruvidan oldin {n} ta joyni tuzating.', { n: muammo })
            : nomalum > 0 ? t('{n} ta bandni tekshirib bo‘lmadi.', { n: nomalum }) : t('Bu davr yozuvlarida shu beshta xato topilmadi.')}
        </p>
        <ul className="m-0 list-none space-y-2 p-0">
          {bandlar.map((b) => (
            <li key={b.id} className="fz-panel space-y-1" data-testid={`tekshiruv-${b.id}`}>
              <b className="text-[13px]">{b.nom}</b>
              <TekshirHolat holat={b.holat} sabab={b.sabab} nom={b.id === 'bank_mos' ? undefined : b.holat === 'farq' ? t('{n} ta topildi', { n: b.qatorlar.length }) : b.holat === 'mos' ? t('Topilmadi') : undefined} />
              {b.id === 'bank_mos' && b.holat === 'farq' && <><BankFarqMatni m={bankMosligi(osv, tolov)} /><BankFarqHujjatlar kid={kid} davr={davr} versiya={versiya} /></>}
              {b.qatorlar.length > 0 && (
                <ul className="m-0 list-none divide-y divide-border p-0">
                  {b.qatorlar.slice(0, ENG_KOP).map((q) => (
                    <li key={q.kalit} className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 py-1 text-[12.5px]">
                      <span className={`min-w-0 flex-1 break-words ${q.juft ? 'basis-full sm:basis-0' : ''}`}>{q.matn}
                        {q.juft?.map((p) => (
                          <span key={p.id} className="block text-text-dim" data-testid="takror-yozuv">
                            #{p.id} · {p.sana.slice(0, 10)} · {p.dt} → {p.kt} · {p.tur === 'qolda' ? t('Qo‘lda') : t('Avtomatik')} · {MANBA_NOM[p.manba_tur] ? t(MANBA_NOM[p.manba_tur]) : p.manba_tur} · <HujjatHavola p={p} />
                          </span>
                        ))}
                      </span>
                      <Son v={q.summa} />
                      <button type="button" className="fz-btn" onClick={() => onOch(manzil(b.id, q.hisob))}>{TUZATISH[b.id]()}</button>
                    </li>
                  ))}
                </ul>
              )}
              {b.qatorlar.length > ENG_KOP && <p className="text-[12px] text-text-mute">{t('Yana {n} ta', { n: b.qatorlar.length - ENG_KOP })}</p>}
            </li>
          ))}
        </ul>
      </>}
      <FakturalanmaganIshlar kid={kid} versiya={versiya} />
    </div>
  );
}
