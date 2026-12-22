/**
 * SAHIFA KONTEKSTI SHARTNOMASI (AI-HAR-JOYDA-20261222): yordamchi (Jarvis / QURAI AI) qaysi sahifadan ochilsa, o'sha sahifa
 * NIMANI ko'rsatayotganini avtomatik oladi — har sahifaga alohida yamoq emas, BITTA mexanizm:
 *
 *  1. Umumiy qatlam: har reestr sahifasi (lib/reestr/sahifa.ts SAHIFALAR) uchun yo'l + URL + ish joyidan hosil bo'ladi
 *     (sahifa kaliti, domen, obyekt, hujjat, davr). Hech bir sahifa kodi o'zgarmaydi.
 *  2. Boy profil: eng ko'p ishlatiladigan sahifalar uchun shu fayldagi PROFILLAR — ko'rinadigan ko'rsatkichlar va ularning
 *     MANBASI (mavjud o'qish vositasi + kanonik so'rov). Qiymat YUBORILMAYDI — faqat havola: raqamni server o'quvchisi beradi.
 *  3. Sahifa o'zi qo'shadigan qism (ixtiyoriy): `useSahifaKontekst` — tanlangan qatorlar, ochiq hujjat, qo'shimcha ko'rsatkich.
 *
 * Xavfsizlik: mijoz yuborgani — ISHONCHSIZ havola. Server `sahifaKontekstTekshir` bilan shaklni, so'ng (functions/_shared/jarvis/
 * sahifa-kontekst.ts) kompaniya, sahifa ko'rinishi (menyu bilan bir xil filtr) va vosita ruxsatini tekshiradi. Pul hech qachon
 * shu yerda hisoblanmaydi; manbasi yo'q ko'rsatkich — noma'lum.
 *
 * Boshqa agentlar (suhbat xotirasi) uchun toza interfeys: `sahifaKontekstOl`, `sahifaKontekstObuna`, `sahifaKontekstXulosa`.
 */
import { SAHIFALAR, type Sahifa } from '../reestr/sahifa';
import { jarvisTools, type JarvisToolName } from './tool-registry';

export type SahifaDomen = 'obyekt' | 'smeta' | 'fakt' | 'm29' | 'f2' | 'moliya' | 'rahbar' | 'shartnoma' | 'taminot' | 'ombor' | 'logistika'
  | 'hr' | 'hujjat' | 'nazorat' | 'tomon' | 'sotuv' | 'kompaniya' | 'shaxsiy' | 'platforma';
export const DOMENLAR: readonly SahifaDomen[] = ['obyekt', 'smeta', 'fakt', 'm29', 'f2', 'moliya', 'rahbar', 'shartnoma', 'taminot', 'ombor', 'logistika',
  'hr', 'hujjat', 'nazorat', 'tomon', 'sotuv', 'kompaniya', 'shaxsiy', 'platforma'];
export type HujjatTur = 'f2' | 'f3' | 'm29' | 'aosr' | 'shartnoma' | 'hujjat' | 'zayavka' | 'reys' | 'smeta';
const HUJJAT_TURLARI: readonly HujjatTur[] = ['f2', 'f3', 'm29', 'aosr', 'shartnoma', 'hujjat', 'zayavka', 'reys', 'smeta'];
export type KorsatkichBirlik = 'pul' | 'miqdor' | 'foiz' | 'soni';
const BIRLIKLAR: readonly KorsatkichBirlik[] = ['pul', 'miqdor', 'foiz', 'soni'];
/** Ko'rsatkich manbasi: mavjud o'qish vositasi va uning tahlilchisi qabul qiladigan kanonik so'rov. `null` — manba e'lon qilinmagan (noma'lum). */
export type KorsatkichManba = { vosita: JarvisToolName; sorov: string };
export type Korsatkich = { kalit: string; nom: string; birlik: KorsatkichBirlik; manba: KorsatkichManba | null };
export type SahifaKontekst = {
  schema: 1; kalit: string; yol: string; nom: string; domen: SahifaDomen; kompaniyaId: number;
  obyektId: number | null; hujjat: { tur: HujjatTur; id: number } | null; davr: string | null;
  tanlangan: { tur: string; idlar: number[] } | null; korsatkichlar: Korsatkich[];
};

export const KONTEKST_CHEGARA = { idlar: 20, korsatkich: 8, nom: 80, sorov: 120, kalit: 40 } as const;

