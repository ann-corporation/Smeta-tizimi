/**
 * Superadmin pulti — sof hisob (egasi 05.12: «pult tizimning real holatini ikir-chikirigacha ko'rsatsin»).
 * Qoida: noma'lum qiymat NULL — 0 emas. Bitta xarajat noma'lum bo'lsa, sof foyda «noma'lum» bo'ladi va
 * alohida «ma'lum qismi bo'yicha» raqam ko'rsatiladi.
 */
import type { BTolov, BXarajatQator } from '../../../api/t2-boshqaruv';

export type XarajatManba = 'supabase' | 'cloudflare_pages' | 'cloudflare_workers' | 'cloudflare_r2' | 'ai_provayder' | 'claude_obuna' | 'boshqa';
export type Valyuta = 'USD' | 'UZS';
export type XarajatQator = { kalit: string; manba: XarajatManba | string; nom: string; summa: number | null; valyuta: Valyuta; izoh: string; qolda: boolean };

export const MANBA_NOMI: Record<string, string> = {
  ai_provayder: 'AI provayderlari', supabase: 'Supabase (baza)', cloudflare_pages: 'Cloudflare Pages', cloudflare_workers: 'Cloudflare Workers',
  cloudflare_r2: 'Cloudflare R2 (disk)', claude_obuna: 'Claude obunasi', boshqa: 'Boshqa',
};

/** «YYYY-MM» — joriy oy (mahalliy vaqt); siljish — oylar (−1 = o'tgan oy). */
export const oyKaliti = (d: Date = new Date(), siljish = 0) => {
  const x = new Date(d.getFullYear(), d.getMonth() + siljish, 1);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
};

/** Tasdiqlangan to'lovlar (haqiqiy pul tushumi): jami, shu oy va kompaniyalar kesimida. */
export function kirimHisobla(tolovlar: BTolov[] | null, oy: string = oyKaliti()) {
  if (!tolovlar) return null;
  const ok = tolovlar.filter((x) => x.holat === 'tasdiqlandi');
  const shuOy = ok.filter((x) => (x.hal_qilindi ?? x.vaqt).slice(0, 7) === oy);
  const kesim = new Map<number, { kompaniya_id: number; kompaniya: string; som: number; token: number; soni: number }>();
  for (const x of shuOy) {
    const k = kesim.get(x.kompaniya_id) ?? { kompaniya_id: x.kompaniya_id, kompaniya: x.kompaniya, som: 0, token: 0, soni: 0 };
    k.som += Number(x.summa_som) || 0; k.token += Number(x.token) || 0; k.soni += 1;
    kesim.set(x.kompaniya_id, k);
  }
  return {
    jamiSom: ok.reduce((a, x) => a + (Number(x.summa_som) || 0), 0),
    oySom: shuOy.reduce((a, x) => a + (Number(x.summa_som) || 0), 0),
    oyToken: shuOy.reduce((a, x) => a + (Number(x.token) || 0), 0),
    kutilmoqda: tolovlar.filter((x) => x.holat === 'kutilmoqda').length,
    kompaniyalar: [...kesim.values()].sort((a, b) => b.som - a.som),
  };
}

const QOLDA_KERAK: XarajatManba[] = ['cloudflare_pages', 'cloudflare_workers', 'cloudflare_r2', 'claude_obuna'];

/**
 * Shu oy xarajatlari. AI provayder (OpenRouter) — real sarf (AI markazi). Qo'lda kiritilganlar (Platforma #902) o'z
 * manbasining «kiritilmagan» qatorini almashtiradi. Supabase — kiritilmaguncha egasi qarori 04.12: Free ($0).
 * `qolda === null` — xarajat jadvali o'qilmadi: kiritilmagan manbalar NULL bo'lib qoladi.
 */
