/**
 * Odamning sozlamalari — qurilmadan qurilmaga ergashadi (egasi 20.12: «bir marta kiritish»).
 *
 * Qoidalar (bazaga yengil):
 *  - Boshlang'ich qiymat brauzer xotirasidan — DARHOL (tarmoq kutilmaydi).
 *  - Server qiymati sessiyada BIR marta fonda o'qiladi (sessionStorage belgisi); polling yo'q, har sahifa ochilishida so'rov yo'q.
 *  - Yozish: o'zgarmagan qiymat umuman yozilmaydi; o'zgarishlar 3 soniya yig'iladi (debounce) → har kalitga eng ko'pi bilan BITTA so'rov.
 *  - Ziddiyat: yangisi yutadi (mahalliy vaqt tamg'asi ↔ serverdagi yangilandi). Server yo'q/eski bo'lsa — jimgina faqat mahalliy ishlaydi.
 * Kalit yopiq ro'yxatdan (server va baza ham shunday tekshiradi).
 */
export const SOZLAMA_KALITLAR = ['oxirgi_obyekt', 'narx_hudud', 'royxat_korinish'] as const;
export type SozlamaKalit = (typeof SOZLAMA_KALITLAR)[number];
export type SozlamaQiymat = Record<string, unknown>;
type Yozuv = { q: SozlamaQiymat; t: number; s?: string };

export const SOZLAMA_YANGILANDI = 'qurai-sozlama-yangilandi';
const DEBOUNCE_MS = 3000;
const PREFIKS = 'qurai-sozlama:';

/** royxat_korinish — butun odam uchun (kompaniyasiz); qolganlari ish joyi bo'yicha. */
const doira = (kid: number | null | undefined, kalit: string) => (kalit === 'royxat_korinish' ? null : kid ?? null);
const lokalKalit = (uid: number | null | undefined, kid0: number | null | undefined, kalit: string) => { const kid = doira(kid0, kalit); return `${PREFIKS}${uid ?? 'anon'}:${kid ?? 'g'}:${kalit}`; };
const ser = (q: unknown) => JSON.stringify(q);

function lokalOqi(k: string): Yozuv | null {
  try {
    const x = localStorage.getItem(k);
    if (!x) return null;
    const v = JSON.parse(x) as Partial<Yozuv> | null;
    return v && typeof v === 'object' && v.q && typeof v.q === 'object' && !Array.isArray(v.q) && typeof v.t === 'number' ? { q: v.q, t: v.t, s: typeof v.s === 'string' ? v.s : undefined } : null;
  } catch { return null; }
}
function lokalYoz(k: string, y: Yozuv): void { try { localStorage.setItem(k, JSON.stringify(y)); } catch { /* xotira yopiq */ } }

/** Mahalliy (darhol) qiymat; yo'q bo'lsa null. */
export function sozlamaOl<T extends SozlamaQiymat = SozlamaQiymat>(uid: number | null | undefined, kid: number | null | undefined, kalit: SozlamaKalit): T | null {
  return (lokalOqi(lokalKalit(uid, kid, kalit))?.q as T | undefined) ?? null;
}

/** Joriy kirgan odam (KompaniyaProvider belgilaydi): uid bermaydigan chaqiruvchilar (PTO kontekst) uchun. */
let joriyUid: number | null = null;
export const sozlamaFoydalanuvchi = (uid: number | null | undefined): void => { joriyUid = uid ?? null; };
export const sozlamaJoriyUid = (): number | null => joriyUid;

const kutilmoqda = new Map<string, ReturnType<typeof setTimeout>>();
let fonSozlandi = false;

async function serverga(uid: number | null | undefined, kid: number | null | undefined, kalit: SozlamaKalit, keepalive = false): Promise<void> {
  const lk = lokalKalit(uid, kid, kalit);
  const y = lokalOqi(lk);
  if (!y || ser(y.q) === y.s) return;                 // yangilanmagan — yozilmaydi
  // oxirgi_obyekt kompaniyaga bog'liq; kompaniyasiz (global rejim) — faqat mahalliy.
  if (kalit === 'oxirgi_obyekt' && kid == null) return;
  try {
    const r = await fetch('/api/foydalanuvchi-sozlama', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive,
      body: JSON.stringify({ kalit, kompaniya_id: doira(kid, kalit), qiymat: y.q }),
    });
    if (r.ok) { const j = await r.json().catch(() => null) as { ok?: boolean } | null; if (j?.ok === true) lokalYoz(lk, { ...y, s: ser(y.q) }); }
  } catch { /* tarmoq yo'q — mahalliy qiymat saqlanib turadi, keyingi o'zgarishda qayta uriniladi */ }
}

function fonOrnat(): void {
  if (fonSozlandi || typeof document === 'undefined') return;
  fonSozlandi = true;
  // Sahifa yashirilganda (yopish/almashtirish) kutilayotgan yozuvlar darhol ketadi — yo'qolmasin.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    for (const [kk, tm] of [...kutilmoqda]) { clearTimeout(tm); kutilmoqda.delete(kk); const [uid, kid, kalit] = ajrat(kk); void serverga(uid, kid, kalit, true); }
  });
}
const kutKalit = (uid: number | null | undefined, kid: number | null | undefined, kalit: string) => `${uid ?? ''}|${kid ?? ''}|${kalit}`;
function ajrat(kk: string): [number | null, number | null, SozlamaKalit] {
  const [u, k, kalit] = kk.split('|');
  return [u ? Number(u) : null, k ? Number(k) : null, kalit as SozlamaKalit];
}

