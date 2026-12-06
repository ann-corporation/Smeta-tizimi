/**
 * NARX-DINAMIKA-F3 — narx indekslari CSV importi (brauzerda tahlil; server baribir `t2_narx_indeks_yoz_v1` da qayta tekshiradi).
 * Ustunlar (sarlavha majburiy, tartib erkin; ajratgich `;` `,` yoki Tab): kat, davr, baza_davr, koef — majburiy;
 * hudud, davr_tur (oy|chorak), manba_tur (rasmiy|ichki|boshqa), manba_matn, hujjat_ref — ixtiyoriy (manba ustunlari bo'lmasa — forma qiymati).
 * davr: YYYY-MM, YYYY-MM-DD, DD.MM.YYYY yoki YYYY-Qn (chorak). koef — nisbat (1,085 = +8,5%), 100 bazali EMAS; o'nlik vergul mumkin.
 * Hech qanday qiymat o'ylab topilmaydi: bo'sh/noto'g'ri maydon — qator xatosi.
 */
import { t } from '../../i18n/til';

export type IndeksManbaTur = 'rasmiy' | 'ichki' | 'boshqa';
export type IndeksQator = {
  kat: string; hudud: string; davr: string; davr_tur: 'oy' | 'chorak'; baza_davr: string; koef: number;
  manba_tur: IndeksManbaTur; manba_matn: string; hujjat_ref: string;
};
export type IndeksXato = { qator: number; maydon: string; xabar: string };
export type IndeksCsvNatija = { qatorlar: IndeksQator[]; xatolar: IndeksXato[] };
export type IndeksCsvSukut = { manba_tur?: IndeksManbaTur; manba_matn?: string; hujjat_ref?: string };

const MANBALAR: readonly string[] = ['rasmiy', 'ichki', 'boshqa'];

/** 'YYYY-MM' | 'YYYY-MM-DD' | 'DD.MM.YYYY' | 'YYYY-Qn' → { davr: 'YYYY-MM-01', tur }. Noto'g'ri — null. */
export function davrOqi(xom: string): { davr: string; tur: 'oy' | 'chorak' } | null {
  const s = xom.trim();
  let y: number, m: number, tur: 'oy' | 'chorak' = 'oy';
  let r: RegExpMatchArray | null;
  if ((r = s.match(/^(\d{4})-[Qq]([1-4])$/))) { y = +r[1]; m = (+r[2] - 1) * 3 + 1; tur = 'chorak'; }
  else if ((r = s.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/))) { y = +r[1]; m = +r[2]; if (r[3] && (+r[3] < 1 || +r[3] > 31)) return null; }
  else if ((r = s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/))) { y = +r[3]; m = +r[2]; if (+r[1] < 1 || +r[1] > 31) return null; }
  else return null;
  if (m < 1 || m > 12 || y < 1990 || y > 2100) return null;
  return { davr: `${y}-${String(m).padStart(2, '0')}-01`, tur };
}

/** Koeffitsient matni → son (o'nlik vergul, bo'shliq); noto'g'ri yoki chegaradan tashqari (0 < k ≤ 100) — null. */
export function koefOqi(xom: string): number | null {
  const s = xom.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n > 0 && n <= 100 ? n : null;
}

function bolish(satr: string, ajr: string): string[] {
  const out: string[] = []; let joriy = ''; let qosh = false;
  for (let i = 0; i < satr.length; i++) {
    const c = satr[i];
    if (c === '"') { if (qosh && satr[i + 1] === '"') { joriy += '"'; i++; } else qosh = !qosh; }
    else if (c === ajr && !qosh) { out.push(joriy); joriy = ''; }
    else joriy += c;
  }
  out.push(joriy);
  return out.map((x) => x.trim());
}

