/**
 * Mexanik «Bugun»: qaysi mashina to'xtab turibdi va nega. Sof mantiq, tarmoq yo'q, pul yo'q.
 * Sabab faqat saqlangan yozuvdan: ta'mir jurnali, hujjat muddati, biriktirilgan haydovchi, bugungi yo'l varag'i va ijara buyurtmasi.
 * Yozuv aytmasa — «sababi yozilmagan»; ishlagani noma'lum mashina «to'xtagan» deb sanalmaydi, alohida guruhda turadi.
 */
export type TamirSababi = 'buzildi' | 'ehtiyot_qism' | 'texnik_xizmat' | 'avariya' | 'boshqa';
export const TAMIR_SABABLARI: ReadonlyArray<{ kod: TamirSababi; nom: string }> = [
  { kod: 'buzildi', nom: 'Buzildi' }, { kod: 'ehtiyot_qism', nom: 'Ehtiyot qism kutilmoqda' }, { kod: 'texnik_xizmat', nom: 'Texnik xizmatda (TO)' }, { kod: 'avariya', nom: 'Avariya' }, { kod: 'boshqa', nom: 'Boshqa sabab' },
];
export const tamirNomi = (k: string | null | undefined): string | null => TAMIR_SABABLARI.find((x) => x.kod === k)?.nom ?? null;
export const MUDDAT_NOMI: Readonly<Record<string, string>> = { sugurta: 'Sug‘urta', texkoruv: 'Texnik ko‘rik', guvohnoma: 'Haydovchi guvohnomasi', ruxsatnoma: 'Ruxsatnoma', boshqa: 'Boshqa hujjat' };

export type MxMashina = {
  id: number; nomi: string; raqam: string | null; turi: string | null; holat: 'faol' | 'remontda'; versiya: number; motosoat: number | null; odometr: number | null;
  haydovchiId: number | null; haydovchi: string | null;
  tamir: { sabab: string | null; izoh: string | null; sana: string | null } | null;
  varaq: { id: number; versiya: number; raqam: string | null; sana: string; obyekt: string | null; motoBoshi: number | null; kmBoshi: number | null; /** Dispetcher ochgan reys: mexanik yopmaydi. */ dispetcher: boolean } | null;
  bugun: { yozuv: number; soat: number | null }; oxirgi: { sana: string; obyektId: number | null; obyekt: string | null } | null;
  ijara: { id: number; obyekt: string | null; bugunSoat: number | null; oxirgiSana: string | null } | null;
};
export type MxIjara = { id: number; nomi: string; raqam: string | null; obyekt: string | null; bugunSoat: number | null; oxirgiSana: string | null };
export type MxMuddat = { egasiTuri: 'mashina' | 'haydovchi'; egasiId: number; nom: string; turi: string; muddat: string; qolganKun: number };
export type MexanikKun = {
  bugun: string; mashinalar: MxMashina[]; mashinaSoni: number; ijaralar: MxIjara[]; muddatlar: MxMuddat[]; haydovchilar: Array<{ id: number; ism: string }>; muddatYozilgan: number[];
};

export type Holat = 'toxtagan' | 'noma_lum' | 'ishda';
export type SababKod = 'tamir' | 'hujjat' | 'haydovchi' | 'ish_yoq' | 'soat_yoq' | 'varaq_yopilmagan';
export type HolatXulosa = {
  holat: Holat; sabab: SababKod | null;
  /** Ta'mir sababi yoki izohi; null — yozilmagan (taxmin qilinmaydi). */
  tamir: string | null; izoh: string | null;
  /** Muddati o'tgan hujjatlar (mashina va uning haydovchisi). */
  otgan: MxMuddat[];
  /** Qachondan / oxirgi ish sanasi. `aniq` — to'xtagan kun yozilgan; aks holda faqat oxirgi ish kuni ma'lum. */
  sana: string | null; aniq: boolean; obyekt: string | null;
};

const kattasi = (a: string | null, b: string | null) => (a == null ? b : b == null ? a : a > b ? a : b);

export function mashinaXulosasi(m: MxMashina, d: Pick<MexanikKun, 'bugun' | 'muddatlar'>): HolatXulosa {
  const otgan = d.muddatlar.filter((x) => x.qolganKun < 0 && ((x.egasiTuri === 'mashina' && x.egasiId === m.id) || (x.egasiTuri === 'haydovchi' && x.egasiId === m.haydovchiId)));
  const obyekt = m.varaq?.obyekt ?? m.ijara?.obyekt ?? m.oxirgi?.obyekt ?? null;
  const oxirgi = kattasi(m.oxirgi?.sana ?? null, m.ijara?.oxirgiSana ?? null);
  const x = (holat: Holat, sabab: SababKod | null, sana: string | null, aniq: boolean): HolatXulosa =>
    ({ holat, sabab, tamir: m.holat === 'remontda' ? tamirNomi(m.tamir?.sabab) : null, izoh: m.holat === 'remontda' ? m.tamir?.izoh ?? null : null, otgan, sana, aniq, obyekt });
  if (m.holat === 'remontda') return x('toxtagan', 'tamir', m.tamir?.sana ?? null, true);
  if (m.varaq && m.varaq.sana < d.bugun) return x('noma_lum', 'varaq_yopilmagan', m.varaq.sana, false);
  if (m.varaq || m.bugun.yozuv > 0 || m.ijara?.bugunSoat != null) return x('ishda', null, null, true);
  if (m.ijara) return x('noma_lum', 'soat_yoq', oxirgi, false);
  if (otgan.length) return x('toxtagan', 'hujjat', otgan.reduce((a, y) => (y.muddat < a ? y.muddat : a), otgan[0].muddat), true);
  if (m.haydovchiId == null) return x('toxtagan', 'haydovchi', oxirgi, false);
  return x('toxtagan', 'ish_yoq', oxirgi, false);
}

