/**
 * Maxsus menyu ulanmagan joylar uchun bandlar: ekranda turgan narsaning O‘ZIDAN olinadi.
 * Amal = o‘sha qatordagi tugma yoki havolaning o‘zini bosish (`el.click()`): handler ham, ruxsat sharti ham o‘shaniki —
 * ko‘rinmagan yoki o‘chiq tugma menyuga tushmaydi, menyu yangi imkoniyat qo‘shmaydi.
 */
import { createElement } from 'react';
import { ArrowLeft, Copy, ExternalLink, RotateCw } from 'lucide-react';
import { t } from '../../i18n/til';
import { havolaBandlari, nusxaBandi, type Band } from './KontekstMenyu';
import { menyuQoshimcha } from './menyu-qoshimcha';

/** O‘zi ro‘yxat bandi ekanini bildiradigan elementlar. */
const BAND = 'tr, li, [role="row"], [data-kqator], article';
/** Karta ko‘rinishidagi bandlar (ichida jadval/ro‘yxat bo‘lmasa). */
const KARTA = '.dz-karta, .karta, .fz-card';
const AMAL = 'button, a[href], [role="button"], [role="tab"], summary, input[type="checkbox"], input[type="radio"]';
/** Ichida shundan ko‘p amal bo‘lgan quti — band emas, bo‘lim. */
const KOP = 8;

const XAVFLI = /ochir|bekor|uzish|uzib|\brad\b|rad etish|rad qil|olib tashla|tozala|chiqarib tashla|savatga|toxtat|bloklash|storno|arxiv|ўчир|бекор|узиш|олиб ташла|удал|отмен|отклон|отвяз|разорв|сторно|архив|заблок|останов|delete|remove|cancel|reject|unlink|revoke|archive|void/i;
const ZARARSIZ = /qayta urin|qayta yukla|повторить|retry/i;
const EKSPORT = /eksport|export|экспорт|xlsx|excel|\bcsv\b|yuklab olish|скачать|download/i;

const tekis = (s: string | null | undefined): string => (s ?? '').replace(/\s+/g, ' ').trim();
const apostrofsiz = (s: string): string => s.replace(/[‘’'ʻʼ`]/g, '');
const harfli = (s: string): boolean => /\p{L}/u.test(s);
const qisqa = (s: string): string => (s.length > 60 ? s.slice(0, 57) + '…' : s);
const matni = (el: Element): string => tekis((el as HTMLElement).innerText ?? el.textContent);

function korinadi(el: Element): boolean {
  if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.display === 'none' || s.visibility === 'hidden') return false;
  }
  return true;
}
const ochiqTugma = (el: Element): boolean => !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true' && korinadi(el);

/** Ichida bir necha qator matni bor tugma — amal emas, ro'yxat kartasi: bosilsa ochiladi. */
const kartaTugma = (el: Element): boolean => el.matches('button, a[href], [role="button"]') && !!el.querySelector(':scope > div');

function yorliq(el: Element): string {
  if (kartaTugma(el)) return t('Ochish');
  if (el instanceof HTMLInputElement) return el.checked ? t('Tanlovdan chiqarish') : t('Tanlash');
  const ichki = matni(el);
  if (harfli(ichki) && ichki.length <= 60) return ichki;
  const nom = tekis(el.getAttribute('aria-label')) || tekis(el.getAttribute('title'));
  if (harfli(nom)) return qisqa(nom);
  /* Raqamli havola/tugma (akt №, pozitsiya) — nomi o'zi; faqat belgi (ikonka) bo'lsa tashlanadi. */
  return /[\p{L}\p{N}]/u.test(ichki) ? (ichki.length <= 60 ? `${t('Ochish')}: ${ichki}` : t('Ochish')) : '';
}

/** Tugmaning o‘zi so‘raydi (`data-sorovli`) — ikki marta so‘ralmaydi; so‘ramasa menyu avval so‘raydi. */
function tugmaBandi(el: HTMLElement): Band | null {
  const nom = yorliq(el);
  if (!nom) return null;
  const tekshir = apostrofsiz(`${nom} ${el.getAttribute('aria-label') ?? ''}`);
  const xavfli = !kartaTugma(el) && !(el instanceof HTMLInputElement) && !(el instanceof HTMLAnchorElement) && !ZARARSIZ.test(tekshir)
    && (XAVFLI.test(tekshir) || /(^|\s)(text-danger|fz-btn--danger)(\s|$)/.test(el.getAttribute('class') ?? ''));
  return {
    nom,
    xavfli,
    tasdiq: xavfli && !el.hasAttribute('data-sorovli') ? t('«{nom}» bajarilsinmi?', { nom }) : undefined,
    bos: () => el.click(),
  };
}

