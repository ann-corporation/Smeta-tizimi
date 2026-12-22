/**
 * Masofaviy tool siyosati. Tool mantig'i — mcp/smeta-mcp/src/tools/* (lokal stdio server bilan BIR XIL kod, fork yo'q);
 * bu yerda faqat: qaysi toollar ochiq, tenant doirasi, yozishda dry_run standart + aniq `tasdiq`, javob hajmi chegarasi, audit.
 *
 * Ochilmaganlar (v1): sql_yozish, rpc (xom yozish), sql_oqish (xom SQL — tenant filtrini kafolatlab bo'lmaydi; admin uchun ham
 * v1 da yo'q), sxema, aktor/aktor_tanla (aktor OAuth dan), qator_tahrir/qator_qosh/qator_ochir (asl smeta const — domen
 * toollari bor), f2_import (lokal fayl yo'li), f2_excel (lokal fayl yozadi, token yechadi).
 * v2 (2026-11-22): f2_jami, transport_tekshir (o'qish); fakt_qamrov, minus_fakt, transport_belgila, transport_yoy (dry_run standart).
 * v3 (2026-11-30): ish_olib_tashla, norma_ozgartir, ish_qosh — ish + resurslari atomar (dry_run standart, tasdiq:true bilan yoziladi).
 * v4 (2026-12-01): ish_top (aqlli qidiruv, faqat o'qish) va zamena (atomar; dry_run standart, tasdiq:true bilan yoziladi; material bir xil bo'lsa rad).
 */
import { z } from 'zod';
import type { Muhit } from '../../smeta-mcp/src/muhit';
import { toolChaqir, type ToolJavob, type ToolTarif } from '../../smeta-mcp/src/tool';
import { argYashir } from '../../smeta-mcp/src/maxfiy';
import { bajarilmadi, f2Holat, f2QoralamaTahrir, f2QoralamaYarat, faktYoz, narxTuzat, podvalTahrir, qoshimchaIsh, yoyilma } from '../../smeta-mcp/src/tools/ish-oqimi';
import { f2, f2Royxat, obyektHolat, obyektlar, pereraschet, qator, qatorQidir } from '../../smeta-mcp/src/tools/obyekt';
import { aktBekor, f2QoralamaYangila, f2Yarat, faktJurnal, forma3, forma3QaytaHisobla, ishOchir, nakopitelniy, normativQidir, ostatka, shartnomaMoslash, slichitelniy, zamenaQosh } from '../../smeta-mcp/src/tools/pto';
import { snapshotFarq, snapshotOl, snapshotQaytar, snapshotRoyxat } from '../../smeta-mcp/src/tools/snapshot';
import { ishOlibTashla, ishQosh, normaOzgartir } from '../../smeta-mcp/src/tools/ish-atomar';
import { ishTop } from '../../smeta-mcp/src/tools/qidiruv';
import { zamena } from '../../smeta-mcp/src/tools/zamena';
import { f2Jami } from '../../smeta-mcp/src/tools/jami';
import { minusFakt } from '../../smeta-mcp/src/tools/minus-fakt';
import { faktQamrov } from '../../smeta-mcp/src/tools/qamrov';
import { transportBelgila, transportTekshir, transportYoy } from '../../smeta-mcp/src/tools/transport';
import { f2Podval, f2PodvalKorish, f2Tarix, f2Tuzatish, forma3Bog } from '../../smeta-mcp/src/tools/f2-kengaytma';
import { bolimYarat, ishTahrir, resursIshZamena, smetaOzgarish, smetaVersiyalar } from '../../smeta-mcp/src/tools/ish-kengaytma';
import { obyektMoliya, rahbarPanel, shartnomaSvod } from '../../smeta-mcp/src/tools/moliya';
import { m29, m29Royxat, omborQoldiq, omborTarix } from '../../smeta-mcp/src/tools/ombor-m29';
import { aosr, aosrRoyxat, topshiriq, topshiriqRoyxat } from '../../smeta-mcp/src/tools/ijro-topshiriq';
import { SUPERADMIN_OQISH_TOOLLAR, SUPERADMIN_YOZISH_TOOLLAR } from '../../smeta-mcp/src/tools/platforma-superadmin';
import { azolikBoshqar, kompaniyaHolat, obyektBoshqar } from '../../smeta-mcp/src/tools/kompaniya-admin';
import { moliyaYoz, narxManba, narxManbaRoyxat, shartnomaBoshqar, shartnomaRoyxat } from '../../smeta-mcp/src/tools/shartnoma-moliya';
import { kadrHolat, kadrYoz } from '../../smeta-mcp/src/tools/kadr-hr';
import { smetaVersiyaBoshqar, taminotBoshqar, taminotRoyxat } from '../../smeta-mcp/src/tools/taminot-smeta';
import { MOLIYA_F3_TOOLLAR, tolovZanjir } from '../../smeta-mcp/src/tools/moliya-f3';
import { RPC_GURUH_OQISH_TOOLLAR, RPC_GURUH_YOZ_TOOLLAR } from '../../smeta-mcp/src/tools/rpc-guruh';
import { smetaAudit } from '../../smeta-mcp/src/tools/smeta-audit';
import { bilimOqish, bilimYoz, tizimTadqiqot } from '../../smeta-mcp/src/tools/bilim';
import { havolaSoni, havolalarYig, kompaniyalargaAylantir } from './doira';
import { oqishMumkin, yozishMumkin, type Vakolat } from './vakolat';