export function xarajatQatorlari(aiTannarxUsd: number | null, qolda: BXarajatQator[] | null = [], oy: string = oyKaliti()): XarajatQator[] {
  const shuOy = (qolda ?? []).filter((x) => x.oy.slice(0, 7) === oy);
  const bor = new Set(shuOy.map((x) => x.manba));
  const q: XarajatQator[] = [
    { kalit: 'ai', manba: 'ai_provayder', nom: 'AI provayderlari (OpenRouter)', summa: aiTannarxUsd, valyuta: 'USD', izoh: aiTannarxUsd == null ? 'AI markazi o‘qilmadi' : 'AI markazi — real sarf', qolda: false },
  ];
  if (!bor.has('supabase')) q.push({ kalit: 'supabase', manba: 'supabase', nom: 'Supabase (baza)', summa: 0, valyuta: 'USD', izoh: 'Free tarif (egasi qarori 04.12)', qolda: false });
  for (const m of QOLDA_KERAK) if (!bor.has(m)) q.push({ kalit: m, manba: m, nom: MANBA_NOMI[m], summa: null, valyuta: 'USD', izoh: 'qo‘lda kiritilmagan', qolda: false });
  for (const x of shuOy) q.push({ kalit: `q${x.id}`, manba: x.manba, nom: x.nom, summa: x.summa == null ? null : Number(x.summa), valyuta: x.valyuta, izoh: x.izoh ?? '', qolda: true });
  return q;
}

/** Qator so'mda: UZS — o'zi; USD — kurs bilan; noma'lum — null. */
export const qatorSom = (x: Pick<XarajatQator, 'summa' | 'valyuta'>, usdKurs: number | null) =>
  x.summa == null ? null : x.valyuta === 'UZS' ? Math.round(x.summa) : usdKurs == null ? null : Math.round(x.summa * usdKurs);

/** Sof natija (so'mda). kurs yoki biror xarajat noma'lum bo'lsa — sof = null, malumSof — faqat ma'lum qism. */
export function sofHisobla(kirimSom: number | null, xarajat: XarajatQator[], usdKurs: number | null) {
  const kurs = usdKurs != null && Number.isFinite(usdKurs) && usdKurs > 0 ? usdKurs : null;
  const malumUsd = xarajat.filter((x) => x.valyuta === 'USD').reduce((a, x) => a + (x.summa ?? 0), 0);
  const nomalum = xarajat.filter((x) => x.summa == null).map((x) => x.nom);
  const kursKerak = xarajat.some((x) => x.summa != null && x.valyuta === 'USD' && x.summa !== 0);
  const malumChiqimSom = kursKerak && kurs == null ? null : xarajat.reduce((a, x) => a + (qatorSom(x, kurs) ?? 0), 0);
  const chiqimSom = nomalum.length || malumChiqimSom == null ? null : malumChiqimSom;
  const sofSom = kirimSom == null || chiqimSom == null ? null : kirimSom - chiqimSom;
  const malumSofSom = kirimSom == null || malumChiqimSom == null ? null : kirimSom - malumChiqimSom;
  return { malumUsd, nomalum, malumChiqimSom, chiqimSom, sofSom, malumSofSom };
}

export type Tavsiya = { daraja: 'xavf' | 'ogoh' | 'info'; matn: string; p?: Record<string, string | number> };

/**
 * Pult tavsiyalari — qoidaga asoslangan tahlil (LLM emas): mavjud raqamlardan «nima o'zgardi va nega».
 * Har tavsiya raqam bilan; taxmin yo'q. O'tgan oy bilan solishtirish — faqat ikkala oy ham ma'lum bo'lsa.
 */
