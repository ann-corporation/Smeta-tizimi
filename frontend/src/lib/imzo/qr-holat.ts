/**
 * lib/imzo/qr-holat.ts - QR HOLATI: skaner qilingan qog'oz haqida xulosa, dalil va SHU odamdan kutilayotgan amal.
 * Bitta manba: SQL `t2_nashr_holat_v1` -> shlyuz /api/qr-holat (shu fayldagi `holatJavobi`) -> sayt (/t/<token>) va Android ilova.
 * Hukmni server chiqaradi; bu yerda faqat kod -> odam tilidagi matn va amal -> ekran manzili. Shakl: docs/HUJJAT_ISHONCH.md.
 */
import { turiKaliti, turiNomi } from './turi';
import { tokenMi } from './yadro';

export type Xulosa = 'amalda' | 'qoralama' | 'bekor' | 'yangi_tahrir' | 'ozgargan' | 'kuzatilmaydi' | 'imzo_yaroqsiz' | 'topilmadi';
export type Rang = 'yashil' | 'sariq' | 'qizil' | 'kulrang';
export type Korish = 'ochiq' | 'begona' | 'cheklangan' | 'tomon';

export const XULOSA_MATNI: Readonly<Record<Xulosa, { sarlavha: string; rang: Rang }>> = {
  amalda: { sarlavha: 'Haqiqiy va amalda', rang: 'yashil' },
  qoralama: { sarlavha: 'Haqiqiy, lekin hali tasdiqlanmagan', rang: 'sariq' },
  bekor: { sarlavha: 'Haqiqiy, lekin bekor qilingan (storno)', rang: 'qizil' },
  yangi_tahrir: { sarlavha: 'Yangi tahriri bor — bu nusxa eskirgan', rang: 'sariq' },
  ozgargan: { sarlavha: 'Nashrdan keyin o‘zgartirilgan — qog‘ozdagi bilan mos emas', rang: 'qizil' },
  kuzatilmaydi: { sarlavha: 'Tizimdan chiqqan, lekin hozirgi holati noma’lum', rang: 'kulrang' },
  imzo_yaroqsiz: { sarlavha: 'Imzo tekshiruvdan o‘tmadi — bu hujjatga ishonmang', rang: 'qizil' },
  topilmadi: { sarlavha: 'Topilmadi yoki soxta', rang: 'qizil' },
};
/** Sabab kodi -> bitta-ikki gap: nega shunday va nima qilish kerak. */
export const SABAB_MATNI: Readonly<Record<string, string>> = {
  mos: 'Hujjat tizimda tasdiqlangan, nashrdan keyin raqami va mazmuni o‘zgarmagan.',
  hisobot_mos: 'Hisobot tizimdagi hozirgi ma’lumotga mos. Bu hisobot, tasdiqlangan hujjat emas: imzolarni qog‘ozdan tekshiring.',
  yozuv_mos: 'Tizimdagi yozuv amalda va nashrdan keyin o‘zgarmagan. Tomonlar imzosi tizimda tekshirilmaydi — qog‘ozdan qarang.',
  tasdiqlanmagan: 'Hujjat tizimda hali tasdiqlanmagan. Tasdiqlanmaguncha bu qog‘oz bo‘yicha to‘lov qilmang.',
  bekor_qilingan: 'Hujjat chiqarilgandan keyin tizimda bekor qilingan. Bu qog‘oz bo‘yicha ish yoki to‘lov qilmang.',
  yozuv_ochirilgan: 'Hujjat yozuvi tizimdan o‘chirilgan. Bu qog‘oz bo‘yicha ish yoki to‘lov qilmang.',
  almashtirilgan: 'Bu hujjat o‘rniga tuzatilgan yangi hujjat tuzilgan.',
  yangi_nashr: 'Shu hujjatning keyinroq chiqarilgan nusxasi bor. Yangi nusxadan foydalaning.',
  mazmun_ozgargan: 'Qog‘oz chiqarilgandan keyin tizimdagi hujjat o‘zgartirilgan. Yangi nusxasini chiqarish kerak.',
  eski_nashr_yangilangan: 'Hujjat qog‘ozdan keyin yangilangan. Eski nusxa bo‘lgani uchun mazmunini solishtirib bo‘lmaydi — yangi nusxa so‘rang.',
  eski_nashr: 'Bu eski nusxa. Yangiroq nusxasi bor-yo‘qligi noma’lum — chiqargan kompaniyadan aniqlang.',
  manba_boglanmagan: 'QR haqiqiy, lekin bu hujjatning keyin bekor qilingani yoki o‘zgargani kuzatilmaydi. Chiqargan kompaniyadan aniqlang.',
  server_yangilanmagan: 'QR haqiqiy. Hozirgi holatini tekshirish serverda hali yoqilmagan.',
  imzo_haqiqiy: 'Elektron imzo haqiqiy va imzolangan fayl o‘zgarmagan. Hujjat keyin bekor qilinganmi — kuzatilmaydi.',
  imzo_almashtirilgan: 'Imzolangan hujjatning keyinroq yuklangan yangi nusxasi bor.',
  imzo_fayl_ozgargan: 'Imzolangan fayl keyin o‘zgartirilgan.',
  imzo_fayl_ochirilgan: 'Imzolangan fayl tizimdan olib tashlangan, amalda ekani tasdiqlanmaydi.',
  imzo_shubhali: 'Imzo kaliti egasi uni buzilgan deb e’lon qilgan.',
  imzo_buzilgan: 'Elektron imzo hujjatga mos kelmadi. Asl nusxani so‘rang.',
  topilmadi: 'Bu QR tizimdan chiqmagan yoki havola buzilgan. Hujjatni bergan odamdan asl nusxani so‘rang.',
};
/** Qaysi qismi o'zgargan (qiymat ko'rsatilmaydi). */
export const QISM_NOMI: Readonly<Record<string, string>> = {
  raqam: 'Raqami', sana: 'Sanasi', oy: 'Davri', davr: 'Davri', muddat: 'Ish muddati', qatorlar: 'Ish qatorlari va hajmlari', narxlar: 'Narx va summalar', ustama: 'Ustama va jami',
  ish: 'Ish tavsifi va materiallar', komissiya: 'Komissiya tarkibi', summalar: 'Summasi', aktlar: 'Kirgan F-2 lar ro‘yxati',
  smeta: 'Smeta hajmi yoki narxi', ombor: 'Ombor kirim-chiqimi', predmet: 'Shartnoma predmeti', tomon: 'Ikkinchi tomon', ozgarish: 'O‘zgarish mazmuni', qabul: 'Qabul qilingan hajm',
  sanalar: 'Sanalari', xodim: 'Xodim', shartlar: 'Mehnat shartlari', tabel: 'Tabel belgilari',
  hajmlar: 'Bajarilgan hajmlar', istisno: 'Bajarilmaydigan ishlar va smeta o‘zgarishlari', hisob: 'Buxgalteriya yozuvlari', ikkinchi_hisob: 'Ikkinchi tomon yozuvlari', instruktaj: 'Instruktaj yozuvlari',
};
export const YETISHMAYDI_NOMI: Readonly<Record<string, string>> = {
  raqam: 'Hujjat raqami yozilmagan', sana: 'Hujjat sanasi yozilmagan', imzo_sana: 'Imzolangan sana yozilmagan', skan: 'Imzolangan skan biriktirilmagan',
};
type Manba = { jadval: string | null; id: number | null; obyekt_id: number | null };
type AmalTarif = { nom: string; izoh: string; havola: (o: { token: string; id: number | null; m: Manba }) => string | null };
const obAkt = (yol: string) => ({ m }: { m: Manba }) => (m.obyekt_id && m.id ? `${yol}?obyekt=${m.obyekt_id}&akt=${m.id}` : yol);
const aosrYol = ({ m }: { m: Manba }) => '/admin/aosr' + (m.obyekt_id ? '?obyekt=' + m.obyekt_id : '');
/** Yangi nusxa qayerda yasaladi (F-2 va АОСР - alohida, obyekt bilan). */
const QAYTA_YOL: Readonly<Record<string, string>> = { t2_sub_akt: '/admin/subpudratchi', t2_naryad: '/admin/naryad', hr_tabel: '/admin/hr', hisobot_m29: '/admin/m29', hisobot_nakopitelniy: '/admin/nakopitelniy' };
/** Amal kaliti (server) -> tugma matni va ekran. Server yangi kalit qo'shsa, tanimagan mijoz uni tashlaydi. */
export const AMALLAR: Readonly<Record<string, AmalTarif>> = {
  zanjir_qaror: { nom: 'Tasdiqlash yoki rad etish', izoh: 'Tasdiqlash navbati sizda.', havola: ({ id }) => (id ? '/admin/hujjat-aylanish?zanjir=' + id : null) },
  taqdim_qaror: { nom: 'Qabul qilish yoki rad etish', izoh: 'Hujjat sizga taqdim qilingan, javobingiz kutilmoqda.', havola: ({ id }) => (id ? '/admin/taqdimlar?id=' + id : null) },
  f2_tekshir: { nom: 'F-2 ni tekshirish', izoh: 'Texnik nazorat xulosangiz kutilmoqda.', havola: ({ token }) => '/tekshiruv/' + token },
  taklif_korish: { nom: 'Texnadzor takliflarini ko‘rish', izoh: 'Texnadzor qatorlar bo‘yicha taklif yozgan, javobingiz kutilmoqda.', havola: ({ token }) => '/tekshiruv/' + token },
  f2_yakunla: { nom: 'F-2 ni yakunlash', izoh: 'Akt hali qoralama.', havola: obAkt('/admin/f2-tayyorlash') },
  f2_tasdiqla: { nom: 'F-2 ni tasdiqlash', izoh: 'Akt tasdiqlashga topshirilgan.', havola: obAkt('/admin/f2-tarix') },
  f3_yoz: { nom: 'Forma-3 tuzish', izoh: 'Akt tasdiqlangan, lekin Forma-3 ga kirmagan.', havola: () => '/admin/nakopitelniy?f3=shartnoma' },
  tolov_yoz: { nom: 'To‘lovni yozish', izoh: 'Forma-3 bor, unga bog‘langan to‘lov yozilmagan.', havola: () => '/admin/moliya' },
  skan_biriktir: { nom: 'Skan biriktirish', izoh: 'Qog‘ozda imzolangan nusxaning skani tizimda yo‘q.', havola: (o) => (o.m.jadval === 't2_aosr' ? aosrYol(o) : '/admin/f2-reestr') },
  aosr_yakunla: { nom: 'АОСР ni yakunlash', izoh: 'Dalolatnoma hali tasdiqlanmagan.', havola: aosrYol },
  sub_akt_tuzat: { nom: 'Aktni tuzatib yuborish', izoh: 'Akt bosh pudratchiga hali yuborilmagan yoki tuzatishga qaytgan.', havola: () => '/admin/subpudratchi' },
  qayta_chiqar: { nom: 'Yangi nusxa chiqarish', izoh: 'Qog‘ozdagi nusxa tizimdagi hujjatga mos emas.', havola: (o) => (o.m.jadval === 't2_aosr' ? aosrYol(o) : o.m.jadval === 't2_akt' ? obAkt('/admin/f2-tarix')(o) : QAYTA_YOL[o.m.jadval ?? ''] ?? '/admin/nakopitelniy?f3=shartnoma') },
  joriy_nusxa: { nom: 'Joriy nusxasini ochish', izoh: 'Yangi nusxaning o‘z tekshiruv sahifasi ochiladi.', havola: () => null },
  hujjat_och: { nom: 'Hujjatni ochish', izoh: 'Imzolangan hujjat va imzolar ro‘yxati.', havola: ({ id }) => (id ? '/admin/imzo?bolim=imzolash&hujjat=' + id : null) },
};
export const KORISH_IZOHI: Readonly<Record<Korish, string>> = {
  ochiq: 'Hujjat qayerda turganini va sizdan nima kutilayotganini ko‘rish uchun tizimga kiring.',
  begona: 'Bu hujjat sizning kompaniyangizga tegishli emas. Tafsilotlar faqat hujjat tomonlariga ochiladi.',
  cheklangan: 'Hujjat sizning kompaniyangizga tegishli, lekin uni ko‘rish huquqingiz yo‘q. Kompaniya administratoridan ruxsat so‘rang.',
  tomon: '',
};