export const OQISH: ToolTarif[] = [
  obyektlar, obyektHolat, qator, qatorQidir, f2Royxat, f2, pereraschet, nakopitelniy, ostatka, faktJurnal, normativQidir, shartnomaMoslash, slichitelniy, yoyilma,
  snapshotRoyxat, snapshotFarq, f2Jami, transportTekshir, ishTop,
  f2PodvalKorish, f2Tarix, smetaVersiyalar, rahbarPanel, shartnomaSvod, obyektMoliya, omborQoldiq, omborTarix,
  m29Royxat, aosrRoyxat, topshiriqRoyxat,
  kompaniyaHolat, shartnomaRoyxat, narxManbaRoyxat, kadrHolat, taminotRoyxat,
  // v5 (2026-12-08): to'lov zanjiri va RPC o'qish paketlari (moliya_ol, sotuv_ol, ijro_ol, narx_indeks_ol)
  tolovZanjir, ...RPC_GURUH_OQISH_TOOLLAR,
  // v6 (0.6.0): smeta auditi va bilim bazasidan o'qish (faqat o'qish; obyekt/kompaniya doirasi bilan)
  smetaAudit, bilimOqish,
];
export const YOZISH: ToolTarif[] = [
  faktYoz, f2QoralamaYarat, f2QoralamaTahrir, f2QoralamaYangila, f2Holat, f2Yarat, zamenaQosh, ishOchir, aktBekor, forma3, bajarilmadi, qoshimchaIsh, narxTuzat, podvalTahrir, snapshotOl, snapshotQaytar,
  faktQamrov, minusFakt, transportBelgila, transportYoy, ishOlibTashla, normaOzgartir, ishQosh, zamena, forma3QaytaHisobla,
  f2Tuzatish, f2Podval, forma3Bog, ishTahrir, resursIshZamena, bolimYarat, smetaOzgarish, m29, aosr, topshiriq,
  azolikBoshqar, obyektBoshqar, shartnomaBoshqar, moliyaYoz, narxManba, kadrYoz, taminotBoshqar, smetaVersiyaBoshqar,
  // v5: F-3 sotuv, buyurtmachi to'lovi, ESF holati va RPC yozuvchi guruhlari (dry_run standart + tasdiq:true)
  ...MOLIYA_F3_TOOLLAR.filter((t) => t !== tolovZanjir), ...RPC_GURUH_YOZ_TOOLLAR,
  // v6: bilim bazasiga yozish (dry_run standart + tasdiq:true)
  bilimYoz,
];
export const MASOFAVIY_TOOLLAR: ToolTarif[] = [...OQISH, ...YOZISH];

