/**
 * O'rganish halqasi — ISHQALANISH SENSORI (mijoz tomoni). HODISA-QATOR YOZILMAYDI: hodisalar xotirada (sahifa, amal, hodisa, kod) bo'yicha
 * SANALADI va partiyalab bitta shlyuz amaliga (`osuvchi_yoz_v1/friksiya_yubor`) yuboriladi; server upsert-increment qiladi (DB: t2_friksiya).
 *
 *  - hodisa: boshlandi / tugadi (kod = vaqt chelagi t0..t4) / tashlandi / xato (kod = xato kodi) / nol_qidiruv (kod = normallashgan qidiruv so'zi).
 *  - Shaxsiy ma'lumot YO'Q: so'z kichik harfga, tinish belgilarisiz, ≤40 belgi; 5+ xonali raqam yoki e-pochta bo'lgan so'z tashlanadi (server ham tekshiradi).
 *  - «odam» sanagich: shu brauzer shu kuni shu kalitni birinchi marta yuborsa 1 (localStorage, kunlik); foydalanuvchi id yuborilmaydi.
 *  - Partiya idempotent: bir `operation_id` bir marta sanaladi; yuborish muvaffaqiyatsiz bo'lsa AYNAN shu partiya qayta yuboriladi.
 *  - Kardinallik: xotirada ≤200 kalit; serverda kompaniya-kun boshiga ≤100 kalit (undan ortig'i «*» ga yig'iladi).
 *  - Barqaror kalit (kurs moduli va Jarvis uchun): `frictionKey(sahifa, amal)` = «sahifa:amal».
 */
import { yangiOperationId } from '../../api/supabase';
import { osuvchiYoz } from '../../api/t2-osuvchi';

export type FriksiyaHodisa = 'boshlandi' | 'tugadi' | 'tashlandi' | 'xato' | 'nol_qidiruv';
type Qator = { s: string; a: string; h: FriksiyaHodisa; k: string; n: number; o: 0 | 1 };

export const frictionKey = (sahifa: string, amal: string): string => `${sahifa}:${amal}`;

/** Qidiruv so'zini maxfiy ma'lumotsiz normallashtiradi; yaroqsiz bo'lsa null. */
export function qidiruvSozi(s: string): string | null {
  const x = s.toLowerCase().replace(/[@:/\\<>"{}]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return x.length < 2 || /\d{5,}/.test(x) ? null : x;
}

export const vaqtChelagi = (ms: number): 't0' | 't1' | 't2' | 't3' | 't4' => (ms < 5_000 ? 't0' : ms < 30_000 ? 't1' : ms < 120_000 ? 't2' : ms < 600_000 ? 't3' : 't4');

const KALIT_CHEGARA = 200;
const PARTIYA_CHEGARA = 60;
type Navbat = { qatorlar: Map<string, Qator>; inflight: { id: string; qatorlar: Qator[] } | null; sending: boolean; failures: number };
const navbatlar = new Map<number | null, Navbat>();
let kompaniya: number | null = null;
let taymer: ReturnType<typeof setInterval> | null = null;

function yuborishTaymeri() {
  if (taymer || typeof setInterval === 'undefined') return;
  const send = () => { for (const kid of navbatlar.keys()) if (kid != null) void friksiyaYubor(kid); };
  taymer = setInterval(send, 120_000);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send(); });
}

const kunKalit = () => `osuvchi.odam.${new Date().toISOString().slice(0, 10)}`;
function birinchiMarta(kalit: string): boolean {
  try {
    const raw = localStorage.getItem(kunKalit());
    const set = new Set<string>(raw ? JSON.parse(raw) as string[] : []);
    if (set.has(kalit)) return false;
    set.add(kalit);
    localStorage.setItem(kunKalit(), JSON.stringify([...set].slice(-300)));
    return true;
  } catch { return true; }
}

/** Joriy kompaniyani belgilaydi (AdminShell/sahifa chaqiradi); o'zgarsa kutayotgan navbat yuboriladi. */
export function friksiyaKontekst(kid: number | null | undefined): void {
  const yangi = kid && kid > 0 ? kid : null;
  if (kompaniya !== yangi && kompaniya) void friksiyaYubor();
  kompaniya = yangi;
  if (yangi != null) navbatlar.delete(null);
  yuborishTaymeri();
}

