/**
 * Token (kredit) tizimi — sotiladigan PTO (egasi, 2026-10-02). Model: Obsidian BUSINESS_MODEL "TOKEN TIZIMI".
 * O'qish: /api/sb `token_holat_v1`. Yozish: /api/sb-yoz `token_sarfla_v1` / `token_qaytar_v1` / `tolov_sorov_yarat_v1` (a'zo),
 * `token_toldir_v1` / `demo_manba_belgila_v1` (faqat superadmin — RPC ichida tekshiriladi).
 * Daftar o'zgarmas: har harakat alohida qator, operation_id idempotent, minus balans yo'q.
 *
 * NARX v2 (egasi: "xarajatdan tannarx + superadmin qo'ygan foyda foizi; F2 ≈ 30–100 ming so'm"):
 *   yakuniy_som = clamp((asos_som + ceil(n / birlik) × birlik_som) × (1 + foyda% / 100), min_som, max_som)
 *   token       = ceil(yakuniy_som / token_som)
 * Server (t2_token_hisobla_v2) yakuniy; bu yerdagi `narxHisob` — oldindan ko'rsatish uchun AYNAN o'sha formula.
 */
import { yaxlit2 } from '../lib/hisob-yadro';
import { vaqtliOqish } from './vaqtli-fetch';
import { yangiOperationId, yozAmali, type AktNatija } from './supabase';
import { t } from '../i18n/til';
import { tokenYetmaydiBelgila } from '../lib/token-yetmaydi';
import { balansOzgardi } from '../lib/token/balans-signal';
import { limitTugadiMatni } from './t2-obuna';

export type TokenAmal = 'smeta_import' | 'f2_import' | 'katalog_import' | 'f2_qoralama' | 'f2_hujjat' | 'hujjat' | 'ai_kirish' | 'ai_chiqish';
export type TokenNarx = {
  amal: TokenAmal; nom: string; tur: 'qatiy' | 'yacheyka' | 'ai'; birlik: number;
  asos_som: number; birlik_som: number; min_som: number; max_som: number | null; foyda_foiz: number | null; izoh: string | null; faol: boolean;
  narx?: number; minimum?: number;
};
export type TokenSozlama = { token_som: number; foyda_foiz: number; royxat_bonus_token: number; usd_kurs: number; tolov_rekvizit: string | null };
export type TokenPaket = { kod: string; nom: string; token: number; narx_som: number };
export type NarxTafsilot = {
  amal: string; nom: string; birlik_soni: number; birlik: number; qism: number; asos_som: number; birlik_som: number;
  tannarx_som: number; foyda_foiz: number; min_som: number; max_som: number | null; yakuniy_som: number; token_som: number; token: number;
};
export type TokenHarakat = {
  id: number; miqdor: number; tur: 'oylik' | 'toldirish' | 'bonus' | 'sarf' | 'qaytarish' | 'tuzatish'; amal: string | null;
  birlik_soni: number | null; izoh: string | null; yaratildi: string; kim?: string | null; qaytarilgan?: boolean;
  meta?: { hisob?: NarxTafsilot; hujjat?: string; obyekt?: number | string; yacheyka?: number; sabab?: string; [k: string]: unknown };
};
export type TolovSorov = { id: number; vaqt: string; paket: string | null; token: number; summa_som: number; usul: 'otkazma' | 'payme' | 'click'; holat: 'kutilmoqda' | 'tasdiqlandi' | 'rad' | 'bekor'; sabab: string | null };
export type TokenHolat = {
  balans: number;
  narxlar: TokenNarx[]; harakatlar: TokenHarakat[];
  /** Kompaniya disk holati (limit/ishlatilgan). Obuna va disk narxlari YO'Q (t2_tarif_obuna_yoq_v1). */
  disk?: { kvota: { ishlatilgan: number; limit: number; chegara: number; ortiqcha: boolean; foiz: number | null }; reja: { kod: string; tugaydi: string } | null } | null;
  sozlama: TokenSozlama; paketlar: TokenPaket[]; sorovlar: TolovSorov[];
  superadmin: boolean; demo_obyekt_id: number | null;
};