const amallari = (quti: Element): HTMLElement[] => [...(quti.matches(AMAL) ? [quti as HTMLElement] : []), ...quti.querySelectorAll<HTMLElement>(AMAL)].filter(ochiqTugma);

/** Kursor ostidagi «narsa»: qator, ro‘yxat bandi yoki karta. Topilmasa null. */
export function bandElementi(nishon: Element, ildiz: Element): HTMLElement | null {
  /* Katakli to‘r (shaxmatka): bitta katak — bitta narsa, butun qavat emas. */
  const katakcha = nishon.closest<HTMLElement>('[role="gridcell"]');
  if (katakcha && ildiz.contains(katakcha)) return katakcha;
  const qator = nishon.closest<HTMLElement>(BAND);
  if (qator && ildiz.contains(qator)) return qator;
  const butun = nishon.closest<HTMLElement>('button, a[href], [role="button"]');
  if (butun && ildiz.contains(butun) && kartaTugma(butun)) return butun;
  let el: Element | null = nishon;
  for (let i = 0; el && el !== ildiz && i < 6; i += 1, el = el.parentElement) {
    const ota: Element | null = el.parentElement;
    const karta = el.matches(KARTA);
    const qatorli = !!ota && el.tagName === 'DIV' && !!el.getAttribute('class')
      && Array.from(ota.children).filter((x) => x.tagName === el!.tagName && x.getAttribute('class') === el!.getAttribute('class')).length > 1;
    if ((karta || qatorli) && !el.querySelector('table, ul, ol') && amallari(el).length <= KOP && matni(el)) return el as HTMLElement;
  }
  return null;
}

/** Sahifaning o‘z eksport tugmalari (qator ichidagilar emas). */
function eksportBandlari(ildiz: Element): Band[] {
  const joy = ildiz.querySelector('main') ?? ildiz;
  return amallari(joy)
    .filter((el) => !el.closest('tr, li, nav') && EKSPORT.test(`${matni(el)} ${el.getAttribute('aria-label') ?? ''}`))
    .slice(0, 3)
    .map(tugmaBandi)
    .filter((b): b is Band => !!b);
}

const bosiladimi = (el: HTMLElement): boolean => el.classList.contains('cursor-pointer') || getComputedStyle(el).cursor === 'pointer';

function qatorMatni(el: HTMLElement): string {
  const kataklar = Array.from(el.querySelectorAll(':scope > td, :scope > th'));
  return kataklar.length ? kataklar.map(matni).join('\t').trim() : matni(el);
}

/** Bir qatorda bir xil tugma bir nechta ustunda bo‘lsa (tanlash, ruxsat matritsasi) — nomiga ustun sarlavhasi qo‘shiladi. */
function ustunNomi(el: Element): string {
  const td = el.closest('td');
  const th = td?.closest('table')?.querySelectorAll('thead tr:last-child > *')[td.cellIndex];
  return th ? matni(th) : '';
}

function qatorAmallari(band: HTMLElement, bosiladi: boolean): Band[] {
  const juft = amallari(band)
    .filter((el) => !(bosiladi && el.hasAttribute('aria-expanded')))
    .flatMap((el) => { const b = tugmaBandi(el); return b ? [{ el, b }] : []; });
  return juft.map(({ el, b }) => {
    /* Qatorning o'zi yoki butun qatorni egallagan yagona tugma. */
    if (el === band || (!b.xavfli && juft.length === 1 && matni(el) !== '' && matni(el) === matni(band))) return { ...b, nom: t('Ochish') };
    const ustun = juft.filter((x) => x.b.nom === b.nom).length > 1 ? ustunNomi(el) : '';
    return ustun ? { ...b, nom: qisqa(`${b.nom} — ${ustun}`) } : b;
  });
}

export function sahifaBandlari(): Band[] {
  return [
    { nom: t('Orqaga'), belgi: createElement(ArrowLeft, { size: 16, 'aria-hidden': true }), bos: () => window.history.back() },
    { nom: t('Sahifani yangilash'), belgi: createElement(RotateCw, { size: 16, 'aria-hidden': true }), bos: () => window.location.reload() },
    ...havolaBandlari(window.location.pathname + window.location.search),
  ];
}

/** Bir xil nomli bandlar ajratiladi (menyuda kalit — nom). */
function noyob(bandlar: Band[]): Band[] {
  const soni = new Map<string, number>();
  return bandlar.map((b) => {
    const n = (soni.get(b.nom) ?? 0) + 1;
    soni.set(b.nom, n);
    return n > 1 ? { ...b, nom: `${b.nom} (${n})` } : b;
  });
}

/**
 * Sarlavha qatori (`thead`, `div[role=row]`) yoki bir xil tugma takrorlanadigan quti — bitta narsa emas: faqat
 * bosilgan katakning amali olinadi (aks holda menyuda «Ustun filtri (2) … (14)» chiqardi).
 */