export function friksiyaYoz(sahifa: string, amal: string, hodisa: FriksiyaHodisa, kod = '', kid = kompaniya): void {
  let k = kod;
  if (hodisa === 'nol_qidiruv') { const q = qidiruvSozi(kod); if (!q) return; k = q; }
  else if (hodisa === 'xato') k = kod.slice(0, 40) || 'NOMALUM';
  else if (hodisa !== 'tugadi') k = '';
  const kalit = [sahifa, amal, hodisa, k].join('\u0001');
  let navbat = navbatlar.get(kid);
  const bor = navbat?.qatorlar.get(kalit);
  if (bor) { bor.n = Math.min(bor.n + 1, 1000); return; }
  const count = [...navbatlar.values()].reduce((n, queue) => n + queue.qatorlar.size + (queue.inflight?.qatorlar.length ?? 0), 0);
  if (count >= KALIT_CHEGARA) return;
  if (!navbat) {
    navbat = { qatorlar: new Map(), inflight: null, sending: false, failures: 0 };
    navbatlar.set(kid, navbat);
  }
  navbat.qatorlar.set(kalit, { s: sahifa, a: amal, h: hodisa, k, n: 1,
    o: hodisa === 'boshlandi' || hodisa === 'tugadi' ? 0 : birinchiMarta(`${kid}:${kalit}`) ? 1 : 0 });
  if (kid != null) yuborishTaymeri();
}

export type Kuzatuv = { tugadi: () => void; tashlandi: () => void; xato: (kod: string) => void; tugagan: () => boolean };

/** Ko'p bosqichli oqimni kuzatadi: boshlandi darhol; keyin aynan BIR yakun (tugadi / tashlandi). `xato` yakun emas — oqim davom etishi mumkin. */
export function friksiyaBoshla(sahifa: string, amal: string, soat: () => number = Date.now, kid = kompaniya): Kuzatuv {
  const t0 = soat();
  let yakun = false;
  friksiyaYoz(sahifa, amal, 'boshlandi', '', kid);
  return {
    tugadi: () => { if (yakun) return; yakun = true; friksiyaYoz(sahifa, amal, 'tugadi', vaqtChelagi(soat() - t0), kid); },
    tashlandi: () => { if (yakun) return; yakun = true; friksiyaYoz(sahifa, amal, 'tashlandi', '', kid); },
    xato: (kod) => friksiyaYoz(sahifa, amal, 'xato', kod, kid),
    tugagan: () => yakun,
  };
}

/** Navbatni partiyalab yuboradi. Muvaffaqiyatsiz bo'lsa — bir xil partiya id bilan keyingi safar qayta (idempotent). */
export async function friksiyaYubor(kid = kompaniya): Promise<boolean> {
  if (kid == null) return false;
  const queue = navbatlar.get(kid);
  if (!queue) return true;
  if (queue.sending) return false;
  if (!queue.inflight) {
    const olinadi = [...queue.qatorlar.entries()].slice(0, PARTIYA_CHEGARA);
    for (const [k] of olinadi) queue.qatorlar.delete(k);
    queue.inflight = { id: yangiOperationId(), qatorlar: olinadi.map(([, q]) => q) };
  }
  queue.sending = true;
  let ok = false;
  try {
    const { id, qatorlar } = queue.inflight;
    ok = !!(await osuvchiYoz({ kompaniyaId: kid, amal: 'friksiya_yubor', operationId: id, yuk: { qatorlar } })).ok;
  } catch { /* Retry the same operation id on the next flush. */ }
  if (ok || ++queue.failures >= 3) { queue.inflight = null; queue.failures = 0; }
  queue.sending = false;
  if (!queue.inflight && !queue.qatorlar.size && navbatlar.get(kid) === queue) navbatlar.delete(kid);
  return ok;
}

/** Faqat testlar uchun. */
export function friksiyaHolat(): { navbat: number; inflight: boolean } {
  const queue = navbatlar.get(kompaniya);
  return { navbat: queue?.qatorlar.size ?? 0, inflight: !!queue?.inflight };
}
export function friksiyaTozala(): void { navbatlar.clear(); kompaniya = null; }
