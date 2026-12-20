/**
 * /ijro va /imzo — ochiq sotuv sahifalari (KIRMASDAN, statik; ADR MAHSULOT_TUZILMASI §7 M3).
 * Tuzilma: bitta asosiy jumla, 3 skrinshot joyi, narx kartasi (bepul boshlash + ixtiyoriy reja + qo'shimcha token, QQS bilan), «Boshlash», pastda Smeta'ga havola.
 * «Boshlash» yangi yo'l ochmaydi: mavjud kirish/ro'yxatdan o'tish sahifasiga (`/`: Telegram, Google, email) o'tadi;
 * kirgach foydalanuvchi mahsulotning ish sahifasiga qaytariladi (state.qaytish — lib/nav/qaytish).
 * Skrinshot rasmi hozircha yo'q: joy egallovchi ramka (yangi binar fayl qo'shilmaydi). Narx summasi uydirilmaydi.
 */
import { Link } from 'react-router-dom';
import { t } from '../i18n/til';

export type SotuvMahsulot = 'ijro' | 'imzo';

type Skrinshot = { kalit: string; sarlavha: string; izoh: string };
type Sozlama = {
  nom: string;
  jumla: string;
  /** Kirgach boradigan ichki sahifa. */
  qaytish: string;
  skrinshotlar: readonly Skrinshot[];
  narxQator: string;
};

export const SOTUV_SOZLAMA: Record<SotuvMahsulot, Sozlama> = {
  ijro: {
    nom: 'QURAI Ijro',
    jumla: 'F-2 va АОСР ni qo‘lda yig‘masdan tayyorlang: fakt hajmidan hujjatgacha bitta joyda.',
    qaytish: '/admin/f2-tayyorlash',
    skrinshotlar: [
      { kalit: 'ijro-1', sarlavha: 'Fakt hajmi', izoh: 'Bajarilgan ishlar smeta qatori bilan bog‘lanadi' },
      { kalit: 'ijro-2', sarlavha: 'F-2 qoralamasi', izoh: 'Akt jami tiyinigacha hisoblanadi' },
      { kalit: 'ijro-3', sarlavha: 'АОСР va ijro hujjatlari', izoh: 'Hujjat tayyor bo‘lgach texnadzorga yuboriladi' },
    ],
    narxQator: 'Narx: token bo‘yicha. Har amal (masalan, F-2 yoki hujjat tayyorlash) o‘z token narxiga ega; ishga tushirishdan oldin ko‘rsatiladi.',
  },
  imzo: {
    nom: 'QURAI Imzo',
    jumla: 'Havolani oching, hujjatni ko‘ring va imzolang yoki rad eting: hisobsiz, bitta ekranda.',
    qaytish: '/admin/imzo',
    skrinshotlar: [
      { kalit: 'imzo-1', sarlavha: 'Havola orqali kirish', izoh: 'Telegram yoki xabardagi havola, parolsiz' },
      { kalit: 'imzo-2', sarlavha: 'Hujjat kartasi', izoh: 'Hujjat va [Imzolash] [Rad] tugmalari bitta ekranda' },
      { kalit: 'imzo-3', sarlavha: 'Imzolanganlar reestri', izoh: 'Qachon va kim imzolagani saqlanadi' },
    ],
    narxQator: 'Texnadzor va buyurtmachi uchun havola orqali imzolash bepul. Hujjatni tayyorlovchi tomon uchun narx: token bo‘yicha.',
  },
};

/** Skrinshot joyi: rasm yo'q bo'lsa ramka va izoh (rasm qo'shilganda shu yerda <img> ga almashtiriladi). */
function SkrinshotJoyi({ s, n }: { s: Skrinshot; n: number }) {
  return (
    <figure data-testid="skrinshot-joyi" className="m-0">
      <div role="img" aria-label={t(s.sarlavha)} className="flex aspect-[9/16] max-h-[360px] w-full items-center justify-center rounded-xl border-2 border-dashed border-border text-[14px] opacity-70">
        {t('Skrinshot')} {n}
      </div>
      <figcaption className="mt-2 text-[14px]"><b>{t(s.sarlavha)}</b><br />{t(s.izoh)}</figcaption>
    </figure>
  );
}

export function MahsulotSotuv({ mahsulot }: { mahsulot: SotuvMahsulot }) {
  const z = SOTUV_SOZLAMA[mahsulot];
  const katta = 'flex min-h-[48px] items-center justify-center rounded-xl px-4 text-[16px] font-semibold';
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6" data-testid={`sotuv-${mahsulot}`}>
      <header>
        <p className="text-[14px] font-semibold opacity-70">{z.nom}</p>
        <h1 className="text-[26px] font-bold leading-tight">{t(z.jumla)}</h1>
      </header>

      <section aria-label={t('Skrinshotlar')} className="grid gap-4 sm:grid-cols-3">
        {z.skrinshotlar.map((s, i) => <SkrinshotJoyi key={s.kalit} s={s} n={i + 1} />)}
      </section>

      <section aria-label={t('Narx')} data-testid="narx-karta" className="rounded-xl border border-border p-4">
        <h2 className="text-[18px] font-bold">{t('Narx')}</h2>
        <p className="mt-1 text-[16px]">{t(z.narxQator)}</p>
        <p className="mt-2 text-[14px] opacity-80">{t('Bepul boshlaysiz. Xohlasangiz oylik yoki yillik reja olasiz, qo‘shimcha tokenlar alohida. Narx QQS bilan ko‘rsatiladi.')}</p>
      </section>

      <Link to="/" state={{ qaytish: z.qaytish }} data-testid="boshlash" className={`${katta} bg-blue-600 text-white`}>{t('Boshlash')}</Link>
      <p className="-mt-4 text-center text-[13px] opacity-70">{t('Telegram yoki Google orqali kirasiz')}</p>

      <footer className="border-t border-border pt-4 text-[14px]">
        <Link to="/" state={{ qaytish: '/admin/smeta-studio' }} data-testid="smeta-havola" className="underline">{t('QURAI Smeta: smeta va narxlash')}</Link>
      </footer>
    </main>
  );
}

export const IjroSotuv = () => <MahsulotSotuv mahsulot="ijro" />;
export const ImzoSotuv = () => <MahsulotSotuv mahsulot="imzo" />;