export function indeksCsvTahlil(matn: string, sukut: IndeksCsvSukut = {}): IndeksCsvNatija {
  const satrlar = matn.replace(/^\uFEFF/, '').split(/\r?\n/).filter((x) => x.trim() !== '');
  const xatolar: IndeksXato[] = []; const qatorlar: IndeksQator[] = [];
  if (satrlar.length === 0) return { qatorlar, xatolar: [{ qator: 0, maydon: '', xabar: t('Fayl boʻsh.') }] };
  const ajr = ['\t', ';', ','].map((a) => [a, satrlar[0].split(a).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const sarlavha = bolish(satrlar[0], ajr).map((x) => x.toLowerCase());
  const joy = (n: string) => sarlavha.indexOf(n);
  const majburiy = ['kat', 'davr', 'baza_davr', 'koef'].filter((n) => joy(n) < 0);
  if (majburiy.length) return { qatorlar, xatolar: [{ qator: 1, maydon: majburiy.join(', '), xabar: t('Sarlavhada majburiy ustun yoʻq.') }] };
  if (satrlar.length - 1 > 500) return { qatorlar, xatolar: [{ qator: 0, maydon: '', xabar: t('Bir faylda koʻpi bilan 500 qator.') }] };
  const kal = new Set<string>();
  satrlar.slice(1).forEach((satr, i) => {
    const n = i + 2; const h = bolish(satr, ajr);
    const ol = (nom: string) => (joy(nom) >= 0 ? (h[joy(nom)] ?? '') : '');
    const xato = (maydon: string, xabar: string) => { xatolar.push({ qator: n, maydon, xabar }); };
    const kat = ol('kat').toUpperCase();
    const davr = davrOqi(ol('davr')); const baza = davrOqi(ol('baza_davr')); const koef = koefOqi(ol('koef'));
    const turXom = ol('davr_tur').toLowerCase();
    const mTur = (ol('manba_tur').toLowerCase() || sukut.manba_tur || '') as string;
    const mMatn = ol('manba_matn') || sukut.manba_matn?.trim() || '';
    const ref = ol('hujjat_ref') || sukut.hujjat_ref?.trim() || '';
    let yaxshi = true;
    const x = (maydon: string, xabar: string) => { xato(maydon, xabar); yaxshi = false; };
    if (!kat || kat.length > 40) x('kat', t('Resurs kategoriyasi kerak (masalan МАТ).'));
    if (!davr) x('davr', t('Davr notoʻgʻri (YYYY-MM, YYYY-MM-DD, DD.MM.YYYY yoki YYYY-Q1).'));
    if (!baza) x('baza_davr', t('Baza davr notoʻgʻri.'));
    if (koef == null) x('koef', t('Koeffitsient 0 dan katta va 100 dan oshmagan nisbat boʻlishi kerak (100 bazali emas).'));
    if (turXom && turXom !== 'oy' && turXom !== 'chorak') x('davr_tur', t('davr_tur: oy yoki chorak.'));
    if (!MANBALAR.includes(mTur)) x('manba_tur', t('Manba turi: rasmiy, ichki yoki boshqa.'));
    if (mMatn.length < 3 || mMatn.length > 300) x('manba_matn', t('Manba matni majburiy (3–300 belgi).'));
    if (mTur === 'rasmiy' && !ref) x('hujjat_ref', t('Rasmiy indeks uchun hujjat havolasi majburiy.'));
    if (!yaxshi || !davr || !baza || koef == null) return;
    const tur = (davr.tur === 'chorak' || turXom === 'chorak') ? 'chorak' : 'oy';
    if (tur === 'chorak' && ![1, 4, 7, 10].includes(+davr.davr.slice(5, 7))) return xato('davr', t('Chorak 1, 4, 7 yoki 10-oydan boshlanadi.'));
    const hudud = ol('hudud');
    const kalit = [kat, hudud, baza.davr, davr.davr, tur].join('|');
    if (kal.has(kalit)) return xato('davr', t('Faylda takror qator (bir xil kategoriya/hudud/davr/baza).'));
    kal.add(kalit);
    qatorlar.push({ kat, hudud, davr: davr.davr, davr_tur: tur, baza_davr: baza.davr, koef, manba_tur: mTur as IndeksManbaTur, manba_matn: mMatn, hujjat_ref: ref });
  });
  return { qatorlar: xatolar.length ? [] : qatorlar, xatolar };
}