export async function tokenHolatOl(kompaniyaId: number): Promise<{ ok: true; natija: TokenHolat } | { ok: false; error: string }> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'token_holat_v1', kompaniya_id: kompaniyaId }) });
    const j = await r.json() as { ok: boolean; natija?: TokenHolat; error?: string };
    // Chegara tekshiruvi: pult va narx paneli narxlar (massiv) va sozlama (obyekt) ni to'g'ridan ishlatadi.
    if (j.ok && j.natija && (!Array.isArray(j.natija.narxlar) || !j.natija.sozlama || typeof j.natija.sozlama !== 'object')) return { ok: false, error: 'Noto‘g‘ri javob' };
    if (j.ok && j.natija) { balansOzgardi(kompaniyaId, j.natija.balans); return { ok: true, natija: j.natija }; }
    return { ok: false, error: j.error || 'Token holatini o‘qib bo‘lmadi' };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}



/** Narx hisobi — server `t2_token_hisobla_v2` bilan AYNAN bir xil formula (oldindan ko'rsatish uchun). */
export function narxHisob(n: TokenNarx | undefined, birlikSoni: number, s: Pick<TokenSozlama, 'token_som' | 'foyda_foiz'> | undefined): NarxTafsilot | null {
  if (!n || !s || !n.faol) return null;
  const son = Math.max(0, Number(birlikSoni) || 0);
  const qism = n.tur === 'ai' ? son / n.birlik : Math.ceil(son / n.birlik);
  const tannarx = yaxlit2(n.asos_som + qism * n.birlik_som);
  const foyda = n.foyda_foiz ?? s.foyda_foiz;
  let som = yaxlit2(tannarx * (1 + foyda / 100));
  if (tannarx > 0) som = Math.max(som, n.min_som);
  if (n.max_som != null) som = Math.min(som, n.max_som);
  const token = som <= 0 ? 0 : Math.ceil(som / s.token_som);
  return { amal: n.amal, nom: n.nom, birlik_soni: son, birlik: n.birlik, qism, asos_som: n.asos_som, birlik_som: n.birlik_som,
    tannarx_som: tannarx, foyda_foiz: foyda, min_som: n.min_som, max_som: n.max_som, yakuniy_som: som, token_som: s.token_som, token };
}

export type SarfNatija = AktNatija & { code?: string; sarflandi?: number; balans?: number; kerak?: number; bepul_takror?: boolean; hisob?: NarxTafsilot;
  /** Isbotli kvitansiya (yangi yechim yoki MAVJUD kvitansiya — o'zgarmagan mazmun qayta yechilmaydi) va QQS foizi (yagona manba: server sozlamasi). */
  kvitansiya_id?: number | null; qqs_foiz?: number | string | null;
  /** LIMIT_TUGADI (obuna limiti): qaysi oyna va qachon tiklanadi. */
  tiklanadi?: string | null; oyna?: string | null };

/** Kvitansiya (t2_token_kvitansiya): faqat xesh + narx; payload yo'q. narx_som — QQS siz. */
export type TokenKvitansiya = {
  id: number; amal: string; hujjat: string | null; xesh: string | null; token: number; narx_som: number | null; qqs_foiz: number | null;
  vaqt: string; mening: boolean; holat: 'tolangan' | 'qaytarilgan'; qaytarildi: string | null;
};