const sarlavhaQatori = (band: Element): boolean => !!band.closest('thead') || (band.getAttribute('role') === 'row' && band.tagName !== 'TR');
function katakkaToraytir(band: HTMLElement, nishon: Element): HTMLElement {
  if (!sarlavhaQatori(band)) return band;
  const soni = new Map<string, number>();
  for (const el of amallari(band)) { const n = yorliq(el); soni.set(n, (soni.get(n) ?? 0) + 1); }
  if (![...soni.values()].some((n) => n >= 3)) return band;
  let el: Element = nishon;
  while (el !== band && el.parentElement && el.parentElement !== band) el = el.parentElement;
  return el as HTMLElement;
}

/** `teginish` — telefonda uzoq bosish: faqat qator/karta ustida ochiladi, bo‘sh joyda matn belgilashga xalaqit bermaydi. */
export function avtoBandlar(nishon: Element, ildiz: Element, teginish: boolean): { bandlar: Band[] } {
  if (nishon.closest('[role="menu"]')) return { bandlar: [] };
  const havola = nishon.closest<HTMLAnchorElement>('a[href]');
  const yol = havola?.getAttribute('href') ?? '';
  const havolali = yol.startsWith('/') ? havolaBandlari(yol) : [];
  const topilgan = bandElementi(nishon, ildiz);
  const band = topilgan && katakkaToraytir(topilgan, nishon);
  const q = menyuQoshimcha();

  if (band && !band.closest('nav')) {
    const bosh = !!band.closest('thead');
    const katak = nishon.closest('td, th, dd, dt');
    const qiymat = matni(katak && band.contains(katak) ? katak : (nishon === band ? band : nishon));
    const bosiladi = !bosh && !band.matches(AMAL) && bosiladimi(band);
    let amal = bosh ? [] : qatorAmallari(band, bosiladi);
    /* Sarlavha katagida bir xil nomli tugmalar («Ustun filtri (2), (3)…») — menyuda bittasi yetarli. */
    if (topilgan && sarlavhaQatori(topilgan)) amal = amal.filter((b, i) => amal.findIndex((x) => x.nom === b.nom) === i);
    const ochish: Band[] = bosiladi
      ? [{ nom: t('Ochish'), belgi: createElement(ExternalLink, { size: 16, 'aria-hidden': true }), bos: () => band.click() }] : [];
    const butun = qatorMatni(band);
    const nusxa: Band[] = [];
    if (qiymat && qiymat !== butun) nusxa.push(nusxaBandi(t('Qiymatni nusxalash'), qiymat));
    if (butun) nusxa.push(nusxaBandi(q && !band.matches(BAND) ? t('Matnni nusxalash') : t('Qatorni nusxalash'), butun));
    const bandlar = [...ochish, ...amal, ...havolali, ...nusxa, ...eksportBandlari(ildiz)];
    if (q) {
      bandlar.push(...q.ai(matni(band)).map((b) => ({ ...b, ajrat: true })));
      /* O'z amali yo'q quti (faqat nusxa) — sahifa amallari ham beriladi, menyu befoyda bo'lmasin. */
      if (!ochish.length && !amal.length && !havolali.length && !nishon.closest('[role="dialog"], [role="alertdialog"]')) {
        bandlar.push(...sahifaBandlari().map((b, i) => (i === 0 ? { ...b, ajrat: true } : b)), ...q.sahifa().filter((b) => !bandlar.some((x) => x.nom === b.nom)).map((b) => ({ ...b, ajrat: false })));
      }
    }
    return { bandlar: noyob(bandlar) };
  }

  if (teginish) return { bandlar: [] };
  const amalEl = nishon.closest<HTMLElement>(AMAL);
  if (amalEl && ildiz.contains(amalEl)) {
    const b = ochiqTugma(amalEl) ? tugmaBandi(amalEl) : null;
    const nom = matni(amalEl);
    return { bandlar: noyob([...(b ? [b] : []), ...havolali, ...(nom ? [nusxaBandi(t('Nusxalash'), nom)] : [])]) };
  }
  const oz = nishon.childElementCount === 0 ? matni(nishon) : '';
  const nusxa: Band[] = oz ? [{ nom: t('Nusxalash'), belgi: createElement(Copy, { size: 16, 'aria-hidden': true }), bos: nusxaBandi('', oz).bos }] : [];
  const oynada = !!nishon.closest('[role="dialog"], [role="alertdialog"]');
  return { bandlar: noyob([...nusxa, ...(oynada ? [] : [...eksportBandlari(ildiz), ...sahifaBandlari(), ...(q?.sahifa() ?? [])])]) };
}