/* ---------------- Boy profillar (15+ eng ko'p ishlatiladigan sahifa) ---------------- */
type Profil = { domen: SahifaDomen; hujjat?: { param: string; tur: HujjatTur }; korsatkichlar?: readonly Korsatkich[] };
const k = (kalit: string, nom: string, birlik: KorsatkichBirlik, vosita: JarvisToolName | null, sorov = ''): Korsatkich =>
  ({ kalit, nom, birlik, manba: vosita ? { vosita, sorov } : null });

/** Kanonik so'rovlar `functions/_shared/jarvis/read-tools.ts` tahlilchilari qabul qilishi test bilan tekshiriladi (sahifa-kontekst.test.ts). */
export const PROFILLAR: Readonly<Record<string, Profil>> = {
  dashboard: { domen: 'rahbar', korsatkichlar: [k('shartnoma_svod', 'Shartnoma svodi', 'pul', 'shartnoma_svod', 'Shartnoma svodi'), k('qarz', 'Buyurtmachi qarzi', 'pul', 'tolov_zanjir', 'Buyurtmachi qarzi, to‘lov zanjiri')] },
  holat: { domen: 'smeta', korsatkichlar: [k('smeta_qiymati', 'Smeta qiymati', 'pul', 'estimate_total', 'Smeta qiymati ustama va QQS bilan'), k('farq', 'Smeta va fakt farqi', 'miqdor', 'discrepancy', 'Slichitelniy vedomost')] },
  'smeta-narxlash': { domen: 'smeta', korsatkichlar: [k('narx_osishi', 'Qolgan ish narxi o‘sishi', 'pul', 'narx_dinamika', 'Obyektda qolgan ish qancha qimmatlashadi?')] },
  'smeta-studio': { domen: 'smeta', hujjat: { param: 'smeta', tur: 'smeta' } },
  fakt: { domen: 'fakt', korsatkichlar: [k('farq', 'Smeta va fakt farqi', 'miqdor', 'discrepancy', 'Slichitelniy vedomost')] },
  m29: { domen: 'm29', korsatkichlar: [k('m29_holat', 'M-29 holati', 'miqdor', 'm29_holat', 'M-29 holati')] },
  'f2-tayyorlash': { domen: 'f2', hujjat: { param: 'akt', tur: 'f2' }, korsatkichlar: [k('f2_holat', 'F2 holati', 'pul', 'f2_register', 'F2 reestri holati')] },
  'f2-tarix': { domen: 'f2', hujjat: { param: 'akt', tur: 'f2' }, korsatkichlar: [k('f2_holat', 'F2 holati', 'pul', 'f2_register', 'F2 reestri holati'), k('f3', 'F-3 holati', 'pul', 'forma3_royxat', 'Obyektning F-3 ro‘yxati va holati')] },
  'f2-reestr': { domen: 'f2', korsatkichlar: [k('f2_reestr', 'F2 reestri', 'pul', 'f2_register', 'F2 reestri holati')] },
  nakopitelniy: { domen: 'f2', korsatkichlar: [k('nakopitelniy', 'Nakopitelniy', 'pul', 'cumulative', 'Nakopitelniy {davr}'), k('f3', 'F-3 holati', 'pul', 'forma3_royxat', 'Obyektning F-3 ro‘yxati va holati')] },
  moliya: { domen: 'moliya', korsatkichlar: [k('tolovlar', 'Buyurtmachi to‘lovlari', 'pul', 'zakazchik_tolov', 'Buyurtmachi to‘lovlari holati'), k('qarz', 'Buyurtmachi qarzi', 'pul', 'tolov_zanjir', 'Buyurtmachi qarzi, to‘lov zanjiri')] },
  'shartnoma-liniya': { domen: 'shartnoma', hujjat: { param: 'shartnoma', tur: 'shartnoma' }, korsatkichlar: [k('shartnoma_svod', 'Shartnoma svodi', 'pul', 'shartnoma_svod', 'Shartnoma svodi')] },
  qarzdorlik: { domen: 'moliya', korsatkichlar: [k('qarz', 'Qarzdorlik', 'pul', 'tolov_zanjir', 'Buyurtmachi qarzi, to‘lov zanjiri')] },
  buxgalteriya: { domen: 'moliya', korsatkichlar: [k('pnl', 'Obyekt foyda va zarari', 'pul', 'obyekt_pnl', 'Obyekt foyda va zarari')] },
  logistika: { domen: 'ombor', hujjat: { param: 'zayavka_id', tur: 'zayavka' }, korsatkichlar: [k('qoldiq', 'Markaziy ombor qoldig‘i', 'miqdor', 'warehouse_balance', 'Markaziy ombor qoldig‘i')] },
  xarid: { domen: 'taminot' },
  'yuk-birjasi': { domen: 'logistika', hujjat: { param: 'reys', tur: 'reys' }, korsatkichlar: [k('reys', 'Reys va yuk holati', 'soni', null)] },
  haydovchi: { domen: 'logistika', hujjat: { param: 'reys', tur: 'reys' } },
  hr: { domen: 'hr', korsatkichlar: [k('kadr', 'Xodimlar soni va oylik holati', 'soni', 'kadr_holat', 'Xodimlar soni, oylik holati')] },
  documents: { domen: 'hujjat', hujjat: { param: 'hujjat', tur: 'hujjat' } },
  'hujjat-aylanish': { domen: 'hujjat', hujjat: { param: 'hujjat', tur: 'hujjat' }, korsatkichlar: [k('navbat', 'Tasdiq navbati', 'soni', 'approval_queue', 'Tasdiqlash navbati')] },
  aosr: { domen: 'hujjat', hujjat: { param: 'id', tur: 'aosr' }, korsatkichlar: [k('aosr', 'AOSR holati', 'soni', 'aosr_holat', 'AOSR holati')] },
  kutilmoqda: { domen: 'shaxsiy', korsatkichlar: [k('navbat', 'Tasdiq navbati', 'soni', 'approval_queue', 'Tasdiqlash navbati')] },
  topshiriqlar: { domen: 'shaxsiy', korsatkichlar: [k('topshiriq', 'Ochiq topshiriqlar', 'soni', 'task_list', 'Mening ochiq topshiriqlarim')] },
  nazorat: { domen: 'nazorat' }, 'nazorat/tekshiruv': { domen: 'nazorat' }, 'nazorat/jurnal': { domen: 'nazorat' },
  zakazchik: { domen: 'tomon' }, taqdimlar: { domen: 'tomon' }, murojaatlar: { domen: 'tomon' }, laboratoriya: { domen: 'nazorat' },
  tokenlar: { domen: 'kompaniya', korsatkichlar: [k('token', 'Token balansi', 'soni', 'token_balans', 'Token balansi qancha?')] },
};
/** Eng ko'p ishlatiladigan sahifalar (boy profil, hisobot uchun). */
export const BOY_SAHIFALAR: readonly string[] = ['f2-tayyorlash', 'f2-tarix', 'f2-reestr', 'holat', 'smeta-studio', 'fakt', 'm29', 'nakopitelniy', 'logistika',
  'xarid', 'shartnoma-liniya', 'moliya', 'dashboard', 'hr', 'documents', 'hujjat-aylanish', 'aosr', 'yuk-birjasi'];

