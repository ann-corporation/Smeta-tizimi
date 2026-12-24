/**
 * hujjat-dvigatel/turlar.ts — «yagona hujjat dvigateli» (V3) tiplari.
 *
 * Bu YANGI jadval yoki parallel oqim emas: mavjud hujjatlarni (F2, Forma-3, АОСР, M-29 …) BITTA tavsif reestrida
 * ro'yxatdan o'tkazadi — shablon/eksportyor, majburiy maydonlar va ularning avto-to'ldirish manbai, eksportdan oldingi
 * tekshiruv, hayot sikli, kim imzolaydi/tasdiqlaydi, taqdim resursi (t2_tomon_resurs) va token narxi kaliti.
 * Taqdim/qaror/arxiv — mavjud t2_tomon_taqdim / t2_tomon_qaror_v1 (bu yerda faqat holat nomlari moslashtiriladi).
 */

/** Hujjat turi kaliti (reestr kaliti). */
export type HujjatKalit =
  | 'f2' | 'forma3' | 'aosr' | 'm29' | 'nakopitelniy' | 'ostatka' | 'slichitelniy'
  | 'loyiha_smeta_fakt' | 'lab_protokol' | 'predpisaniya' | 'akt_osvidetelstvovaniya' | 'soprovod_xat' | 'yakuniy_qabul' | 'zayavka' | 'sub_akt'
  | 'nuqson_dalolatnoma' | 'namuna_akti' | 'taklif_solishtirma'
  | 'akt_sverka' | 'naryad' | 'ish_haqi_vedomost' | 'kalendar_reja'
  /* Yuk tashish reysi (lib/yuk-tashish/hujjat-eksport.ts): заявка, договор перевозки, доверенность, ТТН, путевой лист, акт услуг, сверка рейсов. */
  | 'yuk_zayavka' | 'yuk_shartnoma' | 'yuk_ishonchnoma' | 'yuk_ttn' | 'yuk_putevoy' | 'yuk_akt' | 'yuk_sverka'
  | 'shartnoma'
  | 'tolov_topshiriqnoma' | 'shartnoma_ds' | 'zamena_akti' | 'bajarilmadi_akti' | 'esm7' | 'sotuv_akt'
  | 'm4' | 'm11' | 'm15' | 'spisaniya_akti' | 'buyurtma' | 'kunlik_hisobot'
  | 'kirish_nazorat_jurnal' | 'ijro_sxema' | 'geodezik_akt'
  /* Ish jurnallari (20270222180000): umumiy va maxsus jurnallar. */
  | 'ish_jurnali' | 'jurnal_beton' | 'jurnal_beton_parvarish' | 'jurnal_payvand' | 'jurnal_montaj' | 'jurnal_qoziq' | 'jurnal_antikorroziya';

/** Tomon rollari (t2_yonalish / hujjat-aylanish zanjir kalitlari bilan bir xil). */
export type TomonRol = 'pudratchi' | 'subpudratchi' | 'buyurtmachi' | 'texnadzor' | 'loyihachi' | 'laboratoriya' | 'yetkazuvchi' | 'ekspertiza'
  /** Yuk tashish reysi tomonlari (t2_yb_bron). */
  | 'tashuvchi' | 'haydovchi' | 'yuk_oluvchi';

/** Hayot sikli: qoralama → tekshiruv → yuborildi → qaror → arxiv. */
export type HujjatBosqich = 'qoralama' | 'tekshiruv' | 'yuborildi' | 'qaror' | 'arxiv';
/** Qaror natijasi (t2_tomon_qaror_v1): faqat QARSHI tomon chiqaradi. */
export type QarorNatija = 'qabul' | 'tuzatish' | 'rad';

/** Maydon qiymati qayerdan avtomatik to'ldiriladi. 'qolda' — odam kiritadi (tizim o'ylab topmaydi). */
export type AvtoManba = 'obyekt' | 'shartnoma' | 'kompaniya' | 'tomon' | 'f2' | 'fakt' | 'smeta' | 'hisob-yadro' | 'laboratoriya' | 'buxgalteriya' | 'kadr' | 'naryad' | 'ombor' | 'taminot' | 'qolda'
  /** Yuk tashish reysi: buyurtma, qabul, tayinlash, qadamlar, mashina/haydovchi profili (t2_yb_hujjat_ol_v1). */
  | 'yuk_reys';
export type MajburiyMaydon = { kalit: string; nom: string; manba: AvtoManba };

/** Eksportdan oldingi tekshiruv qadami. Hech biri hujjatni BLOKLAMAYDI (holat ko'rsatadi) — mavjud xulq saqlanadi. */
export type TekshiruvDaraja = 'obyekt' | 'shartnoma';
export type TekshiruvQadam = { kalit: string; nom: string; daraja: TekshiruvDaraja; hujjat: HujjatKalit | null };

export type EksportManbai = { modul: string; izoh: string };

/** Taqdim (qarshi tomonga rasmiy yuborish): t2_tomon_resurs kaliti + manba jadvali (bo'lsa). */
/** qabulRollar — shu hujjatni qabul qila oladigan tomon rollari (aloqa qarshi_rol); «Kimga» ro'yxati shundan filtrlanadi. */
export type TaqdimTavsif = { resurs: string; manbaJadval: string | null; qabulRollar?: readonly string[] };

export type HujjatTuri = {
  kalit: HujjatKalit;
  nom: string;
  nomRu: string;
  /** 'ishlaydi' — eksportyori kodda bor; 'rejada' — faqat reja (eksportyor yo'q). */
  holat: 'ishlaydi' | 'rejada';
  eksport: EksportManbai | null;
  majburiy: readonly MajburiyMaydon[];
  /** Eksportdan oldingi tekshiruv qadamlari (TAYYORGARLIK_QADAMLARI kalitlari). Eksportyorli turda bo'sh bo'lmasligi shart. */
  tekshiruv: readonly string[];
  /** Hayot sikli: odatiy oqim bosqichlari (taqdim yo'q turda 'yuborildi'/'qaror' yo'q). */
  bosqichlar: readonly HujjatBosqich[];
  imzo: { tayyorlaydi: TomonRol; tasdiqlaydi: readonly TomonRol[] };
  taqdim: TaqdimTavsif | null;
  /** Token narxi kaliti (hujjatTokenBilan({hujjat})). null — hozircha pullik yo'l yo'q (sababi tokenYoq da). */
  tokenKalit: string | null;
  tokenYoq?: string;
};
