/**
 * AosrTekshiruvPaneli — АОСР tekshiruv natijasi (lib/aosr-tekshiruv): akt formasida (hujjat chiqarishdan OLDIN) va reestr xulosasida.
 * Hech narsani bloklamaydi: faqat ro'yxat. Yetishmaydigan narsa nomi bilan aytiladi, o'ylab topilmaydi.
 */
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { t } from '../i18n/til';
import { topilmaXulosa, type ReestrKorsatkich, type Topilma, type TopilmaKod } from '../lib/aosr-tekshiruv';

export function topilmaMatni(x: Topilma): string {
  const q = { x: x.tafsilot ?? '', n: x.son ?? 0 };
  const m: Record<TopilmaKod, string> = {
    sana_yoq: t('Akt sanasi yo‘q'),
    sana_teskari: t('Sanalar tartibi noto‘g‘ri: boshlanish tugashdan yoki akt sanasidan keyin'),
    sana_kelajak: t('Sana kelajakda'),
    tugash_aktdan_keyin: t('Ish tugashi akt sanasidan keyin'),
    ish_boglanmagan: t('Akt hech qaysi smeta ishiga bog‘lanmagan'),
    ish_smetada_yoq: t('{n} ta bog‘langan ish joriy smetada yo‘q', q),
    ish_faktda_yoq: t('{n} ta bog‘langan ishda fakt yo‘q', q),
    komissiya_yoq: t('Komissiya yo‘q yoki F.I.Sh. yozilmagan'),
    imzochi_fio_yoq: t('F.I.Sh. yo‘q: {x}', q),
    imzochi_lavozim_yoq: t('Lavozim yo‘q: {x}', q),
    imzochi_davr_mos_emas: t('Akt sanasida bu rolda boshqa kishi imzolagan: {x}', q),
    material_yoq: t('Materiallar yozilmagan'),
    material_sertifikat_yoq: t('{n} ta materialda sertifikat/pasport havolasi yo‘q: {x}', q),
    protokol_yoq: t('Laboratoriya protokoli ulanmagan: {x}', q),
    pdf_yoq: t('PDF hali yo‘q'),
    generator_kalit_yoq: t('Generator kaliti yo‘q'),
    is_varaq_yoq: t('Ijro sxemasi (ИС) varag‘i bilan bog‘lanmagan'),
    matn_normativ: t('Matnda normativ iboralar: {x}', q),
    matn_zamon: t('Matn hozirgi zamonda — bajarilgan ish o‘tgan zamonda yoziladi'),
    matn_olcham_yoq: t('1-bandda aniq o‘lcham (hajm, o‘lchov birligi) yo‘q'),
    xona_mos_emas: t('Xona/o‘q/belgi mos emas: {x}', q),
    raqam_yoq: t('Raqam yo‘q'),
    raqam_uslub: t('Raqam uslubi boshqalardan farq qiladi'),
  };
  return m[x.kod];
}

export function AosrTekshiruvPaneli({ topilmalar }: { topilmalar: readonly Topilma[] }) {
  if (!Array.isArray(topilmalar)) return null;
  const x = topilmaXulosa(topilmalar);
  if (!topilmalar.length) {
    return <div className="fz-note fz-note--ok" role="status" data-testid="aosr-tekshiruv-toza"><CheckCircle2 /><span>{t('Tekshiruv: muammo topilmadi')}</span></div>;
  }
  return (
    <div className={`fz-note ${x.xato ? 'fz-note--warn' : 'fz-note--info'} flex-col items-stretch gap-1`} role="status" data-testid="aosr-tekshiruv">
      <span className="font-medium">{t('Tekshiruv: {a} ta muammo, {b} ta ogohlantirish, {c} ta ma‘lumot. Hujjat baribir chiqadi.', { a: x.xato, b: x.ogoh, c: x.malumot })}</span>
      <ul className="m-0 list-none space-y-0.5 p-0 text-[12px]">
        {topilmalar.map((p, i) => (
          <li key={`${p.kod}-${i}`} className="flex items-start gap-1.5" data-daraja={p.daraja}>
            {p.daraja === 'malumot' ? <Info size={12} className="mt-0.5 shrink-0" /> : <AlertTriangle size={12} className="mt-0.5 shrink-0" />}
            <span><span className="text-text-mute">{p.band}</span> · {topilmaMatni(p)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Reestr xulosasi: qabul ko'rsatkichlari (bog'lanmagan %, sanasiz, komissiyasiz, kalitli, PDF). */
export function AosrReestrXulosa({ k }: { k: ReestrKorsatkich }) {
  if (!k || !k.jami) return null;
  const foiz = k.boglanmaganUlush == null ? '—' : `${Math.round(k.boglanmaganUlush * 100)}%`;
  return (
    <div className="fz-note fz-note--info mx-3 mt-3 flex-col items-stretch gap-0.5" role="status" data-testid="aosr-reestr-xulosa">
      <span className="font-medium">{t('Tekshiruv xulosasi: {n} ta aktdan {x} tasida muammo bor', { n: k.jami, x: k.xatoli })}</span>
      <span className="text-[12px]">{t('Ishga bog‘lanmagan: {a} ({f}) · sanasiz: {b} · teskari sana: {c} · komissiyasiz: {d} · kalitli: {e} · PDF: {p}', { a: k.boglanmagan, f: foiz, b: k.sanasiz, c: k.teskariSana, d: k.komissiyasiz, e: k.kalitli, p: k.pdfli })}</span>
    </div>
  );
}
