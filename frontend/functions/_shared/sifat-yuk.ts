/**
 * SIFAT va GEODEZIYA (20270212014200) — /api/sb-yoz yozuvchi amallari uchun yuk (RPC parametrlari). SOF funksiya: sb-yoz.ts shu yerga murojaat qiladi,
 * testlar shuni import qiladi. Actor DOIM sessiyadan; kompaniya a'zoligi va egalikni sb-yoz (tenant-yozish) tekshiradi; ruxsat (document.write) va
 * biznes qoidalarini (dopusk, qiyoslash muddati, rad sababi) RPC o'zi tekshiradi. Maydonlar oq ro'yxatdan, matnlar kesiladi. Pul yo'q.
 */
type Yuk = Record<string, unknown>;
type So = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const id = (v: unknown) => (v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
const ixtiyoriyId = (v: unknown): number | null | undefined => (v == null || v === '' ? null : id(v) ?? undefined);

/** Obyekt maydonlarini oq ro'yxat bo'yicha ko'chiradi: faqat matn/son/bool/null, matn ≤ n. */
function oq(x: unknown, kalitlar: readonly string[], n = 300): Yuk | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const r: Yuk = {};
  for (const k of kalitlar) {
    const v = (x as Record<string, unknown>)[k];
    if (v === undefined) continue;
    if (v !== null && !['string', 'number', 'boolean'].includes(typeof v)) continue;
    r[k] = typeof v === 'string' ? v.slice(0, n) : v;
  }
  return r;
}

const NAZORAT_KALIT = ['natija', 'izoh', 'rad_miqdor', 'yetkazuvchi_hujjat', 'yetkazuvchi_hujjat_sana', 'sertifikat_turi', 'sertifikat_raqam',
  'sertifikat_sana', 'sertifikat_bergan', 'sertifikat_amal_gacha', 'tekshirdi_fio', 'tekshiruv_sana', 'lab_namuna'] as const;
/** Qaytarish dalolatnomasi (20270303132000). Bo'sh maydonni baza nazorat va xarid yozuvidan oladi. */
const QAYTARISH_KALIT = ['talab', 'sana', 'sabab', 'yetkazuvchi', 'yuk_xati', 'yuk_xati_sana', 'topshirdi_fio', 'qabul_fio'] as const;
const SXEMA_KALIT = ['nom', 'raqam', 'varaq', 'sana', 'chizdi_fio', 'tekshirdi_fio'] as const;
const CHETLANISH_KALIT = ['nom', 'loyiha', 'haqiqiy', 'birlik', 'dopusk_minus', 'dopusk_plus'] as const;
const GEODEZ_KALIT = ['tur', 'raqam', 'sana', 'joy', 'asbob_nom', 'asbob_raqam', 'asbob_tekshiruv_sana', 'asbob_amal_gacha', 'dopusk_plan_mm',
  'dopusk_balandlik_mm', 'bajardi_fio', 'izoh'] as const;