export type QrAmal = { kalit: string; nom: string; izoh: string; havola: string };
export type QrQadam = { tartib: number; rol: string; kompaniya: string | null; holat: string; muddat: string | null; vaqt: string | null; kim: string | null; sizniki: boolean };
export type QrBogliq = { tur: string; raqam: string | null; sana: string | null; holat: string | null };
export type QrTomon = {
  egasi: boolean; chiqargan: string | null; ichki_holat: string | null; sabab: string | null; holat_vaqti: string | null;
  zanjir: { holat: string; raund: number; qadamlar: QrQadam[] } | null;
  tekshiruvlar: { holat: string; vaqt: string | null; kim: string | null; meniki: boolean; ochiq_taklif: number }[];
  yetishmaydi: { kalit: string; nom: string }[]; bogliq: QrBogliq[]; nusxa_bor: boolean; kutilmaydi: boolean;
};
export type QrHolat = {
  ok: true; tur: 'nashr' | 'imzo'; xulosa: Xulosa; sabab: string; rang: Rang; sarlavha: string; izoh: string;
  hujjat: { turi: string; turi_nom: string; raqam: string | null; sana: string | null; oy: string | null; kompaniya: string | null; ikkinchi_tomon: string | null; chiqarilgan: string | null };
  dalil: { mazmun_xesh: string | null; manba_mos: boolean | null; ozgargan: { kalit: string; nom: string }[]; tekshirildi: string | null };
  joriy_havola: string | null; korish: Korish; korish_izoh: string; amallar: QrAmal[]; tomon: QrTomon | null;
};

