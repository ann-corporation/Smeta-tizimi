/**
 * EKSPERTIZA RAUNDI — sof mantiq: tashkilot yuborgan izohlar matnini qatorlarga ajratish, holat nomlari va «izohlarga javoblar» shakli.
 * Holat va muddatni BAZA hisoblaydi (t2_hujjat_ekspertiza_*); bu yerda ikkinchi hisoblagich yo'q.
 */
import { BOSH_CHIZIQ, sanaRu } from '../ekran-blank';

export type EkspertizaHolat = 'tayyorlanmoqda' | 'topshirildi' | 'izoh' | 'ijobiy' | 'salbiy' | 'bekor';
export const EKSPERTIZA_HOLAT_NOMI: Record<EkspertizaHolat, string> = {
  tayyorlanmoqda: 'Tayyorlanmoqda', topshirildi: 'Ekspertizada', izoh: 'Izohlarga javob kerak', ijobiy: 'Ijobiy xulosa', salbiy: 'Salbiy xulosa', bekor: 'Bekor qilingan',
};
/** Holatga qarab qaysi muddat yuradi (ro'yxat va kartada yorliq). */
export const MUDDAT_NOMI: Partial<Record<EkspertizaHolat, string>> = { tayyorlanmoqda: 'Topshirish rejasi', topshirildi: 'Ko‘rib chiqish muddati', izoh: 'Javob berish muddati' };

export type IzohQoralama = { raqam: string; bolim: string; matn: string; varaq: string };
export type Ajratilgan = { izohlar: IzohQoralama[]; /** Izoh emas deb tashlangan satrlar — foydalanuvchiga ko'rsatiladi. */ tashlandi: string[] };

const KOP = 300;
const tekis = (s: string) => s.replace(/[\u00a0\t ]+/g, ' ').trim();

