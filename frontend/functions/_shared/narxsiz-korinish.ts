/**
 * NARXSIZ KO'RINISH — pul huquqi yo'q a'zoga smeta/F-2/ombor QATORLARI hajmi bilan, narxsiz boradi (KUZATUVCHI-1).
 * Asos: `kuzatuvchi` da smeta.read/f2.read bor, narx.read va financial.read yo'q (20270212004905, egasi 2026-12-14), jadval o'qishi esa narxni
 * berardi. Qoida: kompaniyada ikkisidan biri ham bo'lmasa — qator darajasidagi jadvallarda pul ustuni null (null = noma'lum, 0 EMAS); qator summasi
 * ham (summa / hajm = narx), jsonb ichidagi pul ham. Hajm, norma, id, tartib o'zgarmaydi. Pul ustuni bo'yicha filtr/tartib rad (narx taxmin qilinmasin).
 * Jami ko'rsatkichlar (t2_obyekt_jami, t2_akt.hujjat_jami, …) bu yerga kirmaydi. Rol massivi yo'q — faqat sessiyadagi capability lar.
 */
import type { Sess } from './auth';

/** Qator darajasidagi jadvallar. `pul` — nomidan pul ekani bilinmaydigan ustunlar; `json` — ichida pul bo'lishi mumkin bo'lgan jsonb;
 *  `ham` — shu jadvalda narxni o'z ishi uchun ko'radigan capability (omborchi va ta'minotchi kirim narxi): ularga tegilmaydi. */
const OMBOR = ['warehouse.read', 'procurement.read'] as const;
const QATOR_JADVALLARI: Readonly<Record<string, { pul?: readonly string[]; json?: readonly string[]; ham?: readonly string[] }>> = {
  t2_daraxt: {}, t2_qator: {}, t2_qator_holat: {},
  t2_akt_qator: { json: ['raw_snapshot'] }, t2_f2_tafsilot: {}, t2_f2_kat_oy: {},
  t2_sklad_harakat: { ham: OMBOR }, t2_sklad_qoldiq: { ham: OMBOR },
  t2_viborka: { ham: OMBOR }, t2_viborka_holat: { ham: OMBOR }, t2_viborka_qabul: { ham: OMBOR },
  t2_topilmaganlar: { json: ['obyektlar'] }, t2_ish_turi: {},
  /* Birlik/hajmi yo'q, uchala son ham so'mda. */
  t2_qoshimcha_ish: { pul: ['smeta', 'fakt', 'f2_olingan'] },
  t2_shaxsiy_smeta: { json: ['qatorlar'] },
  /* O'zgarish jurnali: `maydon` pul bo'lgan yozuvning eski/yangi qiymati (pastda qator bo'yicha). */
  t2_ozgarish: {},
};
const JURNAL_QIYMAT: Readonly<Record<string, readonly string[]>> = { t2_ozgarish: ['eski', 'yangi'] };

/** Yangi qo'shilgan narx/summa ustuni ham o'zi yopiladi. Istisno: manba/usul belgilari va SONI (f2_summa_yoq, fakt_summa_nomalum, narxsiz_qator). */
const PUL_NOMI = /(^|_)(narx|summa|price|amount)(?!siz)/i;
const PUL_EMAS = /(^|_)narx_(manba|manba_id|usul)$|_(nomalum|yoq|soni)$/i;
export const pulUstunimi = (jadval: string, ustun: string): boolean =>
  !!QATOR_JADVALLARI[jadval]?.pul?.includes(ustun) || (PUL_NOMI.test(ustun) && !PUL_EMAS.test(ustun));

/* jsonb shakli erkin (F-2 import, storno, pereraschet: narx, enteredAmount, kerak, olingan, …) — SON faqat kaliti aniq pulsiz bo'lsa qoladi. */
const JSON_PULSIZ = /hajm|quantity|qty|miqdor|norma|koef|soni$|tartib|daraja|versiya|qator$|^olib$|kod$|raqam$|^uid$|(^|_)ids?$|(Id|Ids|Of)$/i;
const JSON_PUL = /(narx|summa|price|amount)(?!siz|_manba)/i;
const sonmi = (v: unknown) => typeof v === 'number' || (typeof v === 'string' && /^\s*-?\d[\d\s.,]*(so.?m|сум|сўм|uzs)?\s*$/i.test(v));
export function jsonPulsiz(v: unknown, kalit = ''): unknown {
  if (JSON_PUL.test(kalit) && typeof v !== 'boolean') return null;
  if (Array.isArray(v)) return v.map((x) => jsonPulsiz(x, kalit));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, jsonPulsiz(x, k)]));
  return sonmi(v) && !JSON_PULSIZ.test(kalit) ? null : v;
}

