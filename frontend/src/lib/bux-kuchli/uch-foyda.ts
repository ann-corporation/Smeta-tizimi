/**
 * «Uch foyda: nega farq qiladi» (docs/BUX_1C_DAN_KUCHLI.md). Uch raqam va ularning qismlari serverdan keladi (mavjud funksiyalar);
 * bu yerda faqat ko'prik: rahbar paneli -> «Foyda / zarar» -> buxgalteriya daftari, har farq bitta qatorda, tiyinigacha yopiladi.
 * Yangi foyda formulasi YO'Q: qaysi biri asosiy ekani — egasi qarori. null = noma'lum (0 emas).
 */
import { t } from '../../i18n/til';
import { pulMatni } from '../format-yagona';
import { ayirma2, yigindi2, yigindi2Qatiy } from '../hisob-yadro';
import type { PulMatn } from '../pul-va-zarar/qotgan';

export type Son = number | null;
type Kesim = Record<string, Son>;
export type OmborXom = {
  summa: number; soni: number; narxsiz_soni: number; dan: string | null; kochgan_summa: number; kochgan_narxsiz: number; kelgan_soni: number; manfiy_soni: number;
  top: { nomi: string; birligi: string | null; qoldiq: number; summa: Son; dan: string | null; narxsiz: boolean }[];
};
export type UchObyektXom = {
  obyekt_id: number; nom: string;
  rahbar: { f2: Son; xarajat: Son; kesim: Kesim; mat_manba: 'prixod' | 'bux' | null; yetishmaydi: string[] | null; narxsiz_soni: Son; foyda: Son; sabab: string | null };
  jurnal: { daromad: Son; xarajat: Son; kesim: Kesim };
  jadval_xarajat: Kesim;
  kutilmoqda: { daromad: number; soni: number; xarajat: Kesim } | null;
  daftar: { mat_a: Son; mat_b: Son; ustama: Son; foyda_a: Son; foyda_b: Son; sabab_a: string | null; sabab_b: string | null };
  ombor: OmborXom;
};
export type UchFoydaXom = {
  ok: true; generated_at?: string; jurnal_bor: boolean; boshlanmagan_soni?: number; obyektlar: UchObyektXom[];
  ombor: { jami: number; kochgan: number; narxsiz_soni: number; manfiy_soni: number; markaziy: OmborXom | null; kompaniya_summa: Son };
};

export type QatorId = 'hujjat' | 'daromad_yoq' | 'ombor' | 'kochgan' | 'm29_yoq' | 'xarajat_yoq' | 'material' | 'boshqa' | 'ustama' | 'daftar_ustama' | 'daftar_material';
export type FarqQator = { id: QatorId; nom: string; izoh: string; summa: number; yol: string | null };
export type Raqam = { nom: string; izoh: string; foyda: Son; sabab: string | null };
export type UchObyekt = {
  id: number; nom: string; rahbar: Raqam; sahifa: Raqam; daftar: Raqam;
  /** 1 -> 2 va 2 -> 3 orasidagi farqlar; null — biri noma'lum, solishtirib bo'lmaydi. */
  farq12: Son; qatorlar12: FarqQator[] | null; farq23: Son; qatorlar23: FarqQator[] | null;
  xulosa: string; ombor: OmborXom; engKatta: FarqQator | null; birxil: boolean;
};
export type UchFoydaNatija = { bosh: string; ikkinchi: string | null; omborMatni: string | null; obyektlar: UchObyekt[]; farqliSoni: number; solishtirilmaganSoni: number };

const somToliq: PulMatn = (x) => `${pulMatni(Math.abs(x), 0)} ${t('so‘m')}`;
const manfiy = (x: number) => ayirma2(0, x) as number;
const tashqari = (k: Kesim, chiqar: string[]) => yigindi2(Object.entries(k).filter(([n]) => !chiqar.includes(n)).map(([, v]) => v));
const jami = (k: Kesim): Son => { const v = Object.values(k).filter((x): x is number => x != null); return v.length ? yigindi2(v) : null; };
const BUX = '/admin/buxgalteriya', OMBOR = '/admin/logistika', XARAJAT = '/admin/moliya?tab=foyda', F3 = '/admin/moliya?tab=qotgan';

