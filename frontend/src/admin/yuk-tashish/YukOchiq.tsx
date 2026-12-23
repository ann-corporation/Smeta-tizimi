/** /yuk — ochiq kirish sahifasi (kirmasdan ko'rinadi): yuk e'lon qilish yoki haydovchi bo'lish. Amallar uchun hisob kerak: kirish sahifasiga yo'naltiriladi. */
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { UchQadam } from './UchQadam';
import { YolRasmi } from '../../umumiy/ui/Yuza';

export default function YukOchiq() {
  const katta = 'dz-btn dz-btn--keng dz-btn--katta';
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-5 p-5">
      <YolRasmi className="h-auto w-full text-accent" />
      <h1 className="dz-narx m-0 !text-[34px]">{t('Yuk tashish')}</h1>
      <p className="dz-matn text-text-dim">{t('Yukni xaritada belgilang — yaqin haydovchi qabul qiladi. Yoki mashinangiz bilan yuk toping.')}</p>
      <section className="dz-karta flex flex-col gap-4 !p-5" aria-labelledby="yuk-haydovchi">
        <h2 id="yuk-haydovchi" className="dz-sarlavha !text-[20px]">{t('Mashinangiz bormi? Yuk toping')}</h2>
        <UchQadam />
        <p className="dz-izoh">{t('Kompaniya ham, taklif kodi ham kerak emas.')}</p>
        <Link to="/" state={{ qaytish: '/admin/haydovchi', yangi: true }} className={`${katta} dz-btn--asosiy`}>{t('Haydovchi bo‘lish')}</Link>
      </section>
      <section className="dz-karta flex flex-col gap-4 !p-5" aria-labelledby="yuk-ega">
        <h2 id="yuk-ega" className="dz-sarlavha !text-[20px]">{t('Yukingiz bormi? Mashina chaqiring')}</h2>
        <Link to="/" state={{ qaytish: '/admin/yuk-chaqirish', yangi: true }} className={katta}>{t('Yuk e‘lon qilish')}</Link>
      </section>
      <p className="dz-izoh">{t('Kirish yoki ro‘yxatdan o‘tish kerak. To‘lov platformada ushlanmaydi: narxni tomonlar kelishadi, to‘lov holati belgilanadi.')}</p>
    </main>
  );
}
