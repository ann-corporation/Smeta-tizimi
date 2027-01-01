/**
 * Prays-list (sof): Excel'dan qo'yilgan matnni qatorlarga ajratish va so'rov qatoriga mos narxni topish. Ustunlar tartibi:
 * nomi · birlik · narx (QQS siz) · QQS % · zaxira · yetkazish sharti. Ajratgich — Tab (Excel) yoki «;».
 * Bo'sh katak — noma'lum (null), 0 emas. Manfiy, noaniq («1,150»), takror yoki raqam bo'lmagan qiymat — qator xatosi: jim o'zgartirilmaydi.
 */
import type { PraysKirim, PraysQator } from '../../api/t2-yetkazuvchi';
import { birlikKaliti, nomKaliti } from '../ombor-moslash/moslash';

/** `n` — xato matnidagi o'rinbosar (takror qaysi qatorda). */
export type PraysSatr = { satr: number; qator: PraysKirim | null; xato: string | null; n?: number };
/** Bir safarda saqlanadigan qatorlar (server chegarasi bilan bir xil: t2_yet_prays_saqla_v1). */
export const PRAYS_MAX = 500;

/**
 * «1 150 000,50» · «1.150.000» · «1,150,000.5» → son; bo'sh → null; son emas → NaN. Bitta ajratgichdan keyin aynan 3 xona («1,150») —
 * mingmi yoki kasrmi noma'lum: 'noaniq' (taxmin qilinmaydi).
 */
export function sonOqi(s: string | undefined): number | null | 'noaniq' {
  const xom = String(s ?? '').replace(/%/g, '').trim();
  if (!xom) return null;
  const boshliqli = /\d[\s\u00a0\u202f]+\d/.test(xom);
  const x = xom.replace(/[\s\u00a0\u202f]/g, '');
  if (!/^-?\d+([.,]\d+)*$/.test(x)) return NaN;
  const ajr = x.replace(/[^.,]/g, '');
  if (!ajr) return Number(x);
  const oxirgi = ajr[ajr.length - 1];
  const turli = ajr.includes('.') && ajr.includes(',');
  /* Oxirgi ajratgich kasrniki — boshqasidan bitta marta kelsa; bitta tur bir necha marta — minglik ajratgichi. */
  const [butun, kasr] = turli || ajr.length === 1 ? [x.slice(0, x.lastIndexOf(oxirgi)), x.slice(x.lastIndexOf(oxirgi) + 1)] : [x, ''];
  if (turli && ajr.slice(0, -1).includes(oxirgi)) return NaN;
  if (/[.,]/.test(butun) && !/^-?\d{1,3}([.,]\d{3})+$/.test(butun)) return NaN;
  if (ajr.length === 1 && kasr.length === 3 && !boshliqli && /^-?[1-9]\d{0,2}$/.test(butun)) return 'noaniq';
  return Number(butun.replace(/[.,]/g, '') + (kasr ? '.' + kasr : ''));
}

/** Excel nusxasi: Tab yoki «;». Qo'shtirnoqli katak ichida qator uzilishi va ajratgich bo'lishi mumkin («""» — bitta qo'shtirnoq). */
export function kataklarga(matn: string): Array<{ satr: number; k: string[] }> {
  const ajr = matn.includes('\t') ? '\t' : ';';
  const out: Array<{ satr: number; k: string[] }> = [];
  let k: string[] = [], c = '', satr = 1, bosh = 1;
  const katak = () => { k.push(c.replace(/\s+/g, ' ').trim()); c = ''; };
  const qator = () => { katak(); if (k.some(Boolean)) out.push({ satr: bosh, k }); k = []; };
  for (let i = 0; i < matn.length; i++) {
    const h = matn[i];
    if (h === '"' && !c.trim()) {
      /* Yopiluvchi qo'shtirnoqdan keyin ajratgich yoki qator oxiri kelsa — Excel katagi; aks holda oddiy belgi (½" truba). */
      let j = i + 1, ichi = '';
      while (j < matn.length && !(matn[j] === '"' && matn[j + 1] !== '"')) { if (matn[j] === '"') j++; ichi += matn[j]; j++; }
      if (j < matn.length && (j + 1 >= matn.length || matn[j + 1] === ajr || /[\r\n]/.test(matn[j + 1]))) { c = ichi; satr += (ichi.match(/\n/g) ?? []).length; i = j; continue; }
    }
    if (h === ajr) katak();
    else if (h === '\n') { qator(); satr++; bosh = satr; }
    else if (h !== '\r') c += h;
  }
  qator();
  return out;
}

