import { useMemo, useState } from 'react';
import { t, raqamFormatla } from '../../i18n/til';
import { useXaridNarx } from '../../api/t2-xarid-narx';
import { OgirXato } from '../../lib/og-ir-rpc-navbat';
import { materialTop, narxMateriallari, narxXulosa, type NarxXulosa } from '../../lib/xarid-narx/hisob';
import { NarxChizma } from '../taminot-nazorat/NarxChizma';
import { oyNomi } from '../taminot-nazorat/matn';
import { OmborVaraq } from '../ombor/OmborVaraq';
import { BoshYuza } from '../../umumiy/ui/Yuza';

/** Ta'minotchi savoli: «bu material narxi qanday o'zgardi va kimdan olsam arzon?» — bitta chizma va bitta xulosa. Faqat xarid narxlari (smeta va F-2 yo'q). */
export type NarxSorovi = { nomi: string; birligi: string | null } | null;
const pul = (v: number) => raqamFormatla(v, { maximumFractionDigits: 0 });

export function xulosaGap(x: NarxXulosa): string {
  const f = x.foiz == null ? null : Math.round(Math.abs(x.foiz) * 10) / 10;
  const birinchi = f == null ? t('Hali bitta oyda olingan, o‘zgarishini aytib bo‘lmaydi')
    : f < 1 ? t('Narx deyarli o‘zgarmagan')
    : (x.foiz as number) > 0 ? t('Narx {n}% oshdi', { n: raqamFormatla(f) }) : t('Narx {n}% tushdi', { n: raqamFormatla(f) });
  const ikkinchi = x.arzon ? t('hozir eng arzon ta’minotchi — {k}, {p} so‘m', { k: x.arzon.nom, p: pul(x.arzon.narx) })
    : x.taminotchiSoni === 1 ? t('oxirgi 3 oyda bitta ta’minotchidan olingan, solishtirishga boshqasi yo‘q')
    : x.taminotchiSoni > 1 ? t('ta’minotchilar narxi teng') : t('ta’minotchi yozilmagan');
  return `${birinchi}, ${ikkinchi}.`;
}

export function NarxTarixiOyna({ kompaniyaId, sorov, yop }: { kompaniyaId: number; sorov: NarxSorovi; yop: () => void }) {
  const so = useXaridNarx(kompaniyaId);
  const materiallar = useMemo(() => narxMateriallari(so.data?.kirimlar ?? []), [so.data]);
  const [qidir, setQidir] = useState('');
  const [kalit, setKalit] = useState<string | null>(null);
  const [royxat, setRoyxat] = useState(false);
  const soralgan = sorov ? materialTop(materiallar, sorov.nomi, sorov.birligi) : null;
  const m = kalit ? materiallar.find((x) => x.kalit === kalit) ?? null : sorov ? soralgan : materiallar[0] ?? null;
  const x = useMemo(() => (m ? narxXulosa(m) : null), [m]);
  const q = qidir.trim().toLowerCase();
  const topilgan = materiallar.filter((y) => !q || y.nomi.toLowerCase().includes(q)).slice(0, 30);
  const kod = so.error instanceof OgirXato ? so.error.code : undefined;
  return (
    <OmborVaraq sarlavha={m && !royxat ? m.nomi : t('Narx tarixi')} yop={yop} amal={m && !royxat && materiallar.length > 1
      ? <button type="button" className="dz-btn dz-btn--keng" onClick={() => { setRoyxat(true); setQidir(''); }}>{t('Boshqa material')}</button> : undefined}>
      {so.isPending && <div className="skel h-56 rounded-xl" role="status"><span className="sr-only">{t('Yuklanmoqda…')}</span></div>}
      {so.isError && <p role="alert" className="dz-matn">{kod === 'FUNKSIYA_YOQ' ? t('Narx tarixi bu bazada hali yoqilmagan.') : kod === 'HTTP_403' ? t('Xarid narxlarini ko‘rish uchun ruxsatingiz yo‘q.') : t('Narx tarixi ochilmadi.')}
        {kod !== 'FUNKSIYA_YOQ' && kod !== 'HTTP_403' && <> <button type="button" className="dz-havola" onClick={() => void so.refetch()}>{t('Qayta urinish')}</button></>}</p>}
      {so.data && materiallar.length === 0 && <BoshYuza matn={<p className="dz-sarlavha">{t('12 oyda narxi yozilgan kirim yo‘q.')}</p>} izoh={t('«Sotib oldim» deb narxini yozsangiz, shu yerda ko‘rinadi.')} />}
      {so.data && materiallar.length > 0 && !m && !royxat && <><p className="dz-matn">{t('{m}: oxirgi 12 oyda narx bilan olinmagan.', { m: sorov?.nomi ?? '' })}</p>
        <button type="button" className="dz-btn dz-btn--keng" onClick={() => setRoyxat(true)}>{t('Boshqa material')}</button></>}
      {royxat && <>
        <input type="search" className="dz-maydon" value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Material nomi')} aria-label={t('Material nomi')} autoFocus />
        <ul className="dz-royxat">{topilgan.map((y) => <li key={y.kalit}><button type="button" className="dz-qator w-full border-0 bg-transparent text-left text-text" onClick={() => { setKalit(y.kalit); setRoyxat(false); }}>
          <span className="dz-qator__o dz-matn break-words">{y.nomi}</span><span className="dz-izoh shrink-0">{t('{n} ta kirim', { n: y.narxli })}</span></button></li>)}</ul>
        {topilgan.length === 0 && <p className="dz-izoh">{t('Bunday material topilmadi.')}</p>}</>}
      {m && x && !royxat && <>
        <p className="dz-sarlavha" data-testid="narx-xulosa">{xulosaGap(x)}</p>
        <NarxChizma davrlar={x.oylar} yorliq={oyNomi} sarlavha={t('{m}: oylik narx', { m: m.nomi })} chiziqlar={[{ nom: t('1 {b} narxi, so‘m', { b: m.birligi }), rang: 'var(--accent)', qiymatlar: x.qiymatlar }]} />
        <p className="dz-izoh">{t('Faqat xarid narxlari, QQS siz.')}{x.ndsNomalum > 0 ? ' ' + t('{n} ta kirimda QQS holati yozilmagan.', { n: x.ndsNomalum }) : ''}</p></>}
    </OmborVaraq>
  );
}
