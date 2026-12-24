/**
 * ISH JURNALLARI (20270222180000) — /api/sb-yoz yozuvchi amallari uchun yuk (RPC parametrlari). SOF funksiya.
 * Actor DOIM sessiyadan; kompaniya a'zoligi va obyekt egaligini sb-yoz (tenant-yozish) tekshiradi; ruxsat (fakt.write), bog'lanishlar egaligi
 * va biznes qoidalarini RPC o'zi tekshiradi. Maydonlar oq ro'yxatdan, matnlar chegaralangan. Pul yo'q.
 */
type Yuk = Record<string, unknown>;
type So = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SANA = /^\d{4}-\d{2}-\d{2}$/;
const id = (v: unknown) => (v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
const KUN_KALIT = ['ob_havo', 'harorat', 'sharoit', 'toxtash', 'toxtash_soat', 'izoh'] as const;
const BOG_KALIT = ['qator_id', 'akt_id', 'lab_id', 'kirim_id', 'manba_kalit'] as const;
export const JURNAL_TUR_KODLARI = ['beton', 'beton_parvarish', 'payvand', 'montaj', 'qoziq', 'antikor'] as const;

export const JURNAL_AMALLAR = {
  aosr_jurnal_kun_yoz_v1: 't2_aosr_jurnal_kun_yoz_v1',
  aosr_jurnal_import_v1: 't2_aosr_jurnal_import_v1',
  aosr_jurnal_yozuv_yoz_v1: 't2_aosr_jurnal_yozuv_yoz_v1',
  aosr_jurnal_yozuv_bekor_v1: 't2_aosr_jurnal_yozuv_bekor_v1',
} as const;
export type JurnalAmal = keyof typeof JURNAL_AMALLAR;
export const jurnalAmalmi = (a: string): a is JurnalAmal => Object.prototype.hasOwnProperty.call(JURNAL_AMALLAR, a);

const obyektMi = (x: unknown): x is So => !!x && typeof x === 'object' && !Array.isArray(x);
/** Oq ro'yxatdagi skalyar maydonlar; matn ≤ n. */
function oq(x: So, kalitlar: readonly string[], n = 2000): Yuk {
  const r: Yuk = {};
  for (const k of kalitlar) {
    const v = x[k];
    if (v === null || typeof v === 'number') r[k] = v;
    else if (typeof v === 'string') r[k] = v.slice(0, n);
  }
  return r;
}

/** Yuk yoki xato matni (400). */
export function jurnalYuk(amal: JurnalAmal, so: So, actorId: number): Yuk | string {
  const kid = id(so.kompaniya_id);
  if (!kid) return 'kompaniya_id noto‘g‘ri';
  if (!Number.isSafeInteger(actorId) || actorId <= 0) return 'Sessiyada foydalanuvchi yo‘q';
  const op = String(so.operation_id ?? '');
  if (!UUID.test(op)) return 'operation_id UUID bo‘lishi shart';
  const bosh: Yuk = { p_actor_id: actorId, p_kompaniya_id: kid, p_operation_id: op };
  const versiya = so.kutilgan_versiya == null ? null : id(so.kutilgan_versiya);
  if (so.kutilgan_versiya != null && versiya == null) return 'Versiya noto‘g‘ri';

  switch (amal) {
    case 'aosr_jurnal_kun_yoz_v1': {
      const oid = id(so.obyekt_id); const sana = String(so.sana ?? '');
      if (!oid || !SANA.test(sana)) return 'obyekt_id va sana kerak';
      if (!obyektMi(so.malumot)) return 'Kun maydonlari kerak';
      return { ...bosh, p_obyekt_id: oid, p_sana: sana, p_kutilgan_versiya: versiya, p_malumot: oq(so.malumot, KUN_KALIT), p_tasdiq: so.tasdiq === true };
    }
    case 'aosr_jurnal_import_v1': {
      const oid = id(so.obyekt_id); const k = so.kunlar;
      if (!oid) return 'obyekt_id kerak';
      if (!Array.isArray(k) || k.length < 1 || k.length > 400 || !k.every(obyektMi)) return 'Kunlar: 1..400';
      return { ...bosh, p_obyekt_id: oid, p_kunlar: (k as So[]).map((x) => ({ ...oq(x, KUN_KALIT), sana: String(x.sana ?? '').slice(0, 10), tasdiq: x.tasdiq === true })) };
    }
    case 'aosr_jurnal_yozuv_yoz_v1': {
      const oid = id(so.obyekt_id); const sana = String(so.sana ?? ''); const tur = String(so.tur ?? '');
      const yid = so.yozuv_id == null ? null : id(so.yozuv_id);
      if (!oid || !SANA.test(sana)) return 'obyekt_id va sana kerak';
      if (!(JURNAL_TUR_KODLARI as readonly string[]).includes(tur)) return 'Jurnal turi noto‘g‘ri';
      if (so.yozuv_id != null && yid == null) return 'Yozuv ID noto‘g‘ri';
      if (!obyektMi(so.qiymatlar)) return 'Yozuv maydonlari kerak';
      const q = so.qiymatlar;
      const kalitlar = Object.keys(q);
      if (!kalitlar.length || kalitlar.length > 40 || !kalitlar.every((x) => /^[a-z_0-9]{1,40}$/.test(x))) return 'Yozuv maydonlari noto‘g‘ri';
      const b = obyektMi(so.boglam) ? oq(so.boglam, BOG_KALIT, 80) : {};
      return { ...bosh, p_obyekt_id: oid, p_yozuv_id: yid, p_kutilgan_versiya: versiya, p_tur: tur, p_sana: sana, p_qiymatlar: oq(q, kalitlar, 500), p_boglam: b };
    }
    case 'aosr_jurnal_yozuv_bekor_v1': {
      const yid = id(so.yozuv_id); const sabab = typeof so.sabab === 'string' ? so.sabab.trim() : '';
      if (!yid || !sabab) return 'Yozuv va sabab kerak';
      return { ...bosh, p_yozuv_id: yid, p_sabab: sabab.slice(0, 500) };
    }
  }
}