/** Faqat platforma superadmini ko'radigan/chaqiradigan maxsus boshqaruv toollari (`v.superadmin === true`). */
export const SUPERADMIN_OQISH: ToolTarif[] = [...SUPERADMIN_OQISH_TOOLLAR, tizimTadqiqot];
export const SUPERADMIN_YOZISH: ToolTarif[] = SUPERADMIN_YOZISH_TOOLLAR;
export const SUPERADMIN_MASOFAVIY: ToolTarif[] = [...SUPERADMIN_OQISH, ...SUPERADMIN_YOZISH];

/** Hech qachon masofadan ochilmaydigan toollar (test bilan qo'riqlanadi). */
export const TAQIQLANGAN = ['sql_yozish', 'rpc', 'sql_oqish', 'sxema', 'aktor', 'aktor_tanla', 'qator_tahrir', 'qator_qosh', 'qator_ochir', 'f2_import', 'f2_excel'];

/** Doirasiz (id siz) chaqirilishi mumkin bo'lgan o'qish toollari — natija `mu.kompaniyaDoira` bilan filtrlanadi. */
const DOIRASIZ = new Set(['obyektlar']);

/** Javob matni chegarasi (LLM konteksti va Worker xotirasi uchun). */
export const JAVOB_MAX = 200_000;

export const tasdiqS = z.boolean().optional().describe('Haqiqiy yozish uchun MAJBURIY: true + dry_run:false. Bo\'lmasa — faqat preview (dry_run, ROLLBACK).');

const dryRunBor = (t: ToolTarif) => Object.prototype.hasOwnProperty.call(t.kirish, 'dry_run');
const tasdiqOzida = (t: ToolTarif) => Object.prototype.hasOwnProperty.call(t.kirish, 'tasdiq');

/** Masofaviy kirish sxemasi: yozuvchilarga `tasdiq` qo'shiladi. */
export function masofaviyKirish(t: ToolTarif): z.ZodRawShape {
  return t.yozadi && !tasdiqOzida(t) ? { ...t.kirish, tasdiq: tasdiqS } : t.kirish;
}

export function masofaviyTavsif(t: ToolTarif): string {
  if (!t.yozadi) return `${t.tavsif} [faqat o'qish]`;
  const qoida = dryRunBor(t)
    ? 'MASOFAVIY QOIDA: standart dry_run:true (preview + ROLLBACK, bazaga yozilmaydi). Haqiqiy yozish — dry_run:false VA tasdiq:true; avval preview ni foydalanuvchiga ko\'rsatib roziligini oling. Yozishdan oldin avtomatik snapshot, audit foydalanuvchi nomidan.'
    : 'MASOFAVIY QOIDA: preview rejimi yo\'q — faqat tasdiq:true bilan bajariladi; foydalanuvchi roziligini oling.';
  return `${t.tavsif} [YOZADI] ${qoida}`;
}

/** Yozish argumentlari: dry_run standart true; haqiqiy yozish faqat dry_run:false + tasdiq:true. */
export function yozishArgs(t: ToolTarif, a: Record<string, unknown>): { args: Record<string, unknown>; haqiqiy: boolean } | { xato: string } {
  const { tasdiq, ...qolgan } = a;
  const out: Record<string, unknown> = tasdiqOzida(t) ? { ...qolgan, tasdiq } : qolgan;
  if (!dryRunBor(t)) {
    if (tasdiq !== true) return { xato: `${t.nom}: preview rejimi yo'q — bajarish uchun tasdiq:true kerak (foydalanuvchi roziligi bilan).` };
    return { args: out, haqiqiy: true };
  }
  if (a.dry_run === false) {
    if (tasdiq !== true) return { xato: `${t.nom}: dry_run:false uchun tasdiq:true majburiy. Avval dry_run bilan preview qiling va foydalanuvchi roziligini oling.` };
    return { args: { ...out, dry_run: false }, haqiqiy: true };
  }
  return { args: { ...out, dry_run: true }, haqiqiy: false };
}

const xato = (text: string): ToolJavob => ({ content: [{ type: 'text', text }], isError: true });