const GURUH_DOMEN: Readonly<Record<string, SahifaDomen>> = {
  obyekt: 'obyekt', smeta: 'smeta', fakt: 'fakt', f2: 'f2', moliya: 'moliya', taminot: 'taminot', hujjat: 'hujjat', sotuv: 'sotuv',
  kompaniya: 'kompaniya', shaxsiy: 'shaxsiy', platforma: 'platforma',
};

/* ---------------- Yo'l -> reestr sahifasi ---------------- */
/** Qobiq (/q/a/<x>) yo'lini admin yo'liga aylantiradi; boshqalari o'zgarmaydi. */
export function adminYolga(pathname: string): string {
  return pathname.startsWith('/q/a/') ? '/admin/' + pathname.slice('/q/a/'.length) : pathname;
}
/** Eng uzun mos yo'l (`/admin/nazorat/jurnal` > `/admin/nazorat`); eski yo'llar ham. Topilmasa null. */
export function reestrSahifasi(pathname: string): Sahifa | null {
  const yol = adminYolga(pathname.split(/[?#]/)[0]).replace(/\/+$/, '');
  let eng: { s: Sahifa; n: number } | null = null;
  for (const s of SAHIFALAR) {
    for (const y of [s.yol, ...(s.eskiYollar ?? [])]) {
      if ((yol === y || yol.startsWith(y + '/')) && (!eng || y.length > eng.n)) eng = { s, n: y.length };
    }
  }
  return eng?.s ?? null;
}

const butun = (v: unknown): number | null => {
  if (v == null || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
const DAVR = /^\d{4}-(0[1-9]|1[0-2])$/;
// eslint-disable-next-line no-control-regex
const qisqa = (v: unknown, n: number): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');

/** Manba so'rovidagi `{davr}` o'rinbosari: davr ma'lum bo'lsa qo'yiladi, aks holda olib tashlanadi. */
export function sorovTayyorla(sorov: string, davr: string | null): string {
  return sorov.replace('{davr}', davr ?? '').replace(/\s+/g, ' ').trim();
}

export type UmumiyKirish = { kompaniyaId: number | null; pathname: string; search?: string; obyektId?: number | null };
/** 1-qatlam: reestrdan va URL dan hosil bo'lgan kontekst (har sahifa uchun). Reestrda yo'q sahifa yoki kompaniya yo'q — null. */
export function umumiyKontekst({ kompaniyaId, pathname, search = '', obyektId }: UmumiyKirish): SahifaKontekst | null {
  if (!butun(kompaniyaId)) return null;
  const s = reestrSahifasi(pathname);
  if (!s) return null;
  const p = PROFILLAR[s.kalit];
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const davrXom = q.get('oy') ?? q.get('davr');
  const davr = davrXom && DAVR.test(davrXom) ? davrXom : null;
  const hujjatId = p?.hujjat ? butun(q.get(p.hujjat.param)) : null;
  return {
    schema: 1, kalit: s.kalit, yol: s.yol, nom: s.nom, domen: p?.domen ?? GURUH_DOMEN[s.navGuruh] ?? 'obyekt', kompaniyaId: Number(kompaniyaId),
    obyektId: butun(obyektId) ?? butun(q.get('obyekt')) ?? butun(q.get('obyekt_id')),
    hujjat: p?.hujjat && hujjatId ? { tur: p.hujjat.tur, id: hujjatId } : null,
    davr, tanlangan: null,
    korsatkichlar: (p?.korsatkichlar ?? []).map((x) => ({ ...x, manba: x.manba ? { vosita: x.manba.vosita, sorov: sorovTayyorla(x.manba.sorov, davr) } : null })),
  };
}

/* ---------------- 3-qatlam: sahifaning o'zi qo'shadigan qism ---------------- */
export type SahifaQoshimcha = {
  kalit: string; kompaniyaId: number;
  hujjat?: { tur: HujjatTur; id: number } | null; davr?: string | null;
  tanlangan?: { tur: string; idlar: readonly number[] } | null; korsatkichlar?: readonly Korsatkich[];
};
type Manba = { id: symbol; read: () => SahifaQoshimcha | null };
let manbalar: Manba[] = [];
/** Qobiq oynasidan (iframe) kelgan, tekshirilgan kontekst — faqat Qobiq ota oynasida. */
let tashqi: SahifaKontekst | null = null;
const tinglovchilar = new Set<() => void>();
let versiya = 0;
const bildir = () => { versiya++; for (const f of tinglovchilar) f(); };
export function sahifaKontekstObuna(f: () => void): () => void { tinglovchilar.add(f); return () => { tinglovchilar.delete(f); }; }
export const sahifaKontekstVersiya = (): number => versiya;
/** Sahifa ulanadi; qaytgan funksiya — uzish. Oxirgi ulangan ustun. */
export function sahifaKontekstUla(read: () => SahifaQoshimcha | null): () => void {
  const m: Manba = { id: Symbol('sahifa-kontekst'), read };
  manbalar = [...manbalar, m]; bildir();
  return () => { manbalar = manbalar.filter((x) => x !== m); bildir(); };
}
export function sahifaKontekstYangilandi(): void { bildir(); }
export function tashqiKontekstQoy(k: SahifaKontekst | null): void { tashqi = k; bildir(); }

function birlash(asos: SahifaKontekst, q: SahifaQoshimcha | null): SahifaKontekst {
  if (!q || q.kalit !== asos.kalit || q.kompaniyaId !== asos.kompaniyaId) return asos;
  const qosh = [...(q.korsatkichlar ?? [])].filter((x) => !asos.korsatkichlar.some((y) => y.kalit === x.kalit));
  return {
    ...asos,
    hujjat: q.hujjat === undefined ? asos.hujjat : q.hujjat,
    davr: q.davr === undefined ? asos.davr : q.davr,
    tanlangan: q.tanlangan ? { tur: q.tanlangan.tur, idlar: [...q.tanlangan.idlar] } : asos.tanlangan,
    korsatkichlar: [...asos.korsatkichlar, ...qosh],
  };
}

/**
 * Joriy sahifa konteksti (yordamchi yuborishdan oldin o'qiydi; xotira agenti ham shu funksiyani ishlatadi).
 * Boshqa kompaniyaning sahifa manbasi hech qachon qo'shilmaydi; natija `sahifaKontekstTekshir` dan o'tgan.
 */
export function sahifaKontekstOl(kirish: UmumiyKirish): SahifaKontekst | null {
  const asos = umumiyKontekst(kirish);
  if (!asos) return null;
  let natija = asos;
  if (tashqi && tashqi.kalit === asos.kalit && tashqi.kompaniyaId === asos.kompaniyaId) {
    natija = { ...asos, obyektId: asos.obyektId ?? tashqi.obyektId, hujjat: tashqi.hujjat ?? asos.hujjat, davr: tashqi.davr ?? asos.davr, tanlangan: tashqi.tanlangan,
      korsatkichlar: [...asos.korsatkichlar, ...tashqi.korsatkichlar.filter((x) => !asos.korsatkichlar.some((y) => y.kalit === x.kalit))] };
  }
  for (const m of manbalar) {
    let q: SahifaQoshimcha | null = null;
    try { q = m.read(); } catch { q = null; }
    natija = birlash(natija, q);
  }
  return sahifaKontekstTekshir(natija, asos.kompaniyaId, asos.yol);
}

/* ---------------- Tekshiruv (mijoz va server uchun umumiy) ---------------- */
function korsatkichTekshir(v: unknown): Korsatkich | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const x = v as Record<string, unknown>;
  const kalit = qisqa(x.kalit, KONTEKST_CHEGARA.kalit); const nom = qisqa(x.nom, KONTEKST_CHEGARA.nom);
  if (!/^[a-z0-9_]{1,40}$/.test(kalit) || !nom || !BIRLIKLAR.includes(x.birlik as KorsatkichBirlik)) return null;
  let manba: KorsatkichManba | null = null;
  if (x.manba != null) {
    const m = x.manba as Record<string, unknown>;
    const sorov = qisqa(m?.sorov, KONTEKST_CHEGARA.sorov);
    if (typeof m !== 'object' || typeof m.vosita !== 'string' || !Object.hasOwn(jarvisTools, m.vosita) || sorov.length < 2) return null;
    manba = { vosita: m.vosita as JarvisToolName, sorov };
  }
  return { kalit, nom, birlik: x.birlik as KorsatkichBirlik, manba };
}

/**
 * Ishonchsiz kirish -> toza kontekst yoki null. Kompaniya mos bo'lmasa, sahifa reestrda bo'lmasa yoki yo'l boshqa sahifaga
 * tegishli bo'lsa — butunlay tashlanadi (qisman ishonch yo'q). Ruxsat (sahifa/vosita) bu yerda emas — serverda.
 */
export function sahifaKontekstTekshir(raw: unknown, kompaniyaId: number | null, yol: string): SahifaKontekst | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !butun(kompaniyaId)) return null;
  const x = raw as Record<string, unknown>;
  if (x.schema !== 1 || x.kompaniyaId !== kompaniyaId || typeof x.kalit !== 'string') return null;
  const s = reestrSahifasi(yol);
  if (!s || s.kalit !== x.kalit) return null;
  if (!DOMENLAR.includes(x.domen as SahifaDomen)) return null;
  let hujjat: SahifaKontekst['hujjat'] = null;
  if (x.hujjat != null) {
    const h = x.hujjat as Record<string, unknown>;
    const id = butun(h?.id);
    if (!id || !HUJJAT_TURLARI.includes(h.tur as HujjatTur)) return null;
    hujjat = { tur: h.tur as HujjatTur, id };
  }
  let tanlangan: SahifaKontekst['tanlangan'] = null;
  if (x.tanlangan != null) {
    const tq = x.tanlangan as Record<string, unknown>;
    const tur = qisqa(tq?.tur, 30);
    if (!/^[a-z0-9_]{1,30}$/.test(tur) || !Array.isArray(tq.idlar)) return null;
    const idlar = [...new Set(tq.idlar.map(butun).filter((n): n is number => n != null))].slice(0, KONTEKST_CHEGARA.idlar);
    tanlangan = idlar.length ? { tur, idlar } : null;
  }
  const korsatkichlar = (Array.isArray(x.korsatkichlar) ? x.korsatkichlar : []).map(korsatkichTekshir)
    .filter((y): y is Korsatkich => !!y).filter((y, i, a) => a.findIndex((z) => z.kalit === y.kalit) === i).slice(0, KONTEKST_CHEGARA.korsatkich);
  const davr = typeof x.davr === 'string' && DAVR.test(x.davr) ? x.davr : null;
  return { schema: 1, kalit: s.kalit, yol: s.yol, nom: s.nom, domen: x.domen as SahifaDomen, kompaniyaId: Number(kompaniyaId),
    obyektId: butun(x.obyektId), hujjat, davr, tanlangan, korsatkichlar };
}

/* ---------------- Modelga ixcham blok (token tejash: havola + xulosa) ---------------- */
export function sahifaKontekstXulosa(k: SahifaKontekst): Record<string, unknown> {
  return {
    sahifa: k.nom, kalit: k.kalit, domen: k.domen,
    ...(k.obyektId ? { obyekt_id: k.obyektId } : {}), ...(k.hujjat ? { hujjat: k.hujjat } : {}), ...(k.davr ? { davr: k.davr } : {}),
    ...(k.tanlangan ? { tanlangan: { tur: k.tanlangan.tur, soni: k.tanlangan.idlar.length, idlar: k.tanlangan.idlar } } : {}),
    ...(k.korsatkichlar.length ? { korsatkichlar: k.korsatkichlar.map((x) => ({ kalit: x.kalit, nom: x.nom, birlik: x.birlik, manba: x.manba?.vosita ?? null })) } : {}),
  };
}

/* ---------------- Sahifa turi bo'yicha taklif savollari ---------------- */
export type TaklifTur = 'tushuntir' | 'yetishmaydi' | 'tayyorla' | 'keyingi';
export type SahifaTaklif = { tur: TaklifTur; matn: string; korsatkich?: string };
/** «Shu hujjatni tayyorla» — domen bo'yicha (o'zbek lotin kalit, UI t() bilan tarjima qiladi). Yozuv baribir preview + tasdiq orqali. */
const TAYYORLA: Partial<Record<SahifaDomen, string>> = {
  f2: 'Shu F2 ni tekshirib, tasdiqqa tayyorla', m29: 'M-29 hujjatini tayyorlashga yordam ber', fakt: 'Fakt yozuvini tayyorlashga yordam ber',
  smeta: 'Smeta bo‘yicha hujjat tayyorlashga yordam ber', hujjat: 'Shu hujjatni tayyorlashga yordam ber', shartnoma: 'Shartnoma bo‘yicha hujjat tayyorla',
  moliya: 'To‘lov hujjatini tayyorlashga yordam ber', ombor: 'Ombor hujjatini tayyorlashga yordam ber', taminot: 'Zayavka tayyorlashga yordam ber',
  logistika: 'Reys hujjatlarini tayyorlashga yordam ber', hr: 'Kadr hujjatini tayyorlashga yordam ber', nazorat: 'Tekshiruv hujjatini tayyorlashga yordam ber',
};
/** Taklif matnlari — o'zbek lotin kalitlar (UI: t(matn, {nom})). Ko'rsatkich taklifi `korsatkich` kalitini olib yuradi. */
export function sahifaTakliflari(k: SahifaKontekst | null): SahifaTaklif[] {
  if (!k) return [];
  const out: SahifaTaklif[] = k.korsatkichlar.slice(0, 2).map((x) => ({ tur: 'tushuntir', matn: '«{nom}» qayerdan olingan?', korsatkich: x.kalit }));
  out.push({ tur: 'yetishmaydi', matn: 'Bu yerda nima yetishmaydi?' });
  const tay = TAYYORLA[k.domen];
  if (tay) out.push({ tur: 'tayyorla', matn: tay });
  out.push({ tur: 'keyingi', matn: 'Keyingi qadam nima?' });
  return out;
}

/* ---------------- Qobiq oynasi (iframe) <-> ota ---------------- */
export const SAHIFA_KONTEKST_XABARI = 'qobiq:sahifa-kontekst';
/** Ota oyna xabardan kontekst oladi: faqat o'z origin, to'g'ri tur va tekshiruvdan o'tgan shakl. */
export function xabardanKontekst(data: unknown, origin: string, ownOrigin: string, kompaniyaId: number | null): SahifaKontekst | null {
  if (origin !== ownOrigin || !data || typeof data !== 'object') return null;
  const d = data as { tur?: unknown; ktx?: unknown; yol?: unknown };
  if (d.tur !== SAHIFA_KONTEKST_XABARI || typeof d.yol !== 'string') return null;
  return sahifaKontekstTekshir(d.ktx, kompaniyaId, d.yol);
}