const NUQTA_KALIT = ['nom', 'x_l', 'y_l', 'z_l', 'x_h', 'y_h', 'z_h'] as const;
const PPR_KALIT = ['tur', 'nom', 'raqam', 'reviziya', 'izoh', 'tasdiqladi_fio', 'tasdiq_sana', 'amal_boshi', 'sabab', 'versiya'] as const;
const PPR_AMAL = ['saqla', 'reviziya', 'tasdiqla', 'bogla', 'bekor'];
const NUQTA_KALITLARI = ['tur', 'nima', 'masul', 'dalil', 'talab', 'davriylik'] as const;
const NUQTA_AMAL = ['qosh', 'tahrir', 'belgila', 'belgi_yech', 'bekor'];
const HAJM_KALIT = ['raqam', 'sana', 'oldingi_sana', 'joy', 'usul', 'sirt_1', 'sirt_2', 'asbob_nom', 'asbob_raqam', 'asbob_tekshiruv_sana', 'asbob_amal_gacha', 'bajardi_fio', 'izoh'] as const;
const HAJM_BOG_KALIT = ['sabab', 'qator_id', 'olchov', 'qism', 'zichlik', 'zichlik_manba'] as const;
const MARKA_KALIT = ['id', 'nom', 'joy', 'chegara_mm', 'chegara_manba'] as const;
const CHOKISH_KALIT = ['sana', 'reper', 'yuklama', 'asbob_nom', 'asbob_raqam', 'asbob_tekshiruv_sana', 'asbob_amal_gacha', 'bajardi_fio', 'izoh', 'sabab', 'yozuv_id', 'marka_id', 'holat'] as const;
/** Har usulning kiritmasi: skalyar maydonlar va bitta ro'yxat. Boshqa hech narsa bazaga o'tmaydi. */
const KIRITMA = {
  setka: { skalyar: ['a', 'b', 'ustun', 'qator'], royxat: 'tugunlar', kalit: ['z1', 'z2', 'tashqi'], max: 2000 },
  kesim: { skalyar: [], royxat: 'kesimlar', kalit: ['pk', 'f_kesish', 'f_tokish'], max: 300 },
  qatlam: { skalyar: ['uzunlik', 'eni', 'maydon', 'loyiha_mm'], royxat: 'nuqtalar', kalit: ['nom', 'z1', 'z2', 'h_mm'], max: 500 },
  dastur: { skalyar: ['dastur', 'kesish', 'tokish', 'maydon'], royxat: null, kalit: [], max: 0 },
} as const;
/** Ro'yxat to'liq o'tadi yoki umuman o'tmaydi: buzuq qator jimgina tashlansa hisob boshqa shaklniki bo'lib qolardi. */
function qatorlar(x: unknown, kalitlar: readonly string[], max: number, n = 50): Yuk[] | null {
  if (!Array.isArray(x) || x.length === 0 || x.length > max) return null;
  const r = x.map((q) => oq(q, kalitlar, n));
  return r.every((q): q is Yuk => !!q) ? (r as Yuk[]) : null;
}

/** Hajm hisobi kiritmasi oq ro'yxat bo'yicha; shakli buzuq bo'lsa null. Son va o'lchamni RPC tekshiradi. */
export function hajmKiritma(usul: unknown, x: unknown): Yuk | null {
  if (typeof usul !== 'string' || !Object.prototype.hasOwnProperty.call(KIRITMA, usul)) return null;
  const s = KIRITMA[usul as keyof typeof KIRITMA]; const m = oq(x, s.skalyar, 100);
  if (!m || !s.royxat) return m;
  const xom = (x as So)[s.royxat]; const r = qatorlar(xom, s.kalit, s.max);
  if (!r) return null;
  if (usul === 'kesim') {
    let jami = 0;
    for (const [i, k] of (xom as So[]).entries()) {
      if (k?.nuqtalar == null) continue;
      const n = qatorlar(k.nuqtalar, ['o', 'z1', 'z2'], 100); jami += n?.length ?? 0;
      if (!n || !r[i] || jami > 5000) return null;
      r[i].nuqtalar = n;
    }
  }
  m[s.royxat] = r;
  return m;
}

const IMZO_ROLLAR = ['zakazchik', 'pudratchi', 'subpudratchi', 'texnadzor', 'loyihachi'] as const;

export const SIFAT_AMALLAR = {
  sklad_kirish_nazorat_yoz_v1: 't2_sklad_kirish_nazorat_yoz_v1',
  sklad_kirish_nazorat_yop_v1: 't2_sklad_kirish_nazorat_yop_v1',
  yetkazuvchiga_qaytar_v1: 't2_yetkazuvchiga_qaytar_v1',
  aosr_ijro_sxema_yoz_v1: 't2_aosr_ijro_sxema_yoz_v1',
  aosr_ijro_geodez_yoz_v1: 't2_aosr_ijro_geodez_yoz_v1',
  aosr_ijro_bekor_v1: 't2_aosr_ijro_bekor_v1',
  /* PPR reestri va sifat rejasi (20270303164000). */
  aosr_ijro_ppr_yoz_v1: 't2_aosr_ijro_ppr_yoz_v1',
  aosr_ijro_nuqta_yoz_v1: 't2_aosr_ijro_nuqta_yoz_v1',
  aosr_ijro_hajm_yoz_v1: 't2_aosr_ijro_hajm_yoz_v1',
  aosr_ijro_hajm_holat_v1: 't2_aosr_ijro_hajm_holat_v1',
  aosr_ijro_chokish_yoz_v1: 't2_aosr_ijro_chokish_yoz_v1',
} as const;
export type SifatAmal = keyof typeof SIFAT_AMALLAR;
export const sifatAmalmi = (a: string): a is SifatAmal => Object.prototype.hasOwnProperty.call(SIFAT_AMALLAR, a);