export async function tokenKvitansiyalar(p: { kompaniyaId: number; limit?: number; oldin?: number | null }):
  Promise<{ ok: true; qqsFoiz: number | null; kvitansiyalar: TokenKvitansiya[] } | { ok: false; error: string }> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'token_kvitansiya_royxat_v1', kompaniya_id: p.kompaniyaId, ...(p.limit ? { limit: p.limit } : {}), ...(p.oldin ? { oldin: p.oldin } : {}) }) });
    const j = await r.json() as { ok: boolean; natija?: { qqs_foiz: number | null; kvitansiyalar: TokenKvitansiya[] }; error?: string };
    return j.ok && j.natija ? { ok: true, qqsFoiz: j.natija.qqs_foiz ?? null, kvitansiyalar: j.natija.kvitansiyalar ?? [] } : { ok: false, error: j.error || 'Kvitansiyalarni o‘qib bo‘lmadi' };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

/** FAQAT superadmin (RPC ichida tekshiriladi): tizim xatosi isbotlangan kvitansiyani qaytarish. Foydalanuvchi bekor qilishi uchun yo'q. */
export function kvitansiyaQaytar(p: { kvitansiyaId: number; sabab: string; dalilId: string }): Promise<SarfNatija> {
  return yozAmali({ amal: 'token_kvitansiya_qaytar_v1', kvitansiya_id: p.kvitansiyaId, sabab: p.sabab, dalil_id: p.dalilId, operation_id: yangiOperationId() });
}

/** Referal (foydalanuvchi -> foydalanuvchi): o'z taklif kodi, kodni bog'lash, holat. Raqamlar serverda (t2_token_sozlama). */
export type ReferalHolat = { yoqilgan: boolean; kod: string | null; bonus_soni: number; max_token: number | string; oy_limit: number; foiz: number | string };
export function referalKodOl(): Promise<AktNatija & { kod?: string }> { return yozAmali({ amal: 'token_referal_kod_ol_v1' }); }
export function referalBogla(kod: string): Promise<AktNatija & { code?: string; holat?: string }> { return yozAmali({ amal: 'token_referal_bogla_v1', kod }); }
export async function referalHolat(kompaniyaId: number): Promise<{ ok: true; holat: ReferalHolat } | { ok: false; error: string }> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'token_referal_holat_v1', kompaniya_id: kompaniyaId }) });
    const j = await r.json() as { ok: boolean; natija?: ReferalHolat; error?: string };
    return j.ok && j.natija ? { ok: true, holat: j.natija } : { ok: false, error: j.error || 'Referal holatini o‘qib bo‘lmadi' };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

/** Sarf/qaytarishdan keyin yuqori panel balansi darhol yangilanadi (javobdagi qoldiq; tarmoq so'rovisiz). */
function balansniXabarQil<T extends SarfNatija>(kompaniyaId: number | null, r: T): T {
  if (r.ok) balansOzgardi(kompaniyaId, r.balans ?? null);
  return r;
}

export function tokenSarfla(p: { kompaniyaId: number; amal: TokenAmal; birlikSoni?: number; operationId: string; meta?: Record<string, string | number | string[] | number[]> }): Promise<SarfNatija> {
  return yozAmali({ amal: 'token_sarfla_v1', kompaniya_id: p.kompaniyaId, tur_amal: p.amal, birlik_soni: p.birlikSoni ?? 1, operation_id: p.operationId, meta: p.meta ?? {} })
    .then((r) => balansniXabarQil(p.kompaniyaId, r as SarfNatija));
}

export function tokenQaytar(p: { kompaniyaId: number; sarfOperationId: string; sabab: string }): Promise<SarfNatija> {
  return yozAmali({ amal: 'token_qaytar_v1', kompaniya_id: p.kompaniyaId, sarf_operation_id: p.sarfOperationId, operation_id: yangiOperationId(), sabab: p.sabab })
    .then((r) => balansniXabarQil(p.kompaniyaId, r as SarfNatija));
}

/** Billing saga: amal muvaffaqiyatli tugadi (idempotent). */
export function tokenYakunla(p: { kompaniyaId: number; sarfOperationId: string }): Promise<SarfNatija> {
  return yozAmali({ amal: 'token_yakunla_v1', kompaniya_id: p.kompaniyaId, sarf_operation_id: p.sarfOperationId });
}

