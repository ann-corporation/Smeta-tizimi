/**
 * t2-sifat.ts — SIFAT va GEODEZIYA (20270212014200): kirish nazorati jurnali, ijro sxemalari, geodezik hujjatlar.
 * O'qish — /api/sb (sklad_kirish_nazorat_royxat_v1, aosr_ijro_royxat_v1); yozish — /api/sb-yoz (oq ro'yxat: functions/_shared/sifat-yuk.ts).
 * Har javob chegarada tekshiriladi (lib/quruvchi/sifat.ts). Server funksiyasi hali yo'q bo'lsa — `{ ok: false, yoq: true }` (FUNKSIYA_YOQ):
 * UI eski «noma'lum» holatini va sababini ko'rsatadi, yozish tugmalari o'chadi. Fayl baytlari — mavjud kanonik yuklash (R2, hujjatYukla).
 */
import { yangiOperationId } from './supabase';
import { qaytaUrinsaBoladi } from '../lib/qayta-urinish';
import { ijroRoyxatOqi, nazoratRoyxatOqi, type IjroRoyxat, type NazoratRoyxat, type ChetlanishKirish, type NuqtaKirish, type GeodezTur, type NazoratNatija, type SertifikatTuri } from '../lib/quruvchi/sifat';

export type SifatOqish<T> = { ok: true; data: T; tashlandi: number } | { ok: false; yoq: boolean; sabab: string };
export const SIFAT_YOQ_SABAB = 'Kirish nazorati va ijro hujjatlari bu bazada hali yoqilmagan (server yangilanishi kutilmoqda).';

