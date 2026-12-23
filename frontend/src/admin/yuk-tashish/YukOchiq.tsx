/** /yuk — ochiq kirish sahifasi (kirmasdan ko'rinadi): yuk e'lon qilish yoki haydovchi bo'lish. Amallar uchun hisob kerak: kirish sahifasiga yo'naltiriladi. */
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { UchQadam } from './UchQadam';

export default function YukOchiq() {
  const katta = 'flex min-h-[56px] items-center justify-center rounded-xl px-4 text-[17px] font-semibold';
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-4">
      <h1 className="text-[24px] font-bold">{t('Yuk tashish')}</h1>
      <p className="text-[15px] text-text-mute">{t('Yukni xaritada belgilang — yaqin haydovchi qabul qiladi. Yoki mashinangiz bilan yuk toping.')}</p>
      <section className="flex flex-col gap-3 rounded-2xl border border-border p-4" aria-labelledby="yuk-haydovchi">
        <h2 id="yuk-haydovchi" className="m-0 text-[18px] font-semibold">{t('Mashinangiz bormi? Yuk toping')}</h2>
        <UchQadam />
        <p className="m-0 text-[14px] text-text-mute">{t('Kompaniya ham, taklif kodi ham kerak emas.')}</p>
        <Link to="/" state={{ qaytish: '/admin/haydovchi', yangi: true }} className={`${katta} bg-accent text-white`}>{t('Haydovchi bo‘lish')}</Link>
      </section>
      <section className="flex flex-col gap-3 rounded-2xl border border-border p-4" aria-labelledby="yuk-ega">
        <h2 id="yuk-ega" className="m-0 text-[18px] font-semibold">{t('Yukingiz bormi? Mashina chaqiring')}</h2>
        <Link to="/" state={{ qaytish: '/admin/yuk-chaqirish', yangi: true }} className={`${katta} border border-border`}>{t('Yuk e‘lon qilish')}</Link>
      </section>
      <p className="text-[12px] text-text-mute">{t('Kirish yoki ro‘yxatdan o‘tish kerak. To‘lov platformada ushlanmaydi: narxni tomonlar kelishadi, to‘lov holati belgilanadi.')}</p>
    </main>
  );
}