export function tavsiyalar(k: {
  qolda: BXarajatQator[] | null; oy: string; oldingiOy: string; usdKurs: number | null;
  sof: ReturnType<typeof sofHisobla>; kutilmoqdaTolov: number | null; saga: number | null;
  ai: { oy_sarfi_usd: number; limit_usd: number | null; kompaniyalar: { nom: string | null; narx_usd: number }[]; modellar?: { model: string; narx_usd: number }[] } | null;
  jiddiyXato: number | null;
  hujjat?: ReturnType<typeof hujjatDaromad>;
  disk?: { nom: string; ortiqcha_bayt: number }[] | null;
}): Tavsiya[] {
  const r: Tavsiya[] = [];
  const h = k.hujjat;
  if (h && h.turlar.length && h.jami.token > 0) {
    const eng = h.turlar[0];
    r.push({ daraja: 'info', matn: 'Hujjat daromadining {f}% — «{t}» ({n} ta, {tk} token).', p: { f: eng.ulush, t: AMAL_NOMI[eng.amal ?? ''] ?? eng.amal ?? '—', n: eng.soni, tk: eng.token } });
    const o = h.oylar.find((x) => x.oy === k.oldingiOy);
    if (o && o.token > 0) {
      const f = Math.round(((h.jami.token - o.token) / o.token) * 100);
      if (Math.abs(f) >= 20) r.push({ daraja: f < 0 ? 'ogoh' : 'info', matn: 'Hujjat daromadi o‘tgan oyga nisbatan {f}% (token {a} → {b}).', p: { f: f > 0 ? `+${f}` : f, a: o.token, b: h.jami.token } });
    }
  }
  const ortiq = (k.disk ?? []).filter((x) => x.ortiqcha_bayt > 0);
  if (ortiq.length) r.push({ daraja: 'info', matn: '{n} ta kompaniya bepul disk limitidan oshgan ({k}) — ortiqcha hajm token bilan olinadi.', p: { n: ortiq.length, k: ortiq.slice(0, 3).map((x) => x.nom).join(', ') } });
  if (k.sof.sofSom != null && k.sof.sofSom < 0) r.push({ daraja: 'xavf', matn: 'Shu oy zarar: {s} so‘m — xarajat kirimdan ko‘p.', p: { s: Math.abs(k.sof.sofSom).toLocaleString('ru-RU') } });
  if (k.jiddiyXato) r.push({ daraja: 'xavf', matn: '{n} ta jiddiy xato ochiq — «Funksiyalar va tizim» bo‘limida ko‘ring.', p: { n: k.jiddiyXato } });
  // Qo'lda kiritilgan xarajatlar: o'tgan oyga nisbatan o'sish (bir xil manba+nom+valyuta, ikkala summa ham ma'lum).
  if (k.qolda) {
    const kal = (x: BXarajatQator) => `${x.manba}|${x.nom}|${x.valyuta}`;
    const oldin = new Map(k.qolda.filter((x) => x.oy.slice(0, 7) === k.oldingiOy && x.summa != null).map((x) => [kal(x), Number(x.summa)]));
    for (const x of k.qolda.filter((y) => y.oy.slice(0, 7) === k.oy && y.summa != null)) {
      const a = oldin.get(kal(x)); const b = Number(x.summa);
      if (a == null) continue;
      if (a === 0 ? b > 0 : (b - a) / a >= 0.2) {
        const birlik = x.valyuta === 'USD' ? '$' : ' so‘m';
        r.push({ daraja: 'ogoh', matn: '{nom} xarajati {a}{u} → {b}{u} ga oshdi{f}.{izoh}', p: { nom: x.nom, a, b, u: birlik, f: a > 0 ? ` (+${Math.round(((b - a) / a) * 100)}%)` : '', izoh: x.izoh ? ` Izoh: ${x.izoh}` : '' } });
      }
    }
  }
  if (k.ai) {
    const { oy_sarfi_usd: s, limit_usd: l } = k.ai;
    if (l != null && l > 0 && s / l >= 0.8) r.push({ daraja: s >= l ? 'xavf' : 'ogoh', matn: 'AI sarfi limitning {f}% iga yetdi (${s} / ${l}).', p: { f: Math.round((s / l) * 100), s: s.toFixed(2), l: l.toFixed(2) } });
    const eng = [...k.ai.kompaniyalar].sort((a, b) => b.narx_usd - a.narx_usd)[0];
    if (eng && s > 0 && eng.narx_usd / s >= 0.5) r.push({ daraja: 'info', matn: 'AI sarfining {f}% — «{k}» kompaniyasida (${u}).', p: { f: Math.round((eng.narx_usd / s) * 100), k: eng.nom ?? 'Platforma', u: eng.narx_usd.toFixed(2) } });
    const model = [...(k.ai.modellar ?? [])].sort((a, b) => b.narx_usd - a.narx_usd)[0];
    if (model && s > 0 && model.narx_usd / s >= 0.5) r.push({ daraja: 'info', matn: 'AI sarfining {f}% — {m} modeli. Arzonroq model shu ishni qila olsa, AI markazida almashtiring.', p: { f: Math.round((model.narx_usd / s) * 100), m: model.model } });
  }
  if (k.sof.nomalum.length) r.push({ daraja: 'ogoh', matn: '{n} ta xarajat kiritilmagan ({r}) — sof foyda aniq emas. Pastdagi «Xarajat qo‘shish» orqali kiriting.', p: { n: k.sof.nomalum.length, r: k.sof.nomalum.join(', ') } });
  if (k.kutilmoqdaTolov) r.push({ daraja: 'info', matn: '{n} ta to‘lov tasdiqni kutmoqda — «To‘lovlar» bo‘limi.', p: { n: k.kutilmoqdaTolov } });
  if (k.saga) r.push({ daraja: 'ogoh', matn: '{n} ta token sarfi natijasiz qolgan — «Token hisobi» bo‘limida qaytaring yoki yakunlang.', p: { n: k.saga } });
  return r;
}