const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const son = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);
const obyekt = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const royxat = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obyekt) : []);
const kalitli = (v: unknown, nomlar: Readonly<Record<string, string>>) =>
  (Array.isArray(v) ? v : []).filter((k): k is string => typeof k === 'string' && Object.hasOwn(nomlar, k)).map((kalit) => ({ kalit, nom: nomlar[kalit] }));

export function xulosaMatni(x: Xulosa, sabab: string): Pick<QrHolat, 'xulosa' | 'sabab' | 'rang' | 'sarlavha' | 'izoh'> {
  return { xulosa: x, sabab, rang: XULOSA_MATNI[x].rang, sarlavha: XULOSA_MATNI[x].sarlavha, izoh: SABAB_MATNI[sabab] ?? '' };
}
export function qrAmal(kalit: string, o: { token: string; id: number | null; m: Manba }): QrAmal | null {
  const t = Object.hasOwn(AMALLAR, kalit) ? AMALLAR[kalit] : null;
  const havola = t?.havola(o);
  return t && havola ? { kalit, nom: t.nom, izoh: t.izoh, havola } : null;
}

/** SQL javobi -> mijozga beriladigan javob (oq ro'yxat: tanilmagan maydon chiqmaydi). Shakli to'liq bo'lmasa (masalan faqat {ok:true}) - null. */
export function holatJavobi(j: Record<string, unknown> | null, token: string): QrHolat | null {
  if (!j || j.ok !== true || !Object.hasOwn(XULOSA_MATNI, String(j.xulosa)) || !Object.hasOwn(KORISH_IZOHI, String(j.korish)) || typeof j.sabab !== 'string') return null;
  const korish = j.korish as Korish;
  const h = obyekt(j.hujjat); const d = obyekt(j.dalil); const tm = korish === 'tomon' ? obyekt(j.tomon) : null;
  const joriy = tokenMi(j.joriy_token) && j.joriy_token !== token ? '/t/' + String(j.joriy_token) : null;
  const m = obyekt(tm?.manba); const manba: Manba = { jadval: matn(m.jadval), id: son(m.id), obyekt_id: son(m.obyekt_id) };
  const amallar: QrAmal[] = joriy ? [{ kalit: 'joriy_nusxa', nom: AMALLAR.joriy_nusxa.nom, izoh: AMALLAR.joriy_nusxa.izoh, havola: joriy }] : [];
  for (const a of royxat(tm?.amallar)) { const x = qrAmal(String(a.kalit), { token, id: son(a.id), m: manba }); if (x) amallar.push(x); }
  const z = tm?.zanjir ? obyekt(tm.zanjir) : null;
  return {
    ok: true, tur: 'nashr', ...xulosaMatni(j.xulosa as Xulosa, j.sabab),
    hujjat: { turi: turiKaliti(h.turi), turi_nom: turiNomi(h.turi), raqam: matn(h.raqam), sana: matn(h.sana), oy: matn(h.oy), kompaniya: matn(h.kompaniya), ikkinchi_tomon: matn(h.ikkinchi_tomon), chiqarilgan: matn(h.chiqarilgan) },
    dalil: { mazmun_xesh: matn(d.mazmun_xesh), manba_mos: typeof d.manba_mos === 'boolean' ? d.manba_mos : null, ozgargan: kalitli(d.ozgargan, QISM_NOMI), tekshirildi: matn(d.tekshirildi) },
    joriy_havola: joriy, korish, korish_izoh: KORISH_IZOHI[korish], amallar,
    tomon: tm ? {
      egasi: tm.egasi === true, chiqargan: matn(tm.chiqargan), ichki_holat: matn(tm.ichki_holat), sabab: matn(tm.sabab), holat_vaqti: matn(tm.holat_vaqti),
      zanjir: z ? { holat: String(z.holat ?? ''), raund: Number(z.raund ?? 1), qadamlar: royxat(z.qadamlar).map((q) => ({ tartib: Number(q.tartib), rol: String(q.rol ?? ''), kompaniya: matn(q.kompaniya),
        holat: String(q.holat ?? ''), muddat: matn(q.muddat), vaqt: matn(q.vaqt), kim: matn(q.kim), sizniki: q.sizniki === true })) } : null,
      tekshiruvlar: royxat(tm.tekshiruvlar).map((q) => ({ holat: String(q.holat ?? ''), vaqt: matn(q.vaqt), kim: matn(q.kim), meniki: q.meniki === true, ochiq_taklif: Number(q.ochiq_taklif ?? 0) })),
      yetishmaydi: kalitli(tm.yetishmaydi, YETISHMAYDI_NOMI),
      bogliq: royxat(tm.bogliq).map((q) => ({ tur: String(q.tur ?? ''), raqam: matn(q.raqam), sana: matn(q.sana), holat: matn(q.holat) })),
      nusxa_bor: tm.nusxa_bor === true, kutilmaydi: amallar.length === 0,
    } : null,
  };
}

