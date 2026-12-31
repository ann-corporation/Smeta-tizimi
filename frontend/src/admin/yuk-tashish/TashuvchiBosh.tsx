/**
 * Tashuvchi uyi («Tashuvchi» bo'limi tepasi): mashina, haydovchi, ochiq buyurtma, bugungi reys, kelishilgan pul — va bitta keyingi ish.
 * Faqat mavjud o'qish amallari (park, reys, lenta) dan. Server bilmaydigan narsa (mashina bandligi/ta'miri, to'lov holati) taxmin qilinmaydi — ochiq aytiladi.
 */
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { daromad, type DaromadQism } from '../../lib/yuk-tashish/holat-qatori';
import { firmaHaydovchilari, type OzPark } from '../../lib/yuk-tashish/park';
import type { MashinaQator, MenikiBron, ParkHaydovchi } from '../../api/t2-yuk-tashish';

type Kirish = { park: { haydovchilar: ParkHaydovchi[]; mashinalar: MashinaQator[] }; reyslar: MenikiBron[]; /** null — lenta serveri yo'q. */ ochiq: number | null; /** Haydovchi kartochkalari; null — serveri yo'q yoki hali o'qilmagan. */ oz?: OzPark | null };

/** Sonlar va keyingi ish — sof, sinov uchun alohida. */
export function tashuvchiHolati({ park, reyslar, ochiq, oz = null }: Kirish) {
  const mashina = park.mashinalar.filter((m) => m.holat === 'faol').length;
  const haydovchi = firmaHaydovchilari(park.haydovchilar, oz);
  const faolReys = reyslar.filter((b) => b.holat === 'bron' || b.holat === 'yolda');
  const bandId = new Set(faolReys.map((b) => b.haydovchi_id).filter((x): x is number => x != null));
  const bandKarta = new Set(faolReys.map((b) => b.haydovchi_karta_id).filter((x): x is number => x != null));
  const bosh = haydovchi.filter((h) => !(h.foydalanuvchiId != null && bandId.has(h.foydalanuvchiId)) && !(h.karta != null && bandKarta.has(h.karta))).length;
  const tayinlanmagan = faolReys.filter((b) => b.haydovchi_id == null && b.haydovchi_karta_id == null).length;
  const keyingi = mashina === 0 ? 'mashina' as const : haydovchi.length === 0 ? 'haydovchi' as const : tayinlanmagan > 0 ? 'tayinla' as const : ochiq ? 'buyurtma' as const : 'kutish' as const;
  return { mashina, haydovchi: haydovchi.length, bosh, faolReys: faolReys.length, tayinlanmagan, keyingi };
}

const tugma = 'dz-btn dz-btn--keng dz-btn--asosiy';
/** Shu sahifadagi bo'limga (yangi qobiqda `#` havola yo'lni buzmasin). */
const surish = (id: string, zaxira?: string) => () => (document.getElementById(id) ?? (zaxira ? document.getElementById(zaxira) : null))?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export function TashuvchiBosh({ park, reyslar, ochiq, oz }: Kirish) {
  const h = tashuvchiHolati({ park, reyslar, ochiq, oz });
  const pul = daromad(reyslar.filter((b) => b.holat === 'yetkazildi' || b.holat === 'yopildi'), new Date().toISOString());
  const summa = (q: DaromadQism) => (q.soni > 0 && q.soni === q.narxsiz ? '—' : <FmtN val={q.summa} kasr={Number.isInteger(q.summa) ? 0 : 2} />);
  const karta = (nom: string, qiymat: React.ReactNode, izoh: string) => (
    <div className="min-w-0 rounded-2xl bg-surface-2 p-3"><span className="dz-izoh block">{nom}</span><b className="dz-narx dz-narx--kichik block break-words">{qiymat}</b><span className="dz-izoh block">{izoh}</span></div>
  );
  return (
    <section aria-label={t('Bugungi holat')} className="mb-4 flex flex-col gap-3" data-testid="tashuvchi-bosh">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        {karta(t('Mashinalar'), h.mashina, h.mashina ? t('parkda') : t('hali yo‘q'))}
        {karta(t('Haydovchilar'), h.haydovchi, h.haydovchi ? t('{n} ta bo‘sh', { n: h.bosh }) : t('hali yo‘q'))}
        {karta(t('Ochiq buyurtmalar'), ochiq ?? '—', ochiq == null ? t('server yangilanmagan') : t('hozir'))}
        {karta(t('Faol reyslar'), h.faolReys, t('bugun yetkazildi: {n}', { n: pul.bugun.soni }))}
        {karta(t('Shu hafta (QQS siz)'), summa(pul.hafta), t('{n} ta reys, kelishilgan narx', { n: pul.hafta.soni }))}
      </div>
      {h.keyingi === 'mashina' && <button type="button" className={tugma} onClick={surish('mashinalar-s', 'park-s')}>{t('Mashina qo‘shish')}</button>}
      {h.keyingi === 'haydovchi' && <button type="button" className={tugma} onClick={surish('haydovchilar-s', 'park-s')}>{t('Haydovchi qo‘shish')}</button>}
      {h.keyingi === 'tayinla' && <button type="button" className={tugma} onClick={surish('reys-s')}>{t('{n} ta reysga haydovchi tayinlang', { n: h.tayinlanmagan })}</button>}
      {h.keyingi === 'buyurtma' && <button type="button" className={tugma} onClick={surish('lenta-s')}>{t('Ochiq buyurtmalarni ko‘rish')}</button>}
      {h.keyingi === 'kutish' && <Link className={tugma} to="?m=haydovchi">{t('Yuk qidirish')}</Link>}
      {reyslar.some((b) => b.holat === 'yetkazildi' || b.holat === 'yopildi') && <button type="button" className="dz-havola self-start" onClick={surish('haqim-s')}>{t('Menga kim qancha to‘laydi')}</button>}
      <p className="dz-izoh m-0">{t('Mashinaning band yoki ta’mirda ekani va to‘lov tushgani tizimda hali saqlanmaydi.')}</p>
    </section>
  );
}