type Oqildi = { ok: true; natija: unknown } | { ok: false; yoq: boolean; sabab: string; code?: string | null };
export async function sbOqish(soro: string, kompaniyaId: number, obyektId: number | null, qoshimcha: Record<string, unknown> = {}): Promise<Oqildi> {
  try {
    const r = await fetch('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro, kompaniya_id: kompaniyaId, ...(obyektId == null ? {} : { obyekt_id: obyektId }), ...qoshimcha }) });
    const j = await r.json().catch(() => null) as { ok?: unknown; code?: unknown; error?: unknown; natija?: unknown } | null;
    if (!j || j.ok !== true) {
      const yoq = j?.code === 'FUNKSIYA_YOQ';
      return { ok: false, yoq, code: typeof j?.code === 'string' ? j.code : null, sabab: yoq ? SIFAT_YOQ_SABAB : typeof j?.error === 'string' ? j.error : 'O‘qib bo‘lmadi' };
    }
    return { ok: true, natija: j.natija };
  } catch (e) { return { ok: false, yoq: false, code: 'NETWORK', sabab: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}
const oqi = (soro: string, kompaniyaId: number, obyektId: number) => sbOqish(soro, kompaniyaId, obyektId);

export async function nazoratRoyxatOl(kompaniyaId: number, obyektId: number): Promise<SifatOqish<NazoratRoyxat>> {
  const r = await oqi('sklad_kirish_nazorat_royxat_v1', kompaniyaId, obyektId);
  if (!r.ok) return r;
  const d = nazoratRoyxatOqi(r.natija);
  return d ? { ok: true, data: { yozuvlar: d.yozuvlar, karantin: d.karantin }, tashlandi: d.tashlandi } : { ok: false, yoq: false, sabab: 'Kirish nazorati javobi kutilgan shaklda emas' };
}

export async function ijroRoyxatOl(kompaniyaId: number, obyektId: number): Promise<SifatOqish<IjroRoyxat>> {
  const r = await oqi('aosr_ijro_royxat_v1', kompaniyaId, obyektId);
  if (!r.ok) return r;
  const d = ijroRoyxatOqi(r.natija);
  return d ? { ok: true, data: { sxemalar: d.sxemalar, geodez: d.geodez }, tashlandi: d.tashlandi } : { ok: false, yoq: false, sabab: 'Ijro hujjatlari javobi kutilgan shaklda emas' };
}

/** Server xato kodlari → odam tili (UI t() bilan ko'rsatadi). Noma'lum kod — server matni. */
export const SIFAT_XATO: Readonly<Record<string, string>> = {
  SERTIFIKAT_MUDDATI_OTGAN: 'Sifat hujjati muddati tekshiruv kunida o‘tgan — «Qabul» qilib bo‘lmaydi.',
  RAD_MIQDOR: 'Rad miqdori 0 dan katta va kirimdan oshmasin',
  SABAB_KERAK: 'Sababini yozing',
  NAZORAT_BOR: 'Bu kirim allaqachon tekshirilgan.',
  KIRIM_TOPILMADI: 'Kirim topilmadi yoki bu obyektga tegishli emas. Omborga yozilgan kirimni tekshirib bo‘lmasa, avval omborda «Berdim → obyekt» qiling.',
  FAYL_BEGONA: 'Fayl boshqa kompaniyaga tegishli.',
  PROTOKOL_BEGONA: 'Laboratoriya protokoli bu obyektga tegishli emas.',
  QATOR_BEGONA: 'Ish bu obyektga tegishli emas.',
  AOSR_BEGONA: 'АОСР bu obyektga tegishli emas.',
  BOG_KERAK: 'Ish yoki АОСР tanlang.',
  ASBOB_MUDDATI_OTGAN: 'Asbob qiyoslash muddati hujjat sanasida amal qilmaydi',
  QIYOSLASH_KERAK: 'Asbob qiyoslash sanasi va muddatini yozing',
  DOPUSK_KERAK: 'Dopusk (mm) yozing',
  RAQAM_BAND: 'Bu raqamli akt shu obyektda allaqachon bor.',
  OBYEKT_DOIRA: 'Siz bu obyektga biriktirilmagansiz. Rahbaringizga ayting.',
  BEGONA_YOZUV: 'Faqat o‘zingiz yozgan hujjatni bekor qila olasiz.',
  JOY_KERAK: 'Joy nomini yozing (masalan: kotlovan, PK 0–PK 5)',
  SANA_NOTOGRI: 'Sana kelajakda bo‘lmasin, oldingi syomka sanasi hozirgisidan oldin bo‘lsin.',
  FAYL_KERAK: 'Boshqa dastur natijasi uchun hisob faylini biriktiring.',
  HISOB_OTMETKA: 'Bitta otmetkasi yozilmagan nuqta bor. Yozing yoki «tashqarida» deb belgilang.',
  HISOB_SHAKL: 'O‘lchamlar to‘liq emas: setka qadami, kesimlar tartibi yoki maydonni tekshiring.',
  HISOB_SON: 'Raqamlardan biri noto‘g‘ri yozilgan.',
  HISOB_QALINLIK: 'Qatlam usti otmetkasi tagidan past chiqdi. Otmetkalarni tekshiring.',
  OLCHOV_YOQ: 'Bu hisobda tanlangan tomon (qazish, to‘kish yoki maydon) hajmi yo‘q.',
  QISM_KOP: 'Qism umumiy hajmdan katta bo‘lmasin.',
  BIRLIK_MOS_EMAS: 'Ish birligi tanlangan o‘lchovga to‘g‘ri kelmaydi (hajm: m³ yoki t, maydon: m²).',
  ZICHLIK_KERAK: 'Tonnaga o‘tkazish uchun zichlikni va uning manbasini yozing.',
  TAKLIF_BOR: 'Bu ish bo‘yicha taklif allaqachon yuborilgan.',
  LOYIHA_SIRTI: 'Loyiha sirtigacha hisoblangan hajm reja: faktga taklif qilinmaydi.',
  KUTAYOTGAN_BOR: 'Shu davrda bu ish bo‘yicha tasdiq kutayotgan boshqa hajm bor. Avval prorab uni hal qilsin, keyin yuboring.',
  FAKTGA_OTGAN: 'Hajm faktga o‘tgan. Avval prorab faktni bekor qilsin.',
  TOPILMADI: 'Yozuv topilmadi yoki bekor qilingan.',
  MARKA_KERAK: 'Marka nomini yozing.',
  MARKA_BAND: 'Bu nomli marka shu obyektda bor.',
  MARKA_BEGONA: 'Marka topilmadi. Ro‘yxatni yangilang.',
  MARKA_YOQOLGAN: 'Yo‘qolgan markaga o‘lchov yozib bo‘lmaydi.',
  MARKA_OLCHANGAN: 'Bu markada o‘lchov bor: o‘chirilmaydi, «yo‘qolgan» deb belgilang.',
  CHEGARA_MANBA: 'Chegara loyihadan olinadi: qaysi varaq yoki hujjatdan ekanini yozing.',
  REPER_KERAK: 'Qaysi reperdan o‘lchanganini yozing.',
  OLCHOV_KERAK: 'Kamida bitta markaning otmetkasini yozing.',
  SANA_BAND: 'Bu kunda o‘lchov sikli bor.',
  PERMISSION_DENIED: 'Bu amal uchun ruxsatingiz yo‘q (hujjat yozish huquqi kerak).',
};

export type SifatYozNatija ={ ok: true; id: number | null; ogoh: string[]; chetda: number | null; qayta: boolean; /** Amalning o'z javobi (hajm hisobi, taklif). */ xom?: Record<string, unknown> } | { ok: false; yoq: boolean; code: string | null; xato: string;
  /** Tarmoq/server/sessiya sababli — keyinroq o'sha operation_id bilan qayta yuborsa bo'ladi. */ vaqtincha?: boolean };

export async function sifatYoz(yuk: Record<string, unknown>): Promise<SifatYozNatija> {
  try {
    const r = await fetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const j = await r.json().catch(() => null) as Record<string, unknown> | null;
    const vaqtincha = r.status === 401 || qaytaUrinsaBoladi(r.status);
    if (!j) return { ok: false, yoq: false, code: null, xato: 'Javob o‘qilmadi', vaqtincha: true };
    const n = j.natija && typeof j.natija === 'object' && !Array.isArray(j.natija) ? (j.natija as Record<string, unknown>) : j;
    if (j.ok !== true || n.ok !== true) {
      const code = typeof n.code === 'string' ? n.code : typeof j.code === 'string' ? j.code : null;
      return { ok: false, yoq: code === 'FUNKSIYA_YOQ', code, vaqtincha, xato: code === 'FUNKSIYA_YOQ' ? SIFAT_YOQ_SABAB : code && SIFAT_XATO[code] ? SIFAT_XATO[code] : typeof n.error === 'string' ? n.error : typeof j.error === 'string' ? j.error : (code ?? 'Saqlanmadi') };
    }
    const id = typeof n.id === 'number' && Number.isSafeInteger(n.id) ? n.id : null;
    const chetda = typeof n.chetda_soni === 'number' ? n.chetda_soni : null;
    return { ok: true, id, ogoh: Array.isArray(n.ogoh) ? n.ogoh.filter((x): x is string => typeof x === 'string') : [], chetda, qayta: n.qayta === true, xom: n };
  } catch (e) { return { ok: false, yoq: false, code: null, vaqtincha: true, xato: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) }; }
}

export type NazoratForma = {
  natija: NazoratNatija; izoh?: string; rad_miqdor?: string; yetkazuvchi_hujjat?: string; yetkazuvchi_hujjat_sana?: string;
  sertifikat_turi?: SertifikatTuri | ''; sertifikat_raqam?: string; sertifikat_sana?: string; sertifikat_bergan?: string; sertifikat_amal_gacha?: string;
  tekshirdi_fio?: string; tekshiruv_sana?: string; lab_namuna?: boolean;
};
const toza = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

export const kirishNazoratYoz = (p: { kompaniyaId: number; obyektId: number; harakatId: number; qatorId?: number | null; documentId?: number | null; protokolId?: number | null; forma: NazoratForma; operationId?: string }) =>
  sifatYoz({ amal: 'sklad_kirish_nazorat_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, harakat_id: p.harakatId, qator_id: p.qatorId ?? null,
    document_id: p.documentId ?? null, protokol_id: p.protokolId ?? null, malumot: toza(p.forma), operation_id: p.operationId ?? yangiOperationId() });

export const kirishNazoratYop = (p: { kompaniyaId: number; nazoratId: number; amal: 'qaytarildi' | 'bekor'; sabab: string }) =>
  sifatYoz({ amal: 'sklad_kirish_nazorat_yop_v1', kompaniya_id: p.kompaniyaId, nazorat_id: p.nazoratId, yop_amal: p.amal, sabab: p.sabab, operation_id: yangiOperationId() });

export const ijroSxemaYoz = (p: { kompaniyaId: number; obyektId: number; aosrId?: number | null; qatorId?: number | null; documentId?: number | null;
  forma: { nom: string; raqam?: string; varaq?: string; sana?: string; chizdi_fio: string; tekshirdi_fio?: string; chetlanishlar: ChetlanishKirish[] }; operationId?: string }) =>
  sifatYoz({ amal: 'aosr_ijro_sxema_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, aosr_id: p.aosrId ?? null, qator_id: p.qatorId ?? null, document_id: p.documentId ?? null,
    malumot: { ...toza({ ...p.forma, chetlanishlar: undefined }), chetlanishlar: p.forma.chetlanishlar }, operation_id: p.operationId ?? yangiOperationId() });

export type GeodezForma = {
  tur: GeodezTur; raqam: string; sana?: string; joy?: string; asbob_nom: string; asbob_raqam?: string; asbob_tekshiruv_sana: string; asbob_amal_gacha: string;
  dopusk_plan_mm?: string; dopusk_balandlik_mm?: string; bajardi_fio: string; izoh?: string; nuqtalar: NuqtaKirish[]; imzochi_rollar: string[];
};
export const geodezYoz = (p: { kompaniyaId: number; obyektId: number; aosrId?: number | null; qatorId?: number | null; documentId?: number | null; forma: GeodezForma; operationId?: string }) =>
  sifatYoz({ amal: 'aosr_ijro_geodez_yoz_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, aosr_id: p.aosrId ?? null, qator_id: p.qatorId ?? null, document_id: p.documentId ?? null,
    malumot: { ...toza({ ...p.forma, nuqtalar: undefined, imzochi_rollar: undefined }), nuqtalar: p.forma.nuqtalar, imzochi_rollar: p.forma.imzochi_rollar }, operation_id: p.operationId ?? yangiOperationId() });

export const ijroBekor = (p: { kompaniyaId: number; tur: 'sxema' | 'geodez'; yozuvId: number; sabab: string }) =>
  sifatYoz({ amal: 'aosr_ijro_bekor_v1', kompaniya_id: p.kompaniyaId, tur: p.tur, yozuv_id: p.yozuvId, sabab: p.sabab, operation_id: yangiOperationId() });
