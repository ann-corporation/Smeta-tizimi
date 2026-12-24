/** /yuk — haydovchi va yuk egasi uchun ochiq sahifa (kirmasdan ko'rinadi). Matn docs/HAYDOVCHI_YOLI.md va HaydovchiRoyxat shakliga mos:
 * narx, komissiya va hujjat tekshiruvi hali hal qilinmagan — va'da qilinmaydi. Amallar uchun hisob kerak: kirish sahifasiga yo'naltiriladi. */
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { t, useTil } from '../../i18n/til';
import { TilTanlagich } from '../../i18n/TilTanlagich';
import { UchQadam } from './UchQadam';
import { YolRasmi } from '../../umumiy/ui/Yuza';

export default function YukOchiq() {
  const { til } = useTil();
  const p = til === 'ru' ? '/ru' : '';
  const katta = 'dz-btn dz-btn--keng dz-btn--katta';
  const menyu = 'inline-flex min-h-[44px] items-center px-2 text-[14px] text-text no-underline';
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-md flex-wrap items-center gap-x-2 px-3 py-2">
        <a className={`${menyu} gap-1`} href={p || '/'}><ArrowLeft size={18} aria-hidden="true" />{t('Orqaga')}</a>
        <span className="text-[14px] font-bold tracking-widest">{t('QURAI')}</span>
        <span className="ml-auto"><TilTanlagich ixcham /></span>
        <nav className="flex w-full flex-wrap gap-x-2" aria-label={t('Menyu')}>
          <a className={menyu} href={p || '/'}>{t('Bosh sahifa')}</a>
          <a className={menyu} href={`${p}/ilova`}>{t('Ilova')}</a>
          <a className={menyu} href="/bozor">{t('Bozor')}</a>
          <Link className={menyu} to="/#kirish" state={{ qaytish: '/admin/haydovchi' }}>{t('Kirish')}</Link>
        </nav>
      </header>
      <main className="mx-auto flex max-w-md flex-col gap-5 p-5">
        <YolRasmi className="h-auto w-full text-accent" />
        <h1 className="dz-narx m-0 !text-[34px]">{t('Yuk tashish')}</h1>
        <p className="dz-matn text-text-dim">{t('Yukni xaritada belgilang — yaqin haydovchi qabul qiladi. Yoki mashinangiz bilan yuk toping.')}</p>
        <section className="dz-karta flex flex-col gap-4 !p-5" aria-labelledby="yuk-haydovchi">
          <h2 id="yuk-haydovchi" className="dz-sarlavha !text-[20px]">{t('Mashinangiz bormi? Yuk toping')}</h2>
          <UchQadam />
          <ol className="dz-matn m-0 flex list-decimal flex-col gap-2 pl-5">
            <li>{t('Hisob ochasiz, mashina turini va necha tonna ko‘tarishini tanlaysiz, davlat raqamini yozasiz.')}</li>
            <li>{t('Yuklar xaritada ko‘rinadi. Narxi qat’iy yukni bitta tugma bilan olasiz yoki o‘z narxingizni taklif qilasiz.')}</li>
            <li>{t('Reys qadamlarini belgilab borasiz va yetkazganingizni foto bilan tasdiqlaysiz.')}</li>
          </ol>
          <p className="dz-izoh">{t('Kompaniya ham, taklif kodi ham kerak emas.')}</p>
          <Link to="/" state={{ qaytish: '/admin/haydovchi', yangi: true }} className={`${katta} dz-btn--asosiy`}>{t('Haydovchi bo‘lish')}</Link>
        </section>
        <section className="dz-karta flex flex-col gap-3 !p-5" aria-labelledby="yuk-kerak">
          <h2 id="yuk-kerak" className="dz-sarlavha !text-[20px]">{t('Nima kerak')}</h2>
          <ul className="dz-matn m-0 flex list-disc flex-col gap-1 pl-5">
            <li>{t('Ism va telefon raqami')}</li>
            <li>{t('Mashina turi, yuk ko‘tarishi va davlat raqami')}</li>
            <li>{t('Telefon yoki kompyuter brauzeri')}</li>
          </ul>
          <p className="dz-izoh">{t('Pulni yuk egasidan olasiz: QURAI to‘lovni ushlamaydi.')}</p>
          <a className="dz-havola self-start" href={`${p}/ilova`}>{t('Android ilovasi va boshqa qurilmalar')}</a>
        </section>
        <section className="dz-karta flex flex-col gap-4 !p-5" aria-labelledby="yuk-ega">
          <h2 id="yuk-ega" className="dz-sarlavha !text-[20px]">{t('Yukingiz bormi? Mashina chaqiring')}</h2>
          <Link to="/" state={{ qaytish: '/admin/yuk-chaqirish', yangi: true }} className={katta}>{t('Yuk e‘lon qilish')}</Link>
        </section>
        <p className="dz-izoh">{t('Kirish yoki ro‘yxatdan o‘tish kerak. To‘lov platformada ushlanmaydi: narxni tomonlar kelishadi, to‘lov holati belgilanadi.')}</p>
      </main>
    </div>
  );
}