export function tokenToldir(p: { maqsadKompaniyaId: number; miqdor: number; tur: 'toldirish' | 'bonus' | 'tuzatish'; izoh: string }): Promise<SarfNatija> {
  return yozAmali({ amal: 'token_toldir_v1', maqsad_kompaniya_id: p.maqsadKompaniyaId, miqdor: p.miqdor, tur_harakat: p.tur, izoh: p.izoh, operation_id: yangiOperationId() })
    .then((r) => { if (r.ok) balansOzgardi(p.maqsadKompaniyaId, null); return r as SarfNatija; });
}

export function demoManbaBelgila(obyektId: number | null): Promise<SarfNatija> {
  return yozAmali({ amal: 'demo_manba_belgila_v1', obyekt_id: obyektId });
}

/** Token sotib olish so'rovi (hozir — o'tkazma + superadmin tasdig'i; Payme/Click ulanganda shu so'rov avtomatik tasdiqlanadi). */
export function tolovSorovYarat(p: { kompaniyaId: number; paketKod: string; usul: 'otkazma' | 'payme' | 'click'; tolovMalumot: string; operationId: string }): Promise<SarfNatija & { sorov_id?: number }> {
  return yozAmali({ amal: 'tolov_sorov_yarat_v1', kompaniya_id: p.kompaniyaId, paket_kod: p.paketKod, usul: p.usul, tolov_malumot: p.tolovMalumot, operation_id: p.operationId });
}

export { mazmunXeshi } from './mazmun-xesh';

/** Xatoni foydalanuvchi tiliga. */
export function tokenXato(r: { code?: string; error?: string; xabar?: string; kerak?: number; balans?: number; tiklanadi?: string | null; oyna?: string | null } | null | undefined): string {
  const m = `${r?.code ?? ''} ${r?.error ?? ''}`;
  if (/LIMIT_TUGADI/.test(m)) return limitTugadiMatni(r);
  if (/TOKEN_YETMAYDI/.test(m)) return tokenYetmaydiBelgila(t('Token yetmaydi: bu amalga {k} token kerak, hisobingizda {b} ta. Hisobni to‘ldirib, qayta bosing.', { k: r?.kerak ?? '?', b: r?.balans ?? '?' }));
  if (/SUPERADMIN_KERAK/.test(m)) return 'Bu amal faqat superadmin uchun.';
  if (/IZOH_MAJBURIY/.test(m)) return 'Izoh majburiy (to‘lov raqami yoki sabab).';
  if (/BALANS_MINUS/.test(m)) return 'Tuzatish balansni minusga tushiradi.';
  return r?.xabar || r?.error || 'Amal bajarilmadi.';
}

/**
 * Token bilan bajarish: avval sarf (server — atomik, idempotent), keyin amal; amal xato bersa — sarf qaytariladi.
 * Token yetmasa — amal umuman bajarilmaydi. `meta.xesh` berilsa — aynan shu hujjat qayta yuklanganda pul olinmaydi.
 */
