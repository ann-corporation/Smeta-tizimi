/**
 * «Menga qarz» — tashuvchi uchun: yetkazilgan reyslar mijoz bo'yicha, buxgalteriya modulisiz (server t2_yb_haqim_v1). Summa QQS siz, QQS alohida yorliqda.
 * To'lov tushgani tizimda saqlanmaydigan reyslarda bu ochiq aytiladi: kelishilgan summa ko'rsatiladi, qarz deb da'vo qilinmaydi.
 */
import { useCallback, useEffect, useState } from 'react';
import { ytHaqim } from '../../api/t2-yuk-park';
import { YT_XATO } from '../../api/t2-yuk-tashish';
import { serverYoq } from '../../api/t2-yuk-hujjat';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { sanaToshkent } from '../../lib/yuk-tashish/holat-qatori';
import { haqimXulosa, type Haqim as HaqimJavob, type MijozHaqi } from '../../lib/yuk-tashish/haqim';
import { TOLOV_SHAKLI_NOM } from '../yuk-birjasi/yuk-ui';

const pul = (v: number | null) => (v == null ? t('noma’lum') : <><FmtN val={v} kasr={Number.isInteger(v) ? 0 : 2} /> {t('so‘m')}</>);

function Mijoz({ m }: { m: MijozHaqi }) {
  return (
    <li className="flex flex-col gap-1 border-t border-border py-3 first:border-t-0">
      <span className="flex flex-wrap items-baseline justify-between gap-x-3"><b className="min-w-0 break-words text-[15px]">{m.mijoz ?? t('Mijoz nomi yo‘q')}</b><span className="dz-izoh">{t('{n} ta reys', { n: m.soni })}</span></span>
      <span><b className="dz-narx dz-narx--kichik">{pul(m.asos)}</b> <span className="dz-izoh">{t('QQS siz')} · {t('QQS')}: {pul(m.qqs)}</span></span>
      <span className="dz-izoh">{t('To‘lov shakli')}: {m.shakllar.length ? m.shakllar.map((s) => t(TOLOV_SHAKLI_NOM[s] ?? s)).join(', ') : t('kiritilmagan')}
        {m.engEski && ` · ${m.tolovMalum ? t('eng eski to‘lanmagan reys') : t('eng eski yetkazilgan reys')}: ${sanaToshkent(m.engEski)}`}</span>
      {m.tasdiqsiz > 0 && <span className="dz-izoh">{t('Yuk egasi hali tasdiqlamagan: {n} ta', { n: m.tasdiqsiz })}</span>}
    </li>
  );
}

export function Haqim({ belgi }: { /** Reyslar o'zgarsa qayta o'qiladi. */ belgi: string }) {
  const [d, setD] = useState<HaqimJavob | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const ol = useCallback(async () => { const r = await ytHaqim(); if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.code); }, []);
  useEffect(() => { void ol(); }, [ol, belgi]);
  const x = d ? haqimXulosa(d) : null;
  const nomalum = !!x && x.mijozlar.some((m) => !m.tolovMalum);
  return (
    <section id="haqim-s" className="dz-karta mt-4 flex flex-col gap-2" aria-label={t('Menga kim qancha to‘laydi')} data-testid="haqim">
      <h2 className="dz-sarlavha">{t('Menga kim qancha to‘laydi')}</h2>
      {xato && serverYoq(xato) && <p className="dz-izoh m-0" role="status">{t('Mijozlar bo‘yicha hisob server yangilangach ochiladi. Hozircha har reys hujjatida sverka bor.')}</p>}
      {xato && !serverYoq(xato) && <p className="dz-izoh m-0" role="alert">{t(YT_XATO[xato] ?? 'Xatolik yuz berdi. Qayta urining.')} <button type="button" className="dz-havola" onClick={() => void ol()}>{t('Qayta urinish')}</button></p>}
      {!d && !xato && <p className="dz-izoh m-0" role="status">{t('Yuklanmoqda…')}</p>}
      {x && <>
        {x.mijozlar.length === 0 && <p className="dz-izoh m-0">{t('Yetkazilgan reys hali yo‘q. Yetkazilgach mijoz va kelishilgan summa shu yerda chiqadi.')}</p>}
        {x.mijozlar.length > 0 && <ul className="m-0 list-none p-0">{x.mijozlar.map((m) => <Mijoz key={m.kalit} m={m} />)}</ul>}
        {nomalum && <p className="dz-izoh m-0 !text-warn" role="note">{t('Bu — kelishilgan summa. To‘lov tushgani va to‘lash muddati tizimda saqlanmaydi: olgan pulingizni bankdan yoki kassadan solishtiring.')}</p>}
        {x.tolangan > 0 && <p className="dz-izoh m-0">{t('To‘langani ma’lum: {n} ta reys (hisobga kirmagan).', { n: x.tolangan })}</p>}
        {x.qaytgan > 0 && <p className="dz-izoh m-0">{t('To‘lovi mijozga qaytarilgan: {n} ta reys (hisobga kirmagan).', { n: x.qaytgan })}</p>}
        {x.nizoda > 0 && <p className="dz-izoh m-0">{t('Nizoda: {n} ta reys (hisobga kirmagan).', { n: x.nizoda })}</p>}
        {d && !d.toliq && <p className="dz-izoh m-0 !text-warn">{t('Faqat oxirgi 500 reys ko‘rsatilgan.')}</p>}
      </>}
    </section>
  );
}