/** Xavfsizlik (egasi 2026-11-22): bitta HAQIQIY yozuvda o'zgaradigan/o'chiriladigan qatorlar chegarasi — AI xatosi butun obyektni buzmasin. */
export const XAVF_CHEGARA: Record<string, { kalitlar: string[]; max: number }> = {
  fakt_yoz: { kalitlar: ['qatorlar'], max: 150 },
  f2_qoralama_tahrir: { kalitlar: ['ozgartir', 'olib_tashla', 'qosh_mumkindan'], max: 150 },
  transport_belgila: { kalitlar: ['qator_idlar'], max: 150 },
  bajarilmadi: { kalitlar: ['qator_idlar', 'bekor_idlar'], max: 100 },
  ish_olib_tashla: { kalitlar: ['ish_idlar'], max: 30 },
  norma_ozgartir: { kalitlar: ['resurslar'], max: 60 },
  // zamena: bitta asl qator (ish yoki resurs) + yangi ish tarkibi ≤ 60 resurs; F-2 dan chiqadigan avlodlar ham shu bilan cheklanadi
  zamena: { kalitlar: ['resurslar'], max: 60 },
  m29: { kalitlar: ['qatorlar'], max: 150 },
  aosr: { kalitlar: ['bog', 'qator_ids'], max: 150 },
  forma3_bog: { kalitlar: ['akt_ids', 'reestr_ids'], max: 100 },
  resurs_ish_zamena: { kalitlar: ['ishlar'], max: 10 },
  moliya_yoz: { kalitlar: ['qatorlar', 'ochirilgan'], max: 150 },
  f3_sotuv: { kalitlar: ['qatorlar'], max: 200 },
  narx_manba: { kalitlar: ['qatorlar'], max: 200 },
  kadr_yoz: { kalitlar: ['qatorlar', 'kadr_ids'], max: 150 },
  taminot_boshqar: { kalitlar: ['qatorlar'], max: 100 },
};
/** O'chirish/bekor/qaytarish turidagi toollar — har biri bitta ob'ekt bilan (ro'yxat emas). */
export function kattaOzgarish(tool: string, args: Record<string, unknown>): string | null {
  const c = XAVF_CHEGARA[tool];
  if (!c) return null;
  let n = 0;
  for (const k of c.kalitlar) { const v = args[k]; if (Array.isArray(v)) n += v.length; }
  if (n <= c.max) return null;
  return `${tool}: bitta yozuvda ${n} ta qator — xavfsizlik chegarasi ${c.max}. Foydalanuvchiga ro'yxatni ko'rsating va bo'laklab (har biri ≤ ${c.max}) bajaring; har bo'lakdan oldin preview.`;
}

export type ChaqiruvLog = (y: Record<string, unknown>) => void;