/** Yozish: mahalliy darhol; server — debounce bilan, o'zgarmagan qiymat umuman yozilmaydi. */
export function sozlamaYoz(uid: number | null | undefined, kid: number | null | undefined, kalit: SozlamaKalit, qiymat: SozlamaQiymat): void {
  const lk = lokalKalit(uid, kid, kalit);
  const eski = lokalOqi(lk);
  if (eski && ser(eski.q) === ser(qiymat)) return;     // o'zgarmadi — na xotira, na server
  lokalYoz(lk, { q: qiymat, t: Date.now(), s: eski?.s });
  if (uid == null) return;                              // kim ekani noma'lum — serverga yozilmaydi
  fonOrnat();
  const kk = kutKalit(uid, kid, kalit);
  const bor = kutilmoqda.get(kk); if (bor) clearTimeout(bor);
  kutilmoqda.set(kk, setTimeout(() => { kutilmoqda.delete(kk); void serverga(uid, kid, kalit); }, DEBOUNCE_MS));
}

/** Mahalliy qiymatni olib tashlash (serverdagisi tegilmaydi). */
export function sozlamaTozala(uid: number | null | undefined, kid: number | null | undefined, kalit: SozlamaKalit): void {
  try { localStorage.removeItem(lokalKalit(uid, kid, kalit)); } catch { /* xotira yopiq */ }
}

/**
 * Sessiyada BIR marta: server qiymatlarini o'qib, mahalliydan yangisini qabul qiladi; mahalliy yangiroq (yoki serverda yo'q) bo'lsa — bitta yozuv.
 * Hech qachon xato otmaydi. Natija — o'zgargan kalitlar soni (sinov uchun).
 */
export async function sozlamaSinxron(uid: number | null | undefined): Promise<number> {
  if (uid == null || typeof sessionStorage === 'undefined') return 0;
  const belgi = `qurai-sozlama-sinx:${uid}`;
  try { if (sessionStorage.getItem(belgi)) return 0; sessionStorage.setItem(belgi, '1'); } catch { /* sessionStorage yopiq: baribir bir marta ketadi */ }
  let rows: Array<{ kalit: string; kompaniya_id: number | null; qiymat: SozlamaQiymat; yangilandi: string }> = [];
  try {
    const r = await fetch('/api/foydalanuvchi-sozlama');
    if (!r.ok) return 0;                                 // server/migratsiya yo'q — mahalliy ishlayveradi
    const j = await r.json().catch(() => null) as { ok?: boolean; sozlamalar?: typeof rows } | null;
    if (j?.ok !== true || !Array.isArray(j.sozlamalar)) return 0;
    rows = j.sozlamalar;
  } catch { try { sessionStorage.removeItem(belgi); } catch { /* ok */ } return 0; }
  let ozgardi = 0;
  const korilgan = new Set<string>();
  for (const s of rows) {
    if (!(SOZLAMA_KALITLAR as readonly string[]).includes(s.kalit) || !s.qiymat || typeof s.qiymat !== 'object') continue;
    const kalit = s.kalit as SozlamaKalit; const kid = s.kompaniya_id ?? null;
    const lk = lokalKalit(uid, kid, kalit); korilgan.add(lk);
    const m = lokalOqi(lk); const sT = Date.parse(s.yangilandi) || 0;
    if (!m || sT > m.t) {
      if (!m || ser(m.q) !== ser(s.qiymat)) { lokalYoz(lk, { q: s.qiymat, t: sT, s: ser(s.qiymat) }); ozgardi++; window.dispatchEvent(new CustomEvent(SOZLAMA_YANGILANDI, { detail: { kalit, kid } })); }
      else lokalYoz(lk, { ...m, s: ser(m.q) });
    } else if (ser(m.q) !== ser(s.qiymat)) { fonOrnat(); kutilmoqda.set(kutKalit(uid, kid, kalit), setTimeout(() => { kutilmoqda.delete(kutKalit(uid, kid, kalit)); void serverga(uid, kid, kalit); }, DEBOUNCE_MS)); }
    else lokalYoz(lk, { ...m, s: ser(m.q) });
  }
  // Serverda yo'q, lekin shu qurilmada bor sozlamalar (birinchi marta) — bir martalik yozuv.
  try {
    const p = `${PREFIKS}${uid}:`;
    for (let i = 0; i < localStorage.length; i++) {
      const lk = localStorage.key(i); if (!lk || !lk.startsWith(p) || korilgan.has(lk)) continue;
      const [kidS, kalit] = lk.slice(p.length).split(':'); const y = lokalOqi(lk);
      if (!y || y.s || !(SOZLAMA_KALITLAR as readonly string[]).includes(kalit)) continue;
      const kid = kidS === 'g' ? null : Number(kidS);
      fonOrnat(); kutilmoqda.set(kutKalit(uid, kid, kalit), setTimeout(() => { kutilmoqda.delete(kutKalit(uid, kid, kalit)); void serverga(uid, kid, kalit as SozlamaKalit); }, DEBOUNCE_MS));
    }
  } catch { /* ok */ }
  return ozgardi;
}
