/**
 * qoralama-vositalar.ts — Jarvis QORALAMA yozuv vositalari: F-3 qoralama, AOSR qoralama, topshiriq. F2 vositalari bilan bir naqsh
 * (preview -> HMAC tasdiq tokeni -> tasdiq + step-up -> audit), lekin alohida reestr (F2_VOSITALAR inventari o'zgarmaydi).
 * PUL YOZUVI YO'Q: to'lov, provodka, F-2 tasdiqlash bu yerda mavjud emas. Aktor/kompaniya sessiyadan; modeldan qabul qilinmaydi.
 * Nomli RPC lar idempotent (operation_id) va o'z ruxsatini p_actor_id bilan yana tekshiradi.
 */
export type QoralamaNomi = 'f3_qoralama_yarat' | 'aosr_qoralama_yarat' | 'topshiriq_yarat';
export type QoralamaVosita = {
  nom: QoralamaNomi; versiya: 1; tavsif: string; yozadi: false; tasdiqKerak: true; stepUp: true;
  ruxsat: readonly string[]; kirish: Record<string, string>; rpc: string;
};
export const QORALAMA_VOSITALAR: readonly QoralamaVosita[] = [
  { nom: 'f3_qoralama_yarat', versiya: 1, yozadi: false, tasdiqKerak: true, stepUp: true, ruxsat: ['financial.write'], rpc: 't2_forma3_yarat_v1',
    tavsif: 'F-3 QORALAMASI: obyekt, davr va F-2 aktlari (akt_ids) bo\'yicha. Summa serverda F-2 dan olinadi, model hisoblamaydi. Preview + token; tasdiqdan oldin yozmaydi. To\'lov yozmaydi.',
    kirish: { obyekt_id: 'majburiy', davr_boshi: 'YYYY-MM-DD (majburiy)', davr_oxiri: 'YYYY-MM-DD (majburiy)', akt_ids: '[F-2 akt id] (1..50)', raqam: 'ixtiyoriy' } },
  { nom: 'aosr_qoralama_yarat', versiya: 1, yozadi: false, tasdiqKerak: true, stepUp: true, ruxsat: ['document.write'], rpc: 't2_aosr_qoralama_v2',
    tavsif: 'AOSR QORALAMALARI (imzolanmaydi): obyekt va aktlar [{tur?, seriya?, raqam?, qator_id?, ish_nomi?, hajm_natural?, birlik?, jami_natural?}] (1..20). Preview + token.',
    kirish: { obyekt_id: 'majburiy', aktlar: '[{tur, seriya, raqam, qator_id, ish_nomi, ish_tavsifi, sana, boshlanish_sana, tugash_sana, hajm_natural, birlik, jami_natural, subpudratchi_nom, izoh}] (1..20)' } },
  { nom: 'topshiriq_yarat', versiya: 1, yozadi: false, tasdiqKerak: true, stepUp: true, ruxsat: ['fakt.write'], rpc: 't2_topshiriq_ber_v1',
    tavsif: 'TOPSHIRIQ (vazifa) berish o\'z kompaniya ichida: sarlavha, ixtiyoriy obyekt, muddat, ijrochi. Preview + token.',
    kirish: { sarlavha: 'majburiy (3..200)', matn: 'ixtiyoriy', obyekt_id: 'ixtiyoriy', muddat: 'YYYY-MM-DD', tur: 'ish|reys|tamir|tekshiruv|tuzatish|boshqa', ijrochi_foydalanuvchi_id: 'ixtiyoriy' } },
];
export const QORALAMA_NOMLARI: readonly QoralamaNomi[] = QORALAMA_VOSITALAR.map(v => v.nom);
export const qoralamaTop = (nom: unknown): QoralamaVosita | null => QORALAMA_VOSITALAR.find(v => v.nom === nom) ?? null;
/** Token ichidagi vosita nomi step-up talab qiladimi (write-command-policy: f2-buyruq tasdiq). */
export const qoralamaStepUp = (nom: unknown): boolean => qoralamaTop(nom)?.stepUp === true;

export type QoralamaSorov = { vosita: QoralamaVosita; a: Record<string, unknown> } | { xato: string; tafsilot?: string };
const TAQIQ = /^(actor_?id|p_actor_id|aktor|kim|kompaniya_id|token|tasdiqlayman|operation_id)$/i;
const xato = (kod: string, tafsilot?: string) => ({ xato: kod, ...(tafsilot ? { tafsilot } : {}) });
const butun = (v: unknown): number | null => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null; };
const matn = (v: unknown, n = 500): string | undefined => { const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; return s ? s.slice(0, n) : undefined; };
const sana = (v: unknown): string | undefined => {
  const s = matn(v, 10);
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : undefined;
};
const musbat = (v: unknown): number | null => { const n = typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : v; return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null; };
const AOSR_TUR = ['aosr', 'oraliq_qabul', 'sinov', 'ustanovka'];
const TOPSHIRIQ_TUR = ['ish', 'reys', 'tamir', 'tekshiruv', 'tuzatish', 'boshqa'];
const AOSR_MATN = ['seriya', 'raqam', 'ish_nomi', 'ish_tavsifi', 'birlik', 'subpudratchi_nom', 'izoh'];
const AOSR_SANA = ['sana', 'boshlanish_sana', 'tugash_sana'];