const RAHBAR_SABAB: Record<string, () => string> = {
  f2_yoq: () => t('tasdiqlangan F-2 yo‘q'), smeta_yoq: () => t('faol smeta yo‘q'), xarajat_toliq_emas: () => t('kirim narxi yoki xarajat to‘liq kiritilmagan'),
};

/** Xulosada birinchi ko'prik (aniq sabablar) aytiladi; ikkinchisi faqat birinchisi bo'sh bo'lsa: u o'sha materialni bitta umumiy qatorda takrorlaydi. */
const asosiyQatorlar = (o: Pick<UchObyekt, 'qatorlar12' | 'qatorlar23'>): FarqQator[] => (o.qatorlar12?.length ? o.qatorlar12 : o.qatorlar23 ?? []);

function obyektHisobla(o: UchObyektXom, jurnalBor: boolean, som: PulMatn): UchObyekt {
  const r = o.rahbar, kutilmoqda = o.kutilmoqda?.xarajat ?? {};
  // «Foyda / zarar» sahifasi: jurnal bor — daromad va 2010; jurnal bo'sh — F-2 va xarajatlar jadvali (o'sha sahifadagi qoida).
  const kesim2 = jurnalBor ? o.jurnal.kesim : o.jadval_xarajat;
  const daromad2 = jurnalBor ? o.jurnal.daromad : r.f2, xarajat2 = jurnalBor ? o.jurnal.xarajat : jami(kesim2);
  const foyda2 = ayirma2(daromad2, xarajat2);
  const aBor = o.daftar.foyda_a != null, foyda3 = aBor ? o.daftar.foyda_a : o.daftar.foyda_b, mat3 = aBor ? o.daftar.mat_a : o.daftar.mat_b;

  const rahbar: Raqam = { nom: t('Rahbar paneli'), izoh: t('Tasdiqlangan F-2 minus hamma xarajat. Olingan materialning hammasi xarajat, omborda tursa ham.'), foyda: r.foyda,
    sabab: r.foyda == null ? (RAHBAR_SABAB[r.sabab ?? '']?.() ?? t('ma’lumot to‘liq emas')) : null };
  const sahifa: Raqam = { nom: t('«Foyda / zarar» sahifasi'), izoh: jurnalBor
    ? t('F-3 bilan tan olingan daromad minus jurnalga yozilgan xarajat. Material faqat M-29 bilan ishlatilganda xarajat.')
    : t('Tasdiqlangan F-2 minus xarajatlar jadvali. Ombordan ishlatilgan material bu jadvalga o‘zi tushmaydi.'), foyda: foyda2,
    sabab: foyda2 != null ? null : daromad2 == null ? (jurnalBor ? t('jurnalda F-3 daromadi yo‘q') : t('tasdiqlangan F-2 yo‘q')) : t('xarajat yozilmagan') };
  const daftar: Raqam = { nom: t('Buxgalteriya: obyekt foydasi'), izoh: aBor
    ? t('F-3 daromadi minus daftardagi xarajat, materiali buxgalteriya yozuvidan. Ustama xarajati alohida turadi.')
    : t('F-3 daromadi minus daftardagi xarajat, materiali ombor kirimidan. Ustama xarajati alohida turadi.'), foyda: foyda3,
    sabab: foyda3 != null ? null : !jurnalBor ? t('buxgalteriya jurnali hali yuritilmaydi') : o.jurnal.daromad == null ? t('jurnalda F-3 daromadi yo‘q') : t('material summasi yo‘q') };

  let qatorlar12: FarqQator[] | null = null;
  if (r.foyda != null && r.f2 != null && foyda2 != null && daromad2 != null) {
    const q: FarqQator[] = [];
    const qosh = (id: QatorId, summa: Son, nom: string, izoh: string, yol: string | null) => { if (summa != null && summa !== 0) q.push({ id, summa, nom, izoh, yol }); };
    const du = o.kutilmoqda?.daromad ?? 0;
    qosh('hujjat', ayirma2(yigindi2([daromad2, du]), r.f2), t('F-2 va F-3 orasidagi vaqt'), t('F-2 tasdiqlangan, F-3 hali yozilmagan (yoki aksincha). Birinchi raqam F-2 ga, ikkinchisi F-3 ga qaraydi.'), F3);
    qosh('daromad_yoq', manfiy(du), t('F-3 bor, provodkasi yo‘q'), t('Hujjat kiritilgan, jurnalga hali yozilmagan.'), BUX);
    const x1 = r.kesim['МАТ'] ?? 0, j1 = kesim2['МАТ'] ?? 0, u1 = kutilmoqda['МАТ'] ?? 0;
    const ombor = r.mat_manba === 'prixod' ? o.ombor.summa : 0, kochgan = r.mat_manba === 'prixod' ? o.ombor.kochgan_summa : 0;
    qosh('ombor', ombor, t('Omborda turgan material'), t('Olingan, lekin hali ishlatilmagan. Birinchi raqam uni xarajat deb oladi, ikkinchisi olmaydi.'), OMBOR);
    qosh('kochgan', kochgan, t('Boshqa obyektga ko‘chirilgan material'), t('Material ketgan, xarajati hali shu obyektda. Xarajat ham ko‘chishi kerakmi — rahbar qarorini kutmoqda.'), OMBOR);
    qosh('m29_yoq', u1, t('M-29 bor, provodkasi yo‘q'), t('Ishlatilgan material jurnalga hali yozilmagan.'), BUX);
    qosh('material', ayirma2(ayirma2(x1, j1), yigindi2([ombor, kochgan, u1])), t('Material: qolgan farq'), !jurnalBor
      ? t('Ishlatilgan material xarajatlar jadvaliga yozilmagan.')
      : r.mat_manba === 'bux' ? t('Birinchi raqam materialni xarajatlar jadvalidan oladi, ikkinchisi jurnaldan.')
        : t('Ombordan chiqqan, lekin M-29 bo‘lmagan material va narx usulidagi farq: jurnal o‘rtacha kirim narxida, ombor oxirgi kirim narxida.'), OMBOR);
    const uB = tashqari(kutilmoqda, ['МАТ', 'NAK']);
    qosh('xarajat_yoq', uB, t('Xarajat bor, provodkasi yo‘q'), t('Ishchi, mashina, subpudrat yoki boshqa xarajat jurnalga hali yozilmagan.'), BUX);
    qosh('boshqa', ayirma2(ayirma2(tashqari(r.kesim, ['МАТ']), tashqari(kesim2, ['МАТ', 'NAK'])), uB), t('Boshqa xarajatlar: qolgan farq'), t('Faqat bitta joyda bor yozuv: qo‘lda kiritilgan provodka, amortizatsiya yoki toifasiz xarajat.'), XARAJAT);
    qosh('ustama', manfiy(kesim2['NAK'] ?? 0), t('Ustama (umumiy) xarajat'), t('Birinchi raqam ustama xarajatini hisobga olmaydi, ikkinchisi oladi.'), BUX);
    qatorlar12 = q;
  }
  let qatorlar23: FarqQator[] | null = null;
  if (foyda2 != null && foyda3 != null) {
    const q: FarqQator[] = [];
    const nak = kesim2['NAK'] ?? 0, matFarq = ayirma2(kesim2['МАТ'] ?? 0, mat3 ?? 0) as number;
    if (nak !== 0) q.push({ id: 'daftar_ustama', summa: nak, nom: t('Ustama (umumiy) xarajat'), izoh: t('Daftar foydasida ustama xarajati ayrilmaydi, alohida ko‘rsatiladi.'), yol: BUX });
    if (matFarq !== 0) q.push({ id: 'daftar_material', summa: matFarq, nom: t('Material qaysi yozuvdan olingani'), izoh: aBor
      ? t('Daftar foydasi materialni buxgalteriya xarajatidan oladi, «Foyda / zarar» esa M-29 dan.')
      : t('Daftar foydasi olingan materialning hammasini xarajat deydi, omborda turganini ham.'), yol: BUX });
    qatorlar23 = q;
  }

  const farq12 = ayirma2(foyda2, r.foyda), farq23 = ayirma2(foyda3, foyda2);
  const eng = [...asosiyQatorlar({ qatorlar12, qatorlar23 })].sort((a, b) => Math.abs(b.summa) - Math.abs(a.summa))[0] ?? null;
  const bor = [r.foyda, foyda2, foyda3].filter((x): x is number => x != null);
  const birxil = bor.length > 1 && bor.every((x) => x === bor[0]) && !eng;
  const xulosa = bor.length < 2 ? t('Solishtirib bo‘lmaydi: {sabab}.', { sabab: [rahbar, sahifa, daftar].find((x) => x.sabab)?.sabab ?? t('ma’lumot to‘liq emas') })
    : birxil ? t('Raqamlar bir xil.')
      : eng ? t('Eng katta farq: {nima}, {pul}.', { nima: eng.nom.charAt(0).toLocaleLowerCase('uz') + eng.nom.slice(1), pul: som(eng.summa) }) : t('Raqamlar bir xil emas.');
  return { id: o.obyekt_id, nom: o.nom, rahbar, sahifa, daftar, farq12, qatorlar12, farq23, qatorlar23, xulosa, ombor: o.ombor, engKatta: eng, birxil };
}