/** Saqlashdagi yagonalik kaliti (bazadagi t2_yet_prays_nom_uq bilan bir xil). */
const saqlashKaliti = (nom: string, birlik: string) => `${nom.trim().toLowerCase()}|${birlik.trim().toLowerCase()}`;

export function praysAjrat(matn: string): PraysSatr[] {
  const natija: PraysSatr[] = [];
  const korildi = new Map<string, number>();
  kataklarga(matn).forEach(({ satr, k }, i) => {
    const [nom = '', birlik = ''] = k;
    const sonlar = [sonOqi(k[2]), sonOqi(k[3]), sonOqi(k[4])];
    /* Sarlavha qatori (Excel'dan birga ko'chirilgan) o'tkazib yuboriladi. */
    if (i === 0 && Number.isNaN(sonlar[0]) && /^(№|nom|mahsulot|material|tovar|наимен|товар|материал|name|product)/i.test(nom)) return;
    const [narx, qqs, zaxira] = sonlar as Array<number | null>;
    const oldingi = korildi.get(saqlashKaliti(nom, birlik));
    const xato = nom.length < 2 ? 'Nomi yozilmagan' : !birlik ? 'Birligi yozilmagan'
      : nom.length > 200 || birlik.length > 30 || (k[5] ?? '').length > 300 ? 'Matn juda uzun (nomi 200, birligi 30, shart 300 belgigacha)'
        : sonlar.some((v) => v === 'noaniq') ? 'Raqam noaniq: «1,150» ming yuz ellikmi yoki 1,15 mi? 1150 yoki 1,15 deb yozing'
          : sonlar.some((v) => Number.isNaN(v)) ? 'Raqam noto‘g‘ri'
            : [narx, qqs, zaxira].some((v) => v != null && v < 0) ? 'Manfiy son bo‘lmaydi'
              : qqs != null && qqs > 100 ? 'QQS foizi 100 dan katta'
                : oldingi != null ? 'Takror: shu mahsulot {n}-qatorda bor' : null;
    if (oldingi == null) korildi.set(saqlashKaliti(nom, birlik), satr);
    natija.push({ satr, xato, ...(oldingi != null ? { n: oldingi } : {}), /* Qo'yilmagan ustun yuborilmaydi: narxni yangilash zaxira, QQS va shartni o'chirmaydi. */
      qator: xato ? null : { nom, birlik, ...(k.length > 2 ? { narx } : {}), ...(k.length > 3 ? { qqs_foiz: qqs } : {}), ...(k.length > 4 ? { zaxira } : {}), ...(k.length > 5 ? { yetkazish: k[5] || null } : {}) } });
  });
  return natija;
}

/** Nom + birlik kaliti: lotin/kirill, qisqartma va «т» / «тн» farqsiz (omborning mavjud moslash kaliti). */
export const praysKaliti = (nom: string, birlik: string) => `${nomKaliti(nom)}|${birlikKaliti(birlik)}`;

/** So'rov qatoriga prays-listdagi narx. Ikki mahsulot bir kalitga tushsa yoki narxi yozilmagan bo'lsa — null (taxmin qilinmaydi). */
export function praysdanTop(prays: readonly PraysQator[], nom: string, birlik: string): PraysQator | null {
  const kalit = praysKaliti(nom, birlik);
  const mos = prays.filter((x) => praysKaliti(x.nom, x.birlik) === kalit);
  return mos.length === 1 && mos[0].narx != null && mos[0].narx > 0 ? mos[0] : null;
}

/** Bozordagi o'z e'loni: nomi va birligi bo'yicha. Yashirilganidan boshqasi afzal, keyin faoli, keyin yangisi. */
export function elonTop<T extends { id: number; sarlavha: string; birlik: string; holat: string; tur: string }>(elonlar: readonly T[], nom: string, birlik: string): T | null {
  const kalit = saqlashKaliti(nom, birlik);
  const ball = (e: T) => (e.holat === 'faol' ? 2 : e.holat === 'yashirin' ? 0 : 1);
  return elonlar.filter((e) => e.tur === 'tovar' && saqlashKaliti(e.sarlavha, e.birlik) === kalit).sort((a, b) => ball(b) - ball(a) || b.id - a.id)[0] ?? null;
}