/** null — bu qoralama vositasi emas. Aks holda tozalangan kirish yoki xato. */
export function qoralamaSorov(nom: unknown, args: unknown): QoralamaSorov | null {
  const v = qoralamaTop(nom);
  if (!v) return null;
  if (args != null && (typeof args !== 'object' || Array.isArray(args))) return xato('ARGUMENT_NOTOGRI');
  const x = (args ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(x)) if (TAQIQ.test(k)) return xato('ARGUMENT_TAQIQLANGAN', `«${k}» yuborilmaydi: aktor, kompaniya va tasdiq sessiya/serverdan`);
  const ok = (a: Record<string, unknown>): QoralamaSorov => ({ vosita: v, a });
  if (v.nom === 'f3_qoralama_yarat') {
    const obyekt = butun(x.obyekt_id); const d1 = sana(x.davr_boshi); const d2 = sana(x.davr_oxiri);
    if (!obyekt) return xato('OBYEKT_KERAK');
    if (!d1 || !d2 || d1 > d2) return xato('DAVR_NOTOGRI', 'davr_boshi <= davr_oxiri, YYYY-MM-DD');
    if (!Array.isArray(x.akt_ids) || x.akt_ids.length < 1 || x.akt_ids.length > 50) return xato('AKT_IDS_NOTOGRI', '1..50 ta F-2 akt id');
    const ids = x.akt_ids.map(butun);
    if (ids.some(i => i === null)) return xato('AKT_IDS_NOTOGRI');
    return ok({ obyekt_id: obyekt, davr_boshi: d1, davr_oxiri: d2, akt_ids: [...new Set(ids as number[])], raqam: matn(x.raqam, 50) ?? null });
  }
  if (v.nom === 'aosr_qoralama_yarat') {
    const obyekt = butun(x.obyekt_id);
    if (!obyekt) return xato('OBYEKT_KERAK');
    if (!Array.isArray(x.aktlar) || x.aktlar.length < 1 || x.aktlar.length > 20) return xato('AKTLAR_NOTOGRI', '1..20 akt');
    const aktlar: Record<string, unknown>[] = [];
    for (const e of x.aktlar as unknown[]) {
      if (!e || typeof e !== 'object' || Array.isArray(e)) return xato('AKT_NOTOGRI');
      const o = e as Record<string, unknown>; const a: Record<string, unknown> = {};
      for (const k of Object.keys(o)) if (![...AOSR_MATN, ...AOSR_SANA, 'tur', 'qator_id', 'hajm_natural', 'jami_natural'].includes(k)) return xato('AKT_MAYDON_NOTOGRI', k);
      if (o.tur != null) { if (typeof o.tur !== 'string' || !AOSR_TUR.includes(o.tur)) return xato('AKT_TUR_NOTOGRI'); a.tur = o.tur; }
      if (o.qator_id != null) { const q = butun(o.qator_id); if (!q) return xato('QATOR_NOTOGRI'); a.qator_id = q; }
      for (const k of ['hajm_natural', 'jami_natural']) if (o[k] != null) { const n = musbat(o[k]); if (!n) return xato('HAJM_NOTOGRI', k); a[k] = n; }
      for (const k of AOSR_MATN) if (o[k] != null) { const s = matn(o[k], 500); if (s) a[k] = s; }
      for (const k of AOSR_SANA) if (o[k] != null) { const s = sana(o[k]); if (!s) return xato('SANA_NOTOGRI', k); a[k] = s; }
      aktlar.push(a);
    }
    return ok({ obyekt_id: obyekt, aktlar });
  }
  const sarlavha = matn(x.sarlavha, 200);
  if (!sarlavha || sarlavha.length < 3) return xato('SARLAVHA_KERAK', '3..200 belgi');
  if (x.obyekt_id != null && !butun(x.obyekt_id)) return xato('OBYEKT_NOTOGRI');
  if (x.muddat != null && !sana(x.muddat)) return xato('SANA_NOTOGRI', 'muddat');
  if (x.tur != null && (typeof x.tur !== 'string' || !TOPSHIRIQ_TUR.includes(x.tur))) return xato('TUR_NOTOGRI');
  if (x.ijrochi_foydalanuvchi_id != null && !butun(x.ijrochi_foydalanuvchi_id)) return xato('IJROCHI_NOTOGRI');
  return ok({ sarlavha, matn: matn(x.matn, 2000) ?? null, obyekt_id: x.obyekt_id != null ? butun(x.obyekt_id) : null, muddat: sana(x.muddat) ?? null,
    tur: (x.tur as string | undefined) ?? 'ish', ijrochi_foydalanuvchi_id: x.ijrochi_foydalanuvchi_id != null ? butun(x.ijrochi_foydalanuvchi_id) : null });
}