export async function tokenBilan<T>(p: { kompaniyaId: number; amal: TokenAmal; birlikSoni?: number; meta?: Record<string, string | number | string[] | number[]> }, ish: () => Promise<T>):
  Promise<{ ok: true; natija: T; sarflandi: number; balans?: number; bepulTakror?: boolean; hisob?: NarxTafsilot; kvitansiyaId?: number | null; qqsFoiz?: number | string | null } | { ok: false; xabar: string }> {
  void kutilayotganQaytarishlar(); // oldingi muvaffaqiyatsiz qaytarishlar (bo'lsa) — fon rejimida qayta yuboriladi
  const opId = yangiOperationId();
  const s = await tokenSarfla({ ...p, operationId: opId });
  if (!s.ok) return { ok: false, xabar: tokenXato(s) };
  try {
    const natija = await ish();
    // Billing saga: sarf «yakunlandi». Fon rejimida — javob kutilmaydi; yetib bormasa sarf 30 daqiqadan keyin operator
    // navbatida ko'rinadi (u yerda yakunlangan deb belgilanadi), foydalanuvchi ishiga ta'sir qilmaydi.
    if ((s.sarflandi ?? 0) > 0) void tokenYakunla({ kompaniyaId: p.kompaniyaId, sarfOperationId: opId }).catch(() => null);
    return { ok: true, natija, sarflandi: s.sarflandi ?? 0, balans: s.balans, bepulTakror: !!s.bepul_takror, hisob: s.hisob, kvitansiyaId: s.kvitansiya_id ?? null, qqsFoiz: s.qqs_foiz ?? null };
  } catch (e) {
    const sabab = e instanceof Error ? e.message : 'Amal bajarilmadi.';
    if ((s.sarflandi ?? 0) <= 0) return { ok: false, xabar: sabab };
    /* Audit 2026-10-21 (CODE-06): qaytarish natijasi yutilmaydi va «qaytarildi» deb yolg'on aytilmaydi. */
    const q = await tokenQaytarIshonchli({ kompaniyaId: p.kompaniyaId, sarfOperationId: opId, sabab });
    return { ok: false, xabar: q ? `${sabab} — token qaytarildi.`
      : `${sabab} — tokenni hozir qaytarib bo‘lmadi; tizim keyingi amalda avtomatik qayta urinadi. Balansni tekshiring.` };
  }
}

/* ── Ishonchli qaytarish ─────────────────────────────────────────────────────────────────────────────────────────
 * Server t2_token_qaytar_v1 sarf operatsiyasi bo'yicha idempotent — qayta yuborish ikki marta qaytarmaydi.
 * 3 urinishdan keyin ham bo'lmasa — brauzer navbatiga yoziladi va keyingi token amalida qayta yuboriladi.
 * (To'liq server saga — REFUND_PENDING + operator navbati — release rejasi Faza 1 da.) */
const NAVBAT_KALIT = 't2_token_qaytar_navbat_v1';
type KutilayotganQaytarish = { kompaniyaId: number; sarfOperationId: string; sabab: string; vaqt: number };

function navbatOqi(): KutilayotganQaytarish[] {
  try { const v = JSON.parse(localStorage.getItem(NAVBAT_KALIT) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
function navbatYoz(n: KutilayotganQaytarish[]) {
  try { if (n.length) localStorage.setItem(NAVBAT_KALIT, JSON.stringify(n.slice(-50))); else localStorage.removeItem(NAVBAT_KALIT); } catch { /* saqlab bo'lmasa — xabar baribir halol */ }
}

export async function tokenQaytarIshonchli(p: { kompaniyaId: number; sarfOperationId: string; sabab: string }, urinish = 3, kutish = 600): Promise<boolean> {
  for (let i = 0; i < urinish; i++) {
    const r = await tokenQaytar(p).catch(() => null);
    if (r?.ok) return true;
    if (i < urinish - 1) await new Promise((ok) => setTimeout(ok, kutish * (i + 1)));
  }
  const n = navbatOqi().filter((x) => x.sarfOperationId !== p.sarfOperationId);
  n.push({ ...p, vaqt: Date.now() });
  navbatYoz(n);
  return false;
}

let navbatBand = false;
/** Navbatdagi qaytarishlarni qayta yuboradi (idempotent). Qaytarilganlar navbatdan chiqadi. */
export async function kutilayotganQaytarishlar(): Promise<number> {
  if (navbatBand) return 0;
  const n = navbatOqi();
  if (!n.length) return 0;
  navbatBand = true;
  try {
    const qoldi: KutilayotganQaytarish[] = [];
    let qaytdi = 0;
    for (const x of n) {
      const r = await tokenQaytar(x).catch(() => null);
      if (r?.ok) qaytdi++; else qoldi.push(x);
    }
    navbatYoz([...qoldi, ...navbatOqi().filter((y) => !n.some((x) => x.sarfOperationId === y.sarfOperationId))]);
    return qaytdi;
  } finally { navbatBand = false; }
}