/** Ko'prik yopilganini tekshirish: qatorlar yig'indisi = farq (testda va ekranda; mos kelmasa ekran buni ochiq aytadi). */
export const kopriqYopildi = (farq: Son, q: FarqQator[] | null): boolean => q == null || farq == null || ayirma2(farq, yigindi2Qatiy(q.map((x) => x.summa))) === 0;

export function uchFoydaHisobla(x: UchFoydaXom, som: PulMatn = somToliq): UchFoydaNatija {
  const hammasi = x.obyektlar.map((o) => obyektHisobla(o, x.jurnal_bor, som));
  const kattalik = (o: UchObyekt) => (o.engKatta ? Math.abs(o.engKatta.summa) : -1);
  const obyektlar = [...hammasi].sort((a, b) => kattalik(b) - kattalik(a) || a.nom.localeCompare(b.nom, 'uz'));
  const solishtirilmaganSoni = obyektlar.filter((o) => !o.birxil && !o.engKatta).length, farqliSoni = obyektlar.filter((o) => o.engKatta).length;
  const guruh = new Map<string, number>();
  for (const o of obyektlar) for (const q of asosiyQatorlar(o)) guruh.set(q.nom, yigindi2([guruh.get(q.nom), Math.abs(q.summa)]));
  const top = [...guruh].sort((a, b) => b[1] - a[1])[0];
  const m = x.ombor;
  return {
    obyektlar, farqliSoni, solishtirilmaganSoni,
    bosh: !obyektlar.length ? t('Solishtiradigan obyekt hali yo‘q.') : farqliSoni ? t('{n} ta obyektda foyda raqamlari har xil chiqyapti.', { n: farqliSoni }) : solishtirilmaganSoni === obyektlar.length ? t('Hali solishtirib bo‘lmaydi: raqamlar to‘liq emas.') : t('Solishtirilgan obyektlarda foyda raqamlari bir xil.'),
    ikkinchi: top ? t('Eng katta sabab: {nima}.', { nima: top[0].charAt(0).toLocaleLowerCase('uz') + top[0].slice(1) }) : null,
    omborMatni: m.jami > 0 || m.narxsiz_soni > 0 ? t('Omborda turgan material: {pul}.', { pul: som(m.jami) }) : null,
  };
}