type ImzoHol = 'haqiqiy' | 'imzo_yaroqsiz' | 'hujjat_ozgargan' | 'hujjat_almashtirilgan' | 'hujjat_ochirilgan' | 'shubhali';
/** Imzo tekshiruvidan xulosa. Haqiqiy imzo hujjat AMALDA ekanini bildirmaydi: manba yozuvi kuzatilmasa «amalda» deyilmaydi. */
export function imzoXulosasi(h: ImzoHol | null): [Xulosa, string] {
  switch (h) {
    case 'haqiqiy': return ['kuzatilmaydi', 'imzo_haqiqiy'];
    case 'hujjat_almashtirilgan': return ['yangi_tahrir', 'imzo_almashtirilgan'];
    case 'hujjat_ozgargan': return ['ozgargan', 'imzo_fayl_ozgargan'];
    case 'hujjat_ochirilgan': return ['kuzatilmaydi', 'imzo_fayl_ochirilgan'];
    case 'shubhali': return ['imzo_yaroqsiz', 'imzo_shubhali'];
    default: return ['imzo_yaroqsiz', 'imzo_buzilgan'];
  }
}
/** Hujjat holati bilan imzolar birga: yaroqsiz/shubhali imzo «haqiqiy» xulosani bekor qiladi. Bekor/eskirgan/o'zgargan xulosa o'z kuchida qoladi. */
export function imzolarBilan(q: QrHolat, holatlar: readonly ImzoHol[]): QrHolat {
  if (q.xulosa === 'bekor' || q.xulosa === 'yangi_tahrir' || q.xulosa === 'ozgargan') return q;
  const yomon = (['imzo_yaroqsiz', 'hujjat_ozgargan', 'shubhali'] as const).find((x) => holatlar.includes(x));
  if (!yomon) return q;
  const [x, s] = imzoXulosasi(yomon);
  // Ishonchsiz qog'oz bo'yicha qaror tugmasi taklif qilinmaydi
  return { ...q, ...xulosaMatni(x, s), amallar: [], tomon: q.tomon ? { ...q.tomon, kutilmaydi: true } : null };
}
