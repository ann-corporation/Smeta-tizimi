/** Kadrlar xodimining birinchi ekrani tepasi: bugun nima kutilmoqda (lib/hr/kadr-bugun). Yozmaydi. Faqat `hr.write` bor odamga ko'rsatiladi (Hr.tsx). */
import { useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { hrOyOl, type HrOy, type HrXodim } from '../../api/t2-hr';
import { hseKengaytmaOl } from '../../api/t2-hse';
import type { HseGuvohnoma } from '../../lib/hse/kengaytma';
import { kadrBugun, type KadrHujjatIshi } from '../../lib/hr/kadr-bugun';
import { oldingiOy } from '../../lib/buxgalteriya/topilma';
import { qoldaOl } from '../../lib/hr/hujjat/xotira';
import { IshRoyxati } from '../../components/idora/IshRoyxati';
import type { Manba } from '../../lib/idora/ish-royxati';

const oyJavob = (r: unknown): HrOy | null => { const x = r as HrOy | null; return x && x.ok && Array.isArray(x.kunlar) && Array.isArray(x.tabel) && Array.isArray(x.tatillar) ? x : null; };

export function KadrBugun({ kid, xodimlar, onTabel, onKarta, onHujjat }: {
  kid: number; xodimlar: readonly HrXodim[]; onTabel: (oy: string) => void; onKarta: (kadrId: number) => void; onHujjat: (x: KadrHujjatIshi) => void;
}) {
  const bugun = bugunToshkent();
  const [versiya, setVersiya] = useState(0);
  const [m, setM] = useState<{ bu?: Manba<HrOy>; otgan?: Manba<HrOy>; guv?: Manba<HseGuvohnoma[]> }>({});
  useEffect(() => {
    let bekor = false;
    setM({});
    const yoz = (x: typeof m) => { if (!bekor) setM((o) => ({ ...o, ...x })); };
    void hrOyOl(kid, bugun.slice(0, 7)).then((r) => yoz({ bu: oyJavob(r) }), () => yoz({ bu: null }));
    void hrOyOl(kid, oldingiOy(bugun)).then((r) => yoz({ otgan: oyJavob(r) }), () => yoz({ otgan: null }));
    void hseKengaytmaOl(kid, null).then((r) => yoz({ guv: r.ok ? r.guvohnomalar : null }), () => yoz({ guv: null }));
    return () => { bekor = true; };
  }, [kid, bugun, versiya]);
  const d = useMemo(() => {
    const ombor = typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
    return kadrBugun({ bugun, xodimlar, buOy: m.bu, otganOy: m.otgan, guvohnomalar: m.guv, raqamBor: (id, tur) => !!qoldaOl(ombor, kid, id, tur).raqam?.trim() });
  }, [bugun, xodimlar, m, kid]);

  const tugma = 'fz-btn min-h-11';
  return (
    <IshRoyxati testId="kadr-bugun" sarlavha={t('Bugun sizdan kutilmoqda')} r={d} bosh={t('Tabel, muddatlar va buyruqlar bo‘yicha kutayotgan ish yo‘q')} qayta={() => setVersiya((x) => x + 1)}
      ichki={(q) => {
        if (q.id === 'tabel_yopilmagan') return <button type="button" className={`${tugma} fz-btn--primary`} onClick={() => onTabel(d.otganOy)}>{t('Tabelni ochish')}</button>;
        if (q.id === 'tabel_boshliq') return <button type="button" className={tugma} onClick={() => onTabel(bugun.slice(0, 7))}>{t('Tabelni ochish')}</button>;
        if (q.id === 'kartasiz') return <button type="button" className={tugma} onClick={() => { const x = xodimlar.find((y) => !y.hr_bor); if (x) onKarta(x.kadr_id); }}>{t('Kartani to‘ldirish')}</button>;
        const h = d.hujjatlar[q.id];
        return h ? <>{h.slice(0, 6).map((x) => <button key={x.kadrId} type="button" className={tugma} onClick={() => onHujjat(x)}>{x.ism} · {x.sana.split('-').reverse().slice(0, 2).join('.')}</button>)}
          {h.length > 6 && <span className="self-center text-[13px] text-text-dim">{t('yana {n} ta', { n: h.length - 6 })}</span>}</> : null;
      }}
      ost={<p className="m-0 text-[12px] text-text-mute">{t('Tizim bilmaydi: mehnat shartnomasi tugash sanasi va pasport muddati hozircha kiritilmaydi. Buyruq raqamini hujjatga yozsangiz, eslatma shu qurilmada yopiladi.')}</p>} />
  );
}
