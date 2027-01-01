/**
 * zanjir.ts — subpudrat zanjiri (20270212011300, docs/SUBPUDRAT_ZANJIR.md): javob tekshiruvi va farq yorlig'i. PUL HISOBI YO'Q.
 * Hamma hisob (o'zimda, farq) serverda numeric bilan: bu yerda qayta hisoblanmaydi, faqat ko'rsatiladi.
 * Ko'rinish qoidasi serverda: har bog'in aktor tomon bo'lgan shartnoma (bir qadam yuqori / past), uchinchi tomon chiqmaydi.
 */
export type ZanjirBogin = {
  topshiriq_id: number; aloqa_id: number; daraja: number | null; men: 'beruvchi' | 'oluvchi';
  beruvchi_nom: string | null; oluvchi_nom: string | null;
  hajm: number; narx: number | null; qqs_foiz: number;
  qabul_hajm: number; kutilayotgan_hajm: number; qabul_akt_soni: number; qabul_summa_qqs_siz: number | null;
  narx_yopiq?: boolean;
};
export type ZanjirHisob = {
  berilgan: number | null; pastga: number; ozimda: number | null;
  yuqoriga_qabul: number | null; yuqoriga_manba: 'f2' | 'sub_akt';
  pastdan_qabul: number; pastda_kutilmoqda: number; farq: number | null;
  /** Ko'zgu obyektli bo'g'in: o'z faktim, yuqorida javob kutayotgan hajm, hali yuborilmagan bajarilgan hajm. NULL = noma'lum; eski server bermaydi. */
  oz_fakt?: number | null; yuqoriga_kutilmoqda?: number | null; yuborishga_tayyor?: number | null;
};
export type ZanjirTugun = {
  qator_id: number; obyekt_id: number; obyekt_nom: string | null; kod: string | null; nom: string | null; birlik: string | null;
  /** Faqat bosh pudratchida 0; pastdagilarda NULL: yuqorida nechta kompaniya borligi aytilmaydi. */
  men_daraja: number | null; ildiz: boolean; yuqori_yopiq: boolean; yuqori: ZanjirBogin | null; pastki: ZanjirBogin[]; hisob: ZanjirHisob;
  /** Kelishuv (ko'zgu obyekt) orqali bog'langan bo'g'in. */
  oyna?: boolean;
};
export type Zanjir = { aloqa_id: number; max_daraja: number; tugunlar: ZanjirTugun[] };

/** API chegarasi: kutilgan ro'yxatlar massiv bo'lmasa — oddiy xato (sahifa yiqilmaydi). `{ ok: true }` yolg'iz kelsa ham xato. */
export function zanjirTekshir(d: unknown): Zanjir {
  const x = d as Partial<Zanjir> | null;
  if (!x || typeof x !== 'object' || !Array.isArray(x.tugunlar)) throw new Error('Zanjir javobi noto‘g‘ri: tugunlar ro‘yxati yo‘q');
  for (const n of x.tugunlar) {
    if (!n || typeof n !== 'object' || !Array.isArray(n.pastki) || !n.hisob || typeof n.hisob !== 'object') {
      throw new Error('Zanjir javobi noto‘g‘ri: tugun shakli');
    }
  }
  return { aloqa_id: Number(x.aloqa_id), max_daraja: Number(x.max_daraja), tugunlar: x.tugunlar as ZanjirTugun[] };
}

export type FarqHolat = 'teng' | 'yuqori_kop' | 'past_kop' | 'nomalum';
/**
 * farq = yuqoriga qabul − pastdan qabul (server). >0: yuqoriga ko'proq o'tgan (o'z kuchingiz bilan yoki pastdan hali kelmagan);
 * <0: pastdan qabul qilingan, lekin yuqoriga hali topshirilmagan; NULL: noma'lum (yuqori yopiq yoki ma'lumot yo'q), 0 emas.
 */
export function farqHolati(farq: number | null | undefined): FarqHolat {
  if (farq == null || !Number.isFinite(Number(farq))) return 'nomalum';
  const f = Number(farq);
  return f === 0 ? 'teng' : f > 0 ? 'yuqori_kop' : 'past_kop';
}

/** Hajmni yaxlitlamasdan ko'rsatish (server qiymati; 6 xonagacha — kasrning dumi yashirilmaydi). NULL -> «—». */
export function hajmMatn(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 6 }).format(Number(v));
}