/** Masofaviy chaqiruv: sxema → doira (kompaniya) → vakolat → umumiy toolChaqir → hajm chegarasi → audit logi. */
export async function masofaviyChaqir(t: ToolTarif, mu: Muhit, v: Vakolat, xom: unknown, log: ChaqiruvLog = (y) => console.log(JSON.stringify(y))): Promise<ToolJavob> {
  const t0 = Date.now();
  const yoz = (ok: boolean, sabab: string, haqiqiy?: boolean) => log({ tur: 'mcp_remote', tool: t.nom, aktor: v.foydalanuvchiId, ok, sabab, haqiqiy_yozish: haqiqiy ?? false, args: argYashir(xom), ms: Date.now() - t0 });
  const p = z.object(masofaviyKirish(t)).strict().safeParse(xom ?? {});
  if (!p.success) { yoz(false, 'argument'); return xato(`Argument xatosi: ${p.error.issues.map((i) => `${i.path.join('.') || '(ildiz)'}: ${i.message}`).join('; ')}`); }
  let args = p.data as Record<string, unknown>;
  let haqiqiy = false;
  if (t.yozadi) {
    const y = yozishArgs(t, args);
    if ('xato' in y) { yoz(false, 'tasdiq'); return xato(y.xato); }
    args = y.args; haqiqiy = y.haqiqiy;
  }
  if (haqiqiy) {
    const kop = kattaOzgarish(t.nom, args);
    if (kop) { yoz(false, 'katta_ozgarish'); return xato(kop); }
  }
  const h = havolalarYig(t.nom, args);
  if (havolaSoni(h) === 0 && !(DOIRASIZ.has(t.nom) && !t.yozadi)) { yoz(false, 'doira_yoq'); return xato(`${t.nom}: obyekt/akt/qator id si berilmagan — doira aniqlanmadi.`); }
  let kompaniyalar: number[] = [];
  if (havolaSoni(h) > 0) {
    let r: Awaited<ReturnType<typeof kompaniyalargaAylantir>>;
    try { r = await mu.oqish((m) => kompaniyalargaAylantir(m, h, v.kompaniyalar.map((k) => k.kompaniya_id))); }
    catch { yoz(false, 'doira_xato'); return xato('Ruxsat tekshiruvini bajarib bo\'lmadi (baza). Qayta urinib ko\'ring.'); }
    if (r.topilmadi.length) { yoz(false, 'topilmadi'); return xato(`RUXSAT_YOQ — topilmadi yoki ruxsat yo'q: ${r.topilmadi.slice(0, 10).join(', ')}`); }
    kompaniyalar = [...r.kompaniyalar];
    const mumkin = t.yozadi && haqiqiy ? yozishMumkin(v, kompaniyalar) : oqishMumkin(v, kompaniyalar);
    if (!mumkin) { yoz(false, 'ruxsat'); return xato(t.yozadi && haqiqiy ? 'RUXSAT_YOQ — bu kompaniyada yozish huquqingiz yo\'q.' : 'RUXSAT_YOQ — topilmadi yoki ruxsat yo\'q.'); }
  }
  mu.kompaniyaDoira = v.kompaniyalar.map((k) => k.kompaniya_id);
  const j = await toolChaqir(t, mu, args);
  yoz(!j.isError, j.isError ? 'tool_xato' : 'ok', haqiqiy);
  const text = j.content[0]?.text ?? '';
  if (text.length > JAVOB_MAX) {
    return { ...j, content: [{ type: 'text', text: `${text.slice(0, JAVOB_MAX)}\n…[javob ${text.length} belgidan ${JAVOB_MAX} gacha qisqartirildi — limit/offset/korsat yoki filtr bilan toraytiring]` }] };
  }
  return j;
}

/** Platforma superadmini toollari: `v.superadmin` majburiy, yozishda dry_run + tasdiq:true saqlanadi, global scope ruxsat etiladi. */
export async function superadminChaqir(t: ToolTarif, mu: Muhit, v: Vakolat, xom: unknown, log: ChaqiruvLog = (y) => console.log(JSON.stringify(y))): Promise<ToolJavob> {
  const t0 = Date.now();
  const yoz = (ok: boolean, sabab: string, haqiqiy?: boolean) => log({ tur: 'mcp_remote', superadmin: true, tool: t.nom, aktor: v.foydalanuvchiId, ok, sabab, haqiqiy_yozish: haqiqiy ?? false, args: argYashir(xom), ms: Date.now() - t0 });
  if (!v.superadmin) { yoz(false, 'superadmin_emas'); return xato('RUXSAT_YOQ — faqat platforma superadmini uchun.'); }
  const p = z.object(masofaviyKirish(t)).strict().safeParse(xom ?? {});
  if (!p.success) { yoz(false, 'argument'); return xato(`Argument xatosi: ${p.error.issues.map((i) => `${i.path.join('.') || '(ildiz)'}: ${i.message}`).join('; ')}`); }
  let args = p.data as Record<string, unknown>;
  let haqiqiy = false;
  if (t.yozadi) {
    const y = yozishArgs(t, args);
    if ('xato' in y) { yoz(false, 'tasdiq'); return xato(y.xato); }
    args = y.args; haqiqiy = y.haqiqiy;
  }
  mu.kompaniyaDoira = v.kompaniyalar.map((k) => k.kompaniya_id);
  const j = await toolChaqir(t, mu, args);
  yoz(!j.isError, j.isError ? 'tool_xato' : 'ok', haqiqiy);
  const text = j.content[0]?.text ?? '';
  if (text.length > JAVOB_MAX) {
    return { ...j, content: [{ type: 'text', text: `${text.slice(0, JAVOB_MAX)}\n…[qisqartirildi — limit/offset bilan toraytiring]` }] };
  }
  return j;
}