/** Token daftaridagi amal kodlari → odam tilidagi nom (Boshqaruv paneli bilan umumiy). */
export const AMAL_NOMI: Record<string, string> = { smeta_import: 'Smeta import', f2_import: 'F2 import', katalog_import: 'Katalog import', f2_qoralama: 'F2 qoralama', f2_hujjat: 'F2 hujjati', hujjat: 'Hujjat', ai_kirish: 'AI kiruvchi', ai_chiqish: 'AI chiquvchi' };

type HDQ = { oy: string; kompaniya_id: number; kompaniya: string; amal: string | null; soni: number; token: number };
type Yigindi = { soni: number; token: number };
const yig = <K,>(q: HDQ[], kalit: (x: HDQ) => K) => {
  const m = new Map<K, Yigindi>();
  for (const x of q) { const k = kalit(x); const a = m.get(k) ?? { soni: 0, token: 0 }; a.soni += Number(x.soni) || 0; a.token += Number(x.token) || 0; m.set(k, a); }
  return m;
};

/**
 * Hujjat daromadi (egasi 05.12: asosiy daromad — hujjat yasash): tanlangan oy bo'yicha tur va kompaniya kesimi, ulush,
 * hamda oylar dinamikasi. so'm = token × 1 token narxi; narx noma'lum bo'lsa — null.
 */
export function hujjatDaromad(qatorlar: HDQ[] | null, oy: string, tokenSom: number | null) {
  if (!qatorlar) return null;
  const shuOy = qatorlar.filter((x) => x.oy.slice(0, 7) === oy);
  const jami = shuOy.reduce((a, x) => ({ soni: a.soni + (Number(x.soni) || 0), token: a.token + (Number(x.token) || 0) }), { soni: 0, token: 0 });
  const som = (t: number) => (tokenSom == null ? null : Math.round(t * tokenSom));
  const ulush = (t: number) => (jami.token > 0 ? Math.round((t / jami.token) * 100) : 0);
  const turlar = [...yig(shuOy, (x) => x.amal ?? '').entries()].map(([amal, v]) => ({ amal: amal || null, ...v, som: som(v.token), ulush: ulush(v.token) })).sort((a, b) => b.token - a.token);
  const kompaniyalar = [...yig(shuOy, (x) => x.kompaniya_id).entries()].map(([kid, v]) => ({ kompaniya_id: kid, kompaniya: shuOy.find((x) => x.kompaniya_id === kid)!.kompaniya, ...v, som: som(v.token), ulush: ulush(v.token) })).sort((a, b) => b.token - a.token);
  const oylar = [...yig(qatorlar, (x) => x.oy.slice(0, 7)).entries()].map(([o, v]) => ({ oy: o, ...v, som: som(v.token) })).sort((a, b) => a.oy.localeCompare(b.oy));
  return { jami: { ...jami, som: som(jami.token) }, turlar, kompaniyalar, oylar };
}