/** «лист 5», «л. 12», «варақ 3», «varaq KJ-1» → varaq belgisi (topilmasa bo'sh; foydalanuvchi tahrirlaydi). */
export function varaqniTop(matn: string): string {
  const m = /(?:^|[\s(«"])(?:лист(?:ы|е|а|ах)?|л\.|varaq|варақ)\s*№?\s*((?:[A-ZА-ЯЁ]{1,5}[-–. ]?)?\d{1,4}(?:[.\-–]\d{1,3})?)(?![\d])/iu.exec(matn);
  return m ? m[1].trim() : '';
}

/** Excel/Word jadvalidan nusxa: tab bilan, katak ichida yangi satr bo'lsa qo'shtirnoqda keladi. */
function jadvalQatorlari(matn: string): string[][] {
  const out: string[][] = []; let qator: string[] = []; let k = ''; let ichida = false; let bosh = true;
  for (let i = 0; i < matn.length; i++) {
    const c = matn[i];
    if (ichida) { if (c === '"') { if (matn[i + 1] === '"') { k += '"'; i++; } else ichida = false; } else k += c; continue; }
    if (c === '"' && bosh) { ichida = true; bosh = false; continue; }
    if (c === '\t') { qator.push(k); k = ''; bosh = true; continue; }
    if (c === '\n') { qator.push(k); out.push(qator); qator = []; k = ''; bosh = true; continue; }
    k += c; bosh = false;
  }
  qator.push(k); out.push(qator);
  return out.map((q) => q.map((x) => tekis(x.replace(/\n+/g, ' ')))).filter((q) => q.some(Boolean));
}

const USTUN: ReadonlyArray<readonly [keyof IzohQoralama, RegExp]> = [
  ['matn', /замечани|izoh|matn|содержани/iu], ['bolim', /раздел|марка|bo.?lim|часть/iu], ['varaq', /лист|varaq/iu], ['raqam', /^(№|n|no|#|raqam|№ ?п\/?п)/iu],
];

function jadvaldan(qatorlar: string[][]): Ajratilgan {
  const tashlandi: string[] = [];
  const eni = Math.max(...qatorlar.map((q) => q.length));
  const joy = new Map<keyof IzohQoralama, number>();
  const bosh = qatorlar[0];
  // Sarlavha qatori: kamida «izoh» ustuni nomi bo'lsa va birinchi katak raqam bo'lmasa.
  if (!/^\d/.test(bosh[0] ?? '') && bosh.some((x) => x.length < 60 && USTUN[0][1].test(x))) {
    bosh.forEach((x, i) => { for (const [k, re] of USTUN) if (!joy.has(k) && ![...joy.values()].includes(i) && re.test(x)) { joy.set(k, i); break; } });
    qatorlar = qatorlar.slice(1);
  } else {
    // Sarlavhasiz: eng uzun ustun — izoh matni; birinchi raqamli ustun — raqami; matndan oldingi boshqa ustun — bo'lim, keyingisi — varaq.
    const uz = Array.from({ length: eni }, (_, i) => qatorlar.reduce((s, q) => s + (q[i]?.length ?? 0), 0));
    const m = uz.indexOf(Math.max(...uz)); joy.set('matn', m);
    const r = Array.from({ length: eni }, (_, i) => i).find((i) => i !== m && qatorlar.filter((q) => /^\d{1,3}(\.\d{1,3})*\.?$/.test(q[i] ?? '')).length * 2 > qatorlar.length);
    if (r != null) joy.set('raqam', r);
    const b = Array.from({ length: eni }, (_, i) => i).find((i) => i !== r && i < m && uz[i] > 0); if (b != null) joy.set('bolim', b);
    const v = Array.from({ length: eni }, (_, i) => i).find((i) => i !== r && i > m && uz[i] > 0); if (v != null) joy.set('varaq', v);
  }
  const ol = (q: string[], k: keyof IzohQoralama) => (joy.has(k) ? q[joy.get(k)!] ?? '' : '');
  const izohlar: IzohQoralama[] = []; let bolim = '';
  for (const q of qatorlar) {
    const matn = ol(q, 'matn');
    const toliq = q.filter(Boolean);
    // Birlashtirilgan bo'lim sarlavhasi: qatorda bitta qisqa katak, raqamsiz.
    if (toliq.length === 1 && toliq[0].length <= 80 && !/^\d/.test(toliq[0]) && ol(q, 'matn') !== toliq[0]) { bolim = bolimNomi(toliq[0]); continue; }
    if (matn.length < 2) { tashlandi.push(toliq.join(' · ')); continue; }
    izohlar.push({ raqam: ol(q, 'raqam').replace(/\.$/, '').slice(0, 20), bolim: (ol(q, 'bolim') || bolim).slice(0, 80), matn: matn.slice(0, 4000), varaq: (ol(q, 'varaq') || varaqniTop(matn)).slice(0, 120) });
  }
  return { izohlar, tashlandi };
}

const bolimNomi = (s: string) => tekis(s).replace(/^(раздел|марка|bo[‘'`’]?lim)[\s:№«"]+/iu, '').replace(/[»":.]+$/u, '').trim().slice(0, 80);
/** «Раздел КЖ», «Марка АР», «Bo‘lim: KJ» — kalit so'zdan keyin ko'pi bilan uch so'z (uzun gap — izohning davomi). */
const BOLIM = /^(раздел|марка|bo[‘'`’]?lim)[\s:№«"]+\S{1,40}(?:\s+\S{1,30}){0,2}$/iu;
const BOLIM_KOD = /^(?:[А-ЯЁ]{1,4}\d?|[A-Z]{2,4})\s*[:.]?$/u;
const RAQAMLI = /^\s*(\d{1,3}(?:\.\d{1,3}){0,3})\s*([.)])?\s+(\S[\s\S]*)$/;

/** Keyingi raqam izchilmi: 3 → 4, 3.1 → 3.2 / 4, yoki bo'lim boshidan 1. «25 мм арматура» kabi davom satri izoh bo'lib ketmasin. */
function izchil(oldingi: string | null, yangi: string): boolean {
  const y = yangi.split('.').map(Number);
  if (y.every((x) => x === 1)) return true;
  if (!oldingi) return y[0] === 1 || y.length === 1;
  const o = oldingi.split('.').map(Number);
  for (let i = 0; i < Math.max(o.length, y.length); i++) {
    if (o[i] === undefined) return y[i] === 1;
    if (y[i] === undefined) return false;
    if (y[i] !== o[i]) return y[i] === o[i] + 1 && y.slice(i + 1).every((x) => x === 1);
  }
  return false;
}

/**
 * Ekspertiza xatidagi izohlarni qatorlarga ajratadi: raqamlangan ro'yxat («1. …», «2.3) …»), bo'lim sarlavhalari («Раздел КЖ», «АР:») yoki
 * Excel/Word jadvali. Raqam bo'lmasa — har satr alohida izoh. Ajratilmagani jim tashlanmaydi: `tashlandi` da qaytadi.
 */
export function izohlarniAjrat(xom: string): Ajratilgan {
  const matn = xom.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!matn) return { izohlar: [], tashlandi: [] };
  const natija = matn.includes('\t') ? jadvaldan(jadvalQatorlari(matn)) : royxatdan(matn.split('\n'));
  // Raqami yo'q izohlarga bo'lim ichida navbatdagi bo'sh raqam beriladi.
  const band = new Map<string, Set<string>>();
  for (const x of natija.izohlar) { const s = band.get(x.bolim) ?? new Set<string>(); band.set(x.bolim, s); if (x.raqam) s.add(x.raqam); }
  for (const x of natija.izohlar) { if (x.raqam) continue; const s = band.get(x.bolim)!; let i = 1; while (s.has(String(i))) i++; x.raqam = String(i); s.add(x.raqam); }
  if (natija.izohlar.length > KOP) natija.tashlandi.push(...natija.izohlar.splice(KOP).map((x) => `${x.raqam}. ${x.matn.slice(0, 80)}`));
  return natija;
}

function royxatdan(satrlar: string[]): Ajratilgan {
  const izohlar: IzohQoralama[] = []; const tashlandi: string[] = []; let bolim = ''; let oldingi: string | null = null; let j: IzohQoralama | null = null;
  const raqamli = satrlar.some((s) => { const m = RAQAMLI.exec(s); return !!m && (!!m[2] || m[1].includes('.')); });
  for (const s0 of satrlar) {
    const s = tekis(s0);
    if (!s) continue;
    if (BOLIM.test(s) || BOLIM_KOD.test(s)) { bolim = bolimNomi(s); oldingi = null; j = null; continue; }
    const m = RAQAMLI.exec(s);
    if (raqamli && m && (m[2] || m[1].includes('.')) && izchil(oldingi, m[1])) {
      j = { raqam: m[1], bolim, matn: m[3], varaq: '' }; izohlar.push(j); oldingi = m[1]; continue;
    }
    if (!raqamli) { izohlar.push({ raqam: '', bolim, matn: s.replace(/^[-–—•*]\s+/, ''), varaq: '' }); continue; }
    if (j) j.matn += ' ' + s; else tashlandi.push(s);
  }
  for (const x of izohlar) { x.matn = x.matn.slice(0, 4000); x.varaq = varaqniTop(x.matn); }
  return { izohlar: izohlar.filter((x) => x.matn.length >= 2), tashlandi };
}

/** Saqlashdan oldingi xatolar: qator indeksi → sabab. Takror raqam bir bo'lim ichida mumkin emas. */
export function qoralamaXatolari(izohlar: readonly IzohQoralama[]): Map<number, string> {
  const x = new Map<number, string>(); const bor = new Set<string>();
  izohlar.forEach((i, n) => {
    const kalit = `${i.bolim.trim()}\u0001${i.raqam.trim()}`;
    if (!i.raqam.trim() || i.raqam.trim().length > 20) x.set(n, 'Raqam yozing');
    else if (i.matn.trim().length < 2) x.set(n, 'Izoh matnini yozing');
    else if (bor.has(kalit)) x.set(n, 'Bu raqam takrorlangan');
    bor.add(kalit);
  });
  return x;
}

export type JavobQatori = {
  raqam: string; bolim: string; matn: string; varaq: string | null; javob: string | null; raund: number; holat: 'ochiq' | 'javob' | 'yopildi';
  revizya: { varaq: string; revizya: number } | null;
};
export const JAVOB_BOSHI = ['№', 'Раздел', 'Замечание экспертизы', 'Ответ проектной организации', 'Лист / изменение'];
/** «Ответы на замечания экспертизы» jadvali. Javobsiz izoh yashirilmaydi — chiziq bilan chiqadi. */
export function javobJadvali(izohlar: readonly JavobQatori[], faqatRaund: number | null = null): string[][] {
  return izohlar.filter((x) => faqatRaund == null || x.raund === faqatRaund).map((x) => [
    x.raqam, x.bolim || BOSH_CHIZIQ, x.matn, x.javob || BOSH_CHIZIQ,
    x.revizya ? `${x.revizya.varaq}, изм. ${x.revizya.revizya}` : x.varaq || BOSH_CHIZIQ,
  ]);
}
export function javobBoshliq(e: { nom: string; obyekt_nom: string | null; tashkilot: string; ariza_raqam: string | null; raund: number; topshirildi: string | null }): Array<[string, string]> {
  return [
    ['Объект', e.obyekt_nom || BOSH_CHIZIQ], ['Документация', e.nom], ['Экспертная организация', e.tashkilot], ['Заявка №', e.ariza_raqam || BOSH_CHIZIQ],
    ['Рассмотрение №', `${e.raund || 1}${e.topshirildi ? `, передано ${sanaRu(e.topshirildi)}` : ''}`],
  ];
}