/** Shu kompaniyada pul ko'rinadimi. Superadmin va ruxsat xaritasi kelmagan (eski server) sessiya — avvalgidek. */
export const pulKorinadi = (sess: Sess, kompaniyaId: number, ham: readonly string[] = []): boolean =>
  sess.rol === 'superadmin' || !sess.permissionsByCompany
  || ['narx.read', 'financial.read', ...ham].some((p) => !!sess.permissionsByCompany![kompaniyaId]?.includes(p));

const YOPIQ_XATO = 'Narx va summa bo‘yicha saralash yoki filtrlash yopiq: sizda pul ko‘rish huquqi yo‘q.';
export type NarxsizReja =
  | { ok: true; ustunlar: string | undefined; qoll: (qatorlar: unknown[]) => { qatorlar: unknown[]; yopildi: boolean } }
  | { ok: false; status: number; code: string; error: string };

/**
 * O'qish rejasi. `kompaniyalar` — javobda qatori bo'lishi MUMKIN bo'lgan hamma kompaniya; `ota` — bitta aniq ota kompaniyasi (qatorda kompaniya_id yo'q).
 * Hech birida yopiq bo'lmasa — hech narsa o'zgarmaydi. Aralash bo'lsa har qator o'z kompaniyasi bo'yicha; kompaniyasi noma'lum qator — yopiq.
 */
export function narxsizReja(sess: Sess, jadval: string, so: { filtr?: string; tartib?: string; ustunlar?: string }, kompaniyalar: readonly number[], ota: number | null): NarxsizReja {
  const j = Object.prototype.hasOwnProperty.call(QATOR_JADVALLARI, jadval) ? QATOR_JADVALLARI[jadval] : undefined;
  const tegmaydi: NarxsizReja = { ok: true, ustunlar: so.ustunlar, qoll: (qatorlar) => ({ qatorlar, yopildi: false }) };
  if (!j || sess.rol === 'superadmin' || !sess.permissionsByCompany) return tegmaydi;
  const doira = ota != null ? [ota] : kompaniyalar;
  if (doira.length > 0 && doira.every((k) => pulKorinadi(sess, k, j.ham))) return tegmaydi;

  const json = j.json ?? []; const jurnal = JURNAL_QIYMAT[jadval] ?? [];
  const yopiqUstun = (u: string) => pulUstunimi(jadval, u) || json.includes(u) || jurnal.includes(u);
  const yopiqFiltr = (kalit: string) => {
    const [ustun, ich] = kalit.split('->>'); const u = ustun.toLowerCase();
    if (ich === undefined || !json.includes(u)) return yopiqUstun(u);
    return JSON_PUL.test(ich) || !(JSON_PULSIZ.test(ich) || ich === 'source' || ich === 'manba');
  };
  if ((so.filtr || '').split('&').filter(Boolean).some((q) => yopiqFiltr(q.split('=')[0]))
    || (so.tartib || '').split(',').filter(Boolean).some((q) => yopiqUstun(q.split('.')[0].toLowerCase()))) {
    return { ok: false, status: 400, code: 'NARX_YOPIQ', error: YOPIQ_XATO };
  }

  /* Qaror uchun kerakli ustun so'ralmagan bo'lsa — server o'zi o'qiydi va javobdan olib tashlaydi (aks holda boshqa kompaniyadagi o'z narxi ham yopilardi). */
  const soralgan = (so.ustunlar || '').split(',').map((x) => x.trim()).filter(Boolean);
  const hammasi = !soralgan.length || soralgan.includes('*');
  const qoshilgan = hammasi ? [] : [...(ota == null && doira.length > 1 ? ['kompaniya_id'] : []), ...(jurnal.some((u) => soralgan.includes(u)) ? ['maydon'] : [])].filter((u) => !soralgan.includes(u));
  const yagona = doira.length === 1 ? doira[0] : null;

  const qoll = (xom: unknown[]) => {
    let yopildi = false;
    const qatorlar = xom.map((x) => {
      if (!x || typeof x !== 'object') return x;
      const q = { ...(x as Record<string, unknown>) };
      if (!pulKorinadi(sess, yagona ?? Number(q.kompaniya_id), j.ham)) {
        yopildi = true;
        const jurnalYopiq = jurnal.length > 0 && (typeof q.maydon !== 'string' || PUL_NOMI.test(q.maydon));
        for (const u of Object.keys(q)) {
          if (pulUstunimi(jadval, u) || (jurnalYopiq && jurnal.includes(u))) q[u] = null;
          else if (json.includes(u)) q[u] = jsonPulsiz(q[u]);
        }
      }
      for (const u of qoshilgan) delete q[u];
      return q;
    });
    return { qatorlar, yopildi };
  };
  return { ok: true, ustunlar: qoshilgan.length ? [...soralgan, ...qoshilgan].join(',') : so.ustunlar, qoll };
}

/** Qator darajasidagi narxni RPC orqali beradigan o'qishlar: jadvalni yopib, xuddi shu narxni `soro` dan berib qo'ymaslik uchun. */
export const NARXLI_SOROLAR: ReadonlySet<string> = new Set(['f2_exact_qatorlar_v1']);