/** Yuk yoki xato matni (400). */
export function sifatYuk(amal: SifatAmal, so: So, actorId: number): Yuk | string {
  const kid = id(so.kompaniya_id);
  if (!kid) return 'kompaniya_id noto‘g‘ri';
  if (!Number.isSafeInteger(actorId) || actorId <= 0) return 'Sessiyada foydalanuvchi yo‘q';
  const op = String(so.operation_id ?? '');
  if (!UUID.test(op)) return 'operation_id UUID bo‘lishi shart';
  const bosh: Yuk = { p_actor_id: actorId, p_kompaniya_id: kid };
  switch (amal) {
    case 'sklad_kirish_nazorat_yoz_v1': {
      const oid = id(so.obyekt_id); const hid = id(so.harakat_id);
      const qid = ixtiyoriyId(so.qator_id); const did = ixtiyoriyId(so.document_id); const pid = ixtiyoriyId(so.protokol_id);
      const m = oq(so.malumot, NAZORAT_KALIT, 1000);
      if (!oid || !hid) return 'obyekt_id va kirim (harakat_id) kerak';
      if (qid === undefined || did === undefined || pid === undefined) return 'Ish, fayl yoki protokol ID si noto‘g‘ri';
      if (!m || !['qabul', 'izohli', 'rad'].includes(String(m.natija))) return 'Natija: qabul | izohli | rad';
      return { ...bosh, p_obyekt_id: oid, p_harakat_id: hid, p_qator_id: qid, p_document_id: did, p_protokol_id: pid, p_malumot: m, p_operation_id: op };
    }
    case 'sklad_kirish_nazorat_yop_v1': {
      const nid = id(so.nazorat_id); const sabab = typeof so.sabab === 'string' ? so.sabab.trim() : '';
      if (!nid || !['qaytarildi', 'bekor'].includes(String(so.yop_amal)) || sabab.length < 3) return 'Yozuv, amal (qaytarildi | bekor) va sabab kerak';
      return { ...bosh, p_nazorat_id: nid, p_amal: so.yop_amal, p_sabab: sabab.slice(0, 1000), p_operation_id: op };
    }
    case 'yetkazuvchiga_qaytar_v1': {
      const nid = id(so.nazorat_id); const m = oq(so.malumot ?? {}, QAYTARISH_KALIT, 1000);
      if (!nid || !m || !['almashtirish', 'pul', 'kelishiladi'].includes(String(m.talab))) return 'Yozuv va talab (almashtirish | pul | kelishiladi) kerak';
      return { ...bosh, p_nazorat_id: nid, p_malumot: m, p_operation_id: op };
    }
    case 'aosr_ijro_sxema_yoz_v1': {
      const oid = id(so.obyekt_id); const aid = ixtiyoriyId(so.aosr_id); const qid = ixtiyoriyId(so.qator_id); const did = ixtiyoriyId(so.document_id);
      const m = oq(so.malumot, SXEMA_KALIT);
      if (!oid || aid === undefined || qid === undefined || did === undefined) return 'obyekt_id va to‘g‘ri ID lar kerak';
      if (aid == null && qid == null) return 'Sxemani ishga yoki АОСР ga bog‘lang';
      if (!m) return 'Sxema maydonlari kerak';
      const ch = (so.malumot as So).chetlanishlar;
      if (ch != null && (!Array.isArray(ch) || ch.length > 200)) return 'Chetlanishlar: ≤200 qator';
      m.chetlanishlar = Array.isArray(ch) ? ch.map((x) => oq(x, CHETLANISH_KALIT, 200)).filter((x): x is Yuk => !!x) : [];
      return { ...bosh, p_obyekt_id: oid, p_aosr_id: aid, p_qator_id: qid, p_document_id: did, p_malumot: m, p_operation_id: op };
    }
    case 'aosr_ijro_geodez_yoz_v1': {
      const oid = id(so.obyekt_id); const aid = ixtiyoriyId(so.aosr_id); const qid = ixtiyoriyId(so.qator_id); const did = ixtiyoriyId(so.document_id);
      const m = oq(so.malumot, GEODEZ_KALIT, 500);
      if (!oid || aid === undefined || qid === undefined || did === undefined) return 'obyekt_id va to‘g‘ri ID lar kerak';
      if (!m || !['razbivka', 'reper', 'syomka'].includes(String(m.tur))) return 'Tur: razbivka | reper | syomka';
      const n = (so.malumot as So).nuqtalar;
      if (!Array.isArray(n) || n.length === 0 || n.length > 500) return 'Nuqtalar: 1..500';
      m.nuqtalar = n.map((x) => oq(x, NUQTA_KALIT, 50)).filter((x): x is Yuk => !!x);
      const r = (so.malumot as So).imzochi_rollar;
      m.imzochi_rollar = Array.isArray(r) ? [...new Set(r.map(String).filter((x) => (IMZO_ROLLAR as readonly string[]).includes(x)))] : [];
      return { ...bosh, p_obyekt_id: oid, p_aosr_id: aid, p_qator_id: qid, p_document_id: did, p_malumot: m, p_operation_id: op };
    }
    case 'aosr_ijro_bekor_v1': {
      const yid = id(so.yozuv_id); const sabab = typeof so.sabab === 'string' ? so.sabab.trim() : '';
      if (!yid || !['sxema', 'geodez'].includes(String(so.tur)) || sabab.length < 3) return 'Yozuv, tur (sxema | geodez) va sabab kerak';
      return { ...bosh, p_tur: so.tur, p_yozuv_id: yid, p_sabab: sabab.slice(0, 1000), p_operation_id: op };
    }
    case 'aosr_ijro_ppr_yoz_v1': {
      const oid = id(so.obyekt_id); const yid = ixtiyoriyId(so.yozuv_id); const did = ixtiyoriyId(so.document_id); const a = String(so.ppr_amal ?? '');
      if (!oid || yid === undefined || did === undefined) return 'obyekt_id va to‘g‘ri ID lar kerak';
      if (!PPR_AMAL.includes(a) || (a !== 'saqla' && !yid)) return 'Amal: saqla | reviziya | tasdiqla | bogla | bekor';
      const m = oq(so.malumot, PPR_KALIT, 1000);
      if (!m) return 'Hujjat maydonlari kerak';
      const q = so.qator_ids;
      if (q != null && (!Array.isArray(q) || q.length > 5000 || q.some((x) => !id(x)))) return 'Ishlar ro‘yxati noto‘g‘ri (≤5000)';
      return { ...bosh, p_obyekt_id: oid, p_amal: a, p_yozuv_id: yid, p_document_id: did, p_qator_ids: Array.isArray(q) ? q.map(Number) : null, p_malumot: m, p_operation_id: op };
    }
    case 'aosr_ijro_nuqta_yoz_v1': {
      const oid = id(so.obyekt_id); const yid = ixtiyoriyId(so.yozuv_id); const a = String(so.nuqta_amal ?? '');
      if (!oid || yid === undefined) return 'obyekt_id va to‘g‘ri ID lar kerak';
      if (!NUQTA_AMAL.includes(a) || (a === 'qosh') === !!yid) return 'Amal: qosh | tahrir | belgila | belgi_yech | bekor';
      const q = so.nuqtalar;
      if (a === 'qosh' && (!Array.isArray(q) || !q.length || q.length > 1000 || q.some((x) => !id((x as So | null)?.qator_id)))) return 'Nazorat nuqtalari: 1..1000, har birida ish';
      const m = oq(so.malumot ?? {}, [...NUQTA_KALITLARI, 'belgi_fio', 'belgi_sana', 'belgi_izoh', 'sabab', 'versiya'], 1000);
      if (!m) return 'Nuqta maydonlari kerak';
      return { ...bosh, p_obyekt_id: oid, p_amal: a, p_yozuv_id: yid, p_malumot: m, p_operation_id: op,
        p_qatorlar: a === 'qosh' ? (q as So[]).map((x) => ({ ...oq(x, [...NUQTA_KALITLARI, 'manba'], 500), qator_id: Number(x.qator_id) })) : null };
    }
    case 'aosr_ijro_hajm_yoz_v1': {
      const oid = id(so.obyekt_id); const did = ixtiyoriyId(so.document_id); const m = oq(so.malumot, HAJM_KALIT, 1000);
      if (!oid || did === undefined || !m) return 'obyekt_id va hajm hisobi maydonlari kerak';
      const k = hajmKiritma(m.usul, (so.malumot as So).kiritma);
      if (!k) return 'Usul (setka | kesim | qatlam | dastur) va o‘lchovlar kerak';
      m.kiritma = k;
      return { ...bosh, p_obyekt_id: oid, p_document_id: did, p_malumot: m, p_operation_id: op };
    }
    case 'aosr_ijro_hajm_holat_v1': {
      const hid = id(so.hajm_id);
      if (!hid || !['bogla', 'taklif', 'bekor'].includes(String(so.hajm_amal))) return 'Hajm hisobi va amal (bogla | taklif | bekor) kerak';
      return { ...bosh, p_hajm_id: hid, p_amal: so.hajm_amal, p_malumot: oq(so.malumot, HAJM_BOG_KALIT, 1000) ?? {}, p_operation_id: op };
    }
    case 'aosr_ijro_chokish_yoz_v1': {
      const oid = id(so.obyekt_id); const did = ixtiyoriyId(so.document_id); const m = oq(so.malumot, CHOKISH_KALIT, 1000); const a = String(so.chokish_amal);
      if (!oid || did === undefined || !m || !['markalar', 'marka_holat', 'olchov', 'bekor'].includes(a)) return 'obyekt_id va amal (markalar | marka_holat | olchov | bekor) kerak';
      if (a === 'markalar' || a === 'olchov') {
        const r = a === 'markalar' ? qatorlar((so.malumot as So).markalar, MARKA_KALIT, 200, 300) : qatorlar((so.malumot as So).olchovlar, ['marka_id', 'h', 'izoh'], 200, 200);
        if (!r) return a === 'markalar' ? 'Markalar: 1..200' : 'O‘lchovlar: 1..200';
        m[a === 'markalar' ? 'markalar' : 'olchovlar'] = r;
      }
      return { ...bosh, p_obyekt_id: oid, p_document_id: did, p_amal: a, p_malumot: m, p_operation_id: op };
    }
  }
}

/** Migratsiya hali qo'llanmagan (PostgREST PGRST202 — funksiya yo'q) — FUNKSIYA_YOQ. */
export function sifatFunksiyaYoqmi(amal: string, status: number, matn: string): boolean {
  return sifatAmalmi(amal) && status === 404 && /PGRST202/.test(matn);
}

/**
 * Rad etilgan partiya qo'riqchisi (KIRISH_RAD_BLOK, 23514) har qanday ombor chiqimida (M-29 va boshqalar) ko'tariladi.
 * Foydalanuvchiga material nomi va sababli matn qaytadi (o'z kompaniyasi ma'lumoti); xom SQL tafsiloti emas. Boshqa xato - null.
 */
export function kirishRadBlokXabari(matn: string): string | null {
  try {
    const j = JSON.parse(matn) as { code?: unknown; message?: unknown };
    const m = typeof j.message === 'string' ? j.message : '';
    const t = /^KIRISH_RAD_BLOK:\s*(.{1,600})$/s.exec(m);
    if (j.code === '23514' && t) return t[1].trim();
  } catch { /* JSON emas */ }
  return null;
}
