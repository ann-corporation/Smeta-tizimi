/**
 * Qobiq darhol chizilishi uchun oxirgi muvaffaqiyatli sessiya/profil (stale-while-revalidate).
 * Bu FAQAT ko'rsatish holati: har o'qish/yozishni server o'zi tekshiradi. Saqlanadigan joy - sessionStorage (shu varaq),
 * kalit foydalanuvchi id bo'yicha. Token, parol, sir saqlanmaydi: maydonlar quyida bittalab sanab olinadi.
 * Tozalanadi: chiqish/kirish, boshqa foydalanuvchi, ilova qulfi, /api/* dan 401/403.
 */
import type { QueryClient } from '@tanstack/react-query';
import type { Men } from './t2-men';
import type { MenPaket } from './men-paket';

const UID_KALIT = 'qurai-men-uid';
const kalit = (uid: number) => 'qurai-men:' + uid;
const QULF_BAYROQ = 'qulf.qulf'; // QulfProvider: ekran qulflangan
/** Seans holatini beradigan yo'llar: shulardan 401/403 = sessiya yaroqsiz. */
const SEANS_YOLI = /^\/api\/(men|sessiya|company\?me=1)(?:$|\?|&)/;
/** Shu so'rovlar kesh (va paketdan olinadigan kalitlar) - huquq o'zgarganda qayta o'qilmaydi. */
const PAKET_KALITLARI = new Set(['men', 'sessiya', 'modullar', 'modullarim', 'tizim-xaritasi-ruxsat']);

type Sessiya = MenPaket['sessiya'] & { foydalanuvchi_id?: number; zaxira_kalit?: boolean; kompaniyalar?: { kompaniya_id: number; rol: string }[] };
export type MenKesh = { v: 1; uid: number; sessiya: Sessiya; men: Men };
export type KeshAmal = { chiqar?: () => void; qayta?: () => void };

/** Shu yuklanishda qobiq keshdan chizilgan bo'lsa - kimniki. */
let chizilganUid: number | null = null;

const xotira = (): Storage | null => { try { return window.sessionStorage; } catch { return null; } };
const qulflangan = () => { try { return localStorage.getItem(QULF_BAYROQ) === '1'; } catch { return false; } };

export function menKeshTozala(): void {
  const s = xotira(); if (!s) return;
  try {
    for (let i = s.length - 1; i >= 0; i--) { const k = s.key(i); if (k && (k === UID_KALIT || k.startsWith('qurai-men:'))) s.removeItem(k); }
  } catch { /* xotira yopiq */ }
}

/** Faqat ko'rsatishga kerak maydonlar (serverdan kelgan ortiqcha maydon saqlanmaydi). */
function tozaNusxa(uid: number, p: MenPaket): MenKesh | null {
  const s = p.sessiya as Sessiya; const m = p.men;
  if (!m || !m.foydalanuvchi || !Array.isArray(m.azoliklar)) return null;
  const f = m.foydalanuvchi;
  return {
    v: 1, uid,
    sessiya: { ok: s.ok, rol: s.rol, platform_role: s.platform_role, email: s.email, yozaOladi: s.yozaOladi, tugaydi: s.tugaydi, zaxira_kalit: s.zaxira_kalit, foydalanuvchi_id: uid,
      kompaniyalar: s.kompaniyalar?.map((k) => ({ kompaniya_id: k.kompaniya_id, rol: k.rol })) },
    men: {
      ok: true, platform_role: m.platform_role, jami: m.jami, onboarding_kerak: m.onboarding_kerak,
      foydalanuvchi: { id: f.id, login: f.login, ism: f.ism, email: f.email, holat: f.holat },
      azoliklar: m.azoliklar.map((a) => ({ azolik_id: a.azolik_id, kompaniya_id: a.kompaniya_id, nom: a.nom, kod: a.kod, rol: a.rol, is_director: a.is_director, holat: a.holat, faol: a.faol, turi: a.turi, stir_holat: a.stir_holat })),
      context_kompaniyalar: m.context_kompaniyalar?.map((k) => ({ kompaniya_id: k.kompaniya_id, nom: k.nom, kod: k.kod, faol: k.faol, membership_role: k.membership_role, effective_role: k.effective_role, is_director: k.is_director, permissions: k.permissions, turi: k.turi })),
    },
  };
}