export type KunXulosa = {
  toxtagan: Array<{ m: MxMashina; x: HolatXulosa }>; nomalum: Array<{ m: MxMashina; x: HolatXulosa }>; ishda: Array<{ m: MxMashina; x: HolatXulosa }>;
  soatsizIjara: MxIjara[]; ishdaIjara: MxIjara[]; otgan: MxMuddat[]; yaqin: MxMuddat[]; muddatsiz: number;
};
const TARTIB: Readonly<Record<SababKod, number>> = { tamir: 0, hujjat: 1, haydovchi: 2, ish_yoq: 3, varaq_yopilmagan: 4, soat_yoq: 5 };
export function kunXulosasi(d: MexanikKun): KunXulosa {
  const h = d.mashinalar.map((m) => ({ m, x: mashinaXulosasi(m, d) }));
  const tur = (k: Holat) => h.filter((y) => y.x.holat === k).sort((a, b) => (a.x.sabab ? TARTIB[a.x.sabab] : 9) - (b.x.sabab ? TARTIB[b.x.sabab] : 9) || a.m.nomi.localeCompare(b.m.nomi));
  return {
    toxtagan: tur('toxtagan'), nomalum: tur('noma_lum'), ishda: tur('ishda'),
    soatsizIjara: d.ijaralar.filter((i) => i.bugunSoat == null), ishdaIjara: d.ijaralar.filter((i) => i.bugunSoat != null),
    otgan: d.muddatlar.filter((x) => x.qolganKun < 0), yaqin: d.muddatlar.filter((x) => x.qolganKun >= 0),
    muddatsiz: d.mashinalar.filter((m) => !d.muddatYozilgan.includes(m.id)).length,
  };
}

/** Kiritilgan son: «7,5» ham bo'ladi; bo'sh — null; tushunarsiz — NaN (chaqiruvchi xato ko'rsatadi). */
export function sonKirit(s: string): number | null {
  const x = s.trim().replace(/\s/g, '').replace(',', '.');
  if (!x) return null;
  return /^\d+(\.\d+)?$/.test(x) ? Number(x) : NaN;
}

/** Server kodi → odamga tushunarli gap. */
export const MEXANIK_XATO: Readonly<Record<string, string>> = {
  SABAB_KERAK: 'Sababini tanlang yoki yozing.', IZOH_KERAK: 'Nima bo‘lganini qisqa yozing.', SANA_NOTOGRI: 'Sana noto‘g‘ri: kelajak yoki juda eski kun.',
  HOLAT_OZGARMADI: 'Bu holat allaqachon yozilgan. Ro‘yxat yangilandi.', VERSION_CONFLICT: 'Boshqa odam hozirgina o‘zgartirgan. Ro‘yxat yangilandi, qayta urinib ko‘ring.', NOT_FOUND: 'Yozuv topilmadi. Ro‘yxatni yangilang.',
  MASHINA_TAMIRDA: 'Mashina ta’mirda: avval «Ishga qaytdi» deb belgilang.', MASHINA_NOFAOL: 'Bu mashina hisobdan chiqarilgan.', HAYDOVCHI_YOQ: 'Haydovchini tanlang yoki ismini yozing.', HAYDOVCHI_INVALID: 'Bu haydovchi faol emas. Boshqasini tanlang.',
  OBYEKT_KERAK: 'Obyektni tanlang.', OBYEKT_SCOPE_MISMATCH: 'Bu obyekt sizga ochiq emas.', VARAQ_OCHIQ: 'Bu mashinada yopilmagan yo‘l varag‘i bor: avval uni yoping.', OLCHOV_KERAK: 'Ish soati, moto-soat yoki spidometrdan bittasini yozing.',
  MOTO_KICHIK: 'Moto-soat oldingi ko‘rsatkichdan kichik. Hisoblagichni qayta qarang.', ODOMETR_KICHIK: 'Spidometr oldingi ko‘rsatkichdan kichik. Qayta qarang.', SOAT_NOTOGRI: 'Ish soati noto‘g‘ri: bir kunda 24 soatdan oshmaydi.',
  SOAT_24: 'Shu kun uchun yozilgan soat bilan birga 24 dan oshib ketadi.', HOLAT_NOTOGRI: 'Bu varaq allaqachon yopilgan. Ro‘yxat yangilandi.', DISPETCHER_REYSI: 'Bu reysni dispetcher ochgan: uni dispetcher yopadi yoki bekor qiladi.', BOSHQA_ODAM_VARAGI: 'Bu varaqni boshqa odam ochgan: uni faqat o‘sha odam yoki dispetcher bekor qiladi.',
  NOMI_REQUIRED: 'Mashina nomini yozing.', ISM_REQUIRED: 'Haydovchi ismini yozing.', MUDDAT_REQUIRED: 'Muddat sanasini tanlang.', IMZOLANGAN: 'Bu kun prorab imzosi bilan yopilgan, o‘zgarmaydi.', AKT_QULF: 'Bu oy akti yuborilgan: soat o‘zgarmaydi.',
  FUNKSIYA_YOQ: 'Bu bo‘lim serverda hali yoqilmagan.', PERMISSION_DENIED: 'Bu amal sizga ochiq emas.',
};
export const mexanikXato = (kod: string | null | undefined): string => MEXANIK_XATO[kod ?? ''] ?? 'Saqlanmadi. Internetni tekshirib, qayta urinib ko‘ring.';