export function menKeshOl(): MenKesh | null {
  const s = xotira(); if (!s) return null;
  if (qulflangan()) { menKeshTozala(); return null; }
  try {
    const uid = Number(s.getItem(UID_KALIT));
    if (!Number.isSafeInteger(uid) || uid <= 0) return null;
    const k = JSON.parse(s.getItem(kalit(uid)) || 'null') as MenKesh | null;
    const yaroqli = !!k && k.v === 1 && k.uid === uid && k.men?.foydalanuvchi?.id === uid && Array.isArray(k.men.azoliklar)
      && k.sessiya?.ok === true && k.sessiya.foydalanuvchi_id === uid && Number(k.sessiya.tugaydi) > Date.now();
    if (!yaroqli) { menKeshTozala(); return null; }
    return k;
  } catch { menKeshTozala(); return null; }
}

/** Huquq izi: kompaniyalar ro'yxati, rol, ruxsatlar, platforma roli. */
function iz(m: Men): string {
  const k = m.context_kompaniyalar
    ? m.context_kompaniyalar.map((x) => [x.kompaniya_id, x.faol, x.effective_role, x.membership_role, [...(x.permissions ?? [])].sort()])
    : m.azoliklar.map((x) => [x.kompaniya_id, x.faol, x.rol]);
  return JSON.stringify([m.platform_role ?? null, k.sort((a, b) => Number(a[0]) - Number(b[0]))]);
}

/** Yangi paket keldi: keshni yangilaydi; boshqa odam bo'lsa sahifa qayta yuklanadi, huquq o'zgargan bo'lsa eski ma'lumot tashlanadi. */
export function menKeshYoz(p: MenPaket, qc: QueryClient, amal: KeshAmal = {}): void {
  const s = xotira(); if (!s || qulflangan()) return;
  const uid = Number((p.sessiya as Sessiya).foydalanuvchi_id);
  if (!Number.isSafeInteger(uid) || uid <= 0 || p.men?.foydalanuvchi?.id !== uid) return;
  const yangi = tozaNusxa(uid, p); if (!yangi) return;
  const eski = menKeshOl();
  const boshqaOdam = chizilganUid != null && chizilganUid !== uid;
  try { menKeshTozala(); s.setItem(kalit(uid), JSON.stringify(yangi)); s.setItem(UID_KALIT, String(uid)); } catch { /* xotira to'la/yopiq */ }
  if (boshqaOdam) { chizilganUid = null; (amal.qayta ?? (() => window.location.reload()))(); return; }
  if (eski && eski.uid === uid && iz(eski.men) !== iz(yangi.men)) void qc.resetQueries({ predicate: (q) => !PAKET_KALITLARI.has(String(q.queryKey[0])) });
}

/** Keshdagi holatni react-query ga qo'yadi (updatedAt: 0 - darhol fonda qayta tekshiriladi). Faqat /q qobig'i. */
export function menKeshUrugla(qc: QueryClient, yol: string = window.location.pathname): boolean {
  chizilganUid = null;
  if (!/^\/q(\/|$)/.test(yol)) return false;
  const k = menKeshOl(); if (!k) return false;
  qc.setQueryData(['sessiya'], k.sessiya, { updatedAt: 0 });
  qc.setQueryData(['men'], k.men, { updatedAt: 0 });
  chizilganUid = k.uid;
  return true;
}

/** /api/* javoblarini kuzatadi: chiqish/kirish va 401/403 keshni tozalaydi; keshdan chizilgan sessiya yaroqsiz chiqsa - darhol chiqaradi. */
export function menKeshKuzat(amal: KeshAmal = {}): () => void {
  const asl = window.fetch;
  const oralgan: typeof fetch = async (input, init) => {
    const r = await asl.call(window, input, init);
    let u: URL;
    try { u = new URL(input instanceof Request ? input.url : String(input), window.location.origin); } catch { return r; }
    if (u.origin !== window.location.origin || !u.pathname.startsWith('/api/')) return r;
    if (u.pathname === '/api/chiqish' || u.pathname === '/api/kirish') menKeshTozala();
    else if (r.status === 401 || r.status === 403) {
      menKeshTozala();
      if (chizilganUid != null && SEANS_YOLI.test(u.pathname + u.search)) { chizilganUid = null; (amal.chiqar ?? (() => window.location.replace('/')))(); }
    }
    return r;
  };
  window.fetch = oralgan;
  const kirdi = () => { chizilganUid = null; menKeshTozala(); };
  window.addEventListener('qulf:yangila', kirdi);
  return () => { if (window.fetch === oralgan) window.fetch = asl; window.removeEventListener('qulf:yangila', kirdi); };
}
