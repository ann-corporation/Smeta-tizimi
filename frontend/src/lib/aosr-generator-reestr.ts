/**
 * aosr-generator-reestr.ts — egasining «Akt generator» (Google Sheets) REYESTR varag'ini o'qish.
 * Sof mantiq: 2 o'lchamli matn jadvali -> `t2_aosr_reestr_sinx_v1` qatorlari (20270212009400).
 * Sarlavha qatori ACT_ID ustuni bo'yicha topiladi; noma'lum ustunlar e'tiborsiz qoladi; bo'sh qiymat yuborilmaydi
 * (bazada «yo'q» degani — QURAI qiymati o'zgarmaydi).
 */
export type GeneratorQator = Partial<Record<
  'act_id' | 'act_number' | 'comm_status' | 'seriya' | 'tur' | 'work_name' | 'start_date' | 'end_date' | 'pdf_url'
  | 'progress' | 'project_doc' | 'material' | 'deviation' | 'next_work', string>>;

/** REYESTR sarlavhasi -> sinx kaliti (katta-kichik harf va bo'shliq farqi yo'q). */
const USTUN: Record<string, keyof GeneratorQator> = {
  ACT_ID: 'act_id', ACT_NUMBER: 'act_number', COMM_STATUS: 'comm_status', SERIES: 'seriya', SERIYA: 'seriya',
  ACT_TYPE: 'tur', WORK_NAME: 'work_name', START_DATE: 'start_date', END_DATE: 'end_date', PDF_URL: 'pdf_url',
  PROGRESS: 'progress', PROJECT_DOC: 'project_doc', MATERIAL: 'material', DEVIATION: 'deviation', NEXT_WORK: 'next_work',
};
const TUR: Record<string, string> = { aosr: 'aosr', 'аоср': 'aosr', ustanovka: 'ustanovka', 'ау': 'ustanovka', sinov: 'sinov', 'испытание': 'sinov' };

const kalit = (s: unknown) => String(s ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');

export type ReestrOqish = { qatorlar: GeneratorQator[]; sarlavhaQatori: number; ustunlar: string[]; tashlangan: number };

export function reestrdanQatorlar(jadval: readonly (readonly unknown[])[]): ReestrOqish {
  const sarlavhaQatori = jadval.findIndex((q) => q.some((c) => kalit(c) === 'ACT_ID'));
  if (sarlavhaQatori < 0) return { qatorlar: [], sarlavhaQatori: -1, ustunlar: [], tashlangan: 0 };
  const xarita = jadval[sarlavhaQatori].map((c) => USTUN[kalit(c)] ?? null);
  const qatorlar: GeneratorQator[] = [];
  let tashlangan = 0;
  for (const q of jadval.slice(sarlavhaQatori + 1)) {
    const o: GeneratorQator = {};
    xarita.forEach((k, i) => {
      if (!k) return;
      const v = String(q[i] ?? '').trim();
      if (!v) return;
      if (k === 'tur') { const tur = TUR[v.toLowerCase()]; if (tur) o.tur = tur; return; }
      o[k] = v;
    });
    if (!Object.keys(o).length) continue;
    if (!o.act_id && !o.act_number) { tashlangan++; continue; }
    qatorlar.push(o);
  }
  return { qatorlar, sarlavhaQatori, ustunlar: [...new Set(xarita.filter((k): k is keyof GeneratorQator => !!k))], tashlangan };
}

/** Excel kun raqami (1900 tizimi) -> yyyy-mm-dd; sana ustunlarida son kelsa ishlatiladi. */
export function excelSana(n: number): string | null {
  if (!Number.isFinite(n) || n < 1 || n > 2958465) return null;
  const d = new Date(Math.round((n - 25569) * 86400000));
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** Oddiy CSV (vergul yoki nuqtali vergul, qo'shtirnoqli maydonlar) -> jadval. */
export function csvJadval(matn: string): string[][] {
  const birinchi = matn.split(/\r?\n/, 1)[0] ?? '';
  const ajr = (birinchi.match(/;/g)?.length ?? 0) > (birinchi.match(/,/g)?.length ?? 0) ? ';' : ',';
  const jadval: string[][] = [];
  let qator: string[] = []; let maydon = ''; let qoshtirnoq = false;
  for (let i = 0; i < matn.length; i++) {
    const c = matn[i];
    if (qoshtirnoq) {
      if (c === '"' && matn[i + 1] === '"') { maydon += '"'; i++; }
      else if (c === '"') qoshtirnoq = false;
      else maydon += c;
    } else if (c === '"') qoshtirnoq = true;
    else if (c === ajr) { qator.push(maydon); maydon = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && matn[i + 1] === '\n') i++;
      qator.push(maydon); jadval.push(qator); qator = []; maydon = '';
    } else maydon += c;
  }
  if (maydon || qator.length) { qator.push(maydon); jadval.push(qator); }
  return jadval;
}

/** Sana ustunlaridagi Excel sonlarini matnga aylantiradi (sarlavha qatoridan keyin). */
function sanalarniTuzat(jadval: unknown[][]): unknown[][] {
  const s = jadval.findIndex((q) => q.some((c) => kalit(c) === 'ACT_ID'));
  if (s < 0) return jadval;
  const sanaUstun = jadval[s].map((c) => kalit(c) === 'START_DATE' || kalit(c) === 'END_DATE');
  return jadval.map((q, r) => (r <= s ? q : q.map((c, i) => (sanaUstun[i] && typeof c === 'number' ? excelSana(c) ?? c : c))));
}

/** xlsx / csv fayl (brauzerda) -> REYESTR varag'i (nomi REYESTR bo'lsa o'sha, aks holda ACT_ID li birinchi varaq). */
export async function reestrFayldan(fayl: File): Promise<ReestrOqish> {
  const bosh: ReestrOqish = { qatorlar: [], sarlavhaQatori: -1, ustunlar: [], tashlangan: 0 };
  if (/\.csv$/i.test(fayl.name)) return reestrdanQatorlar(csvJadval(await fayl.text()));
  const { readXlsx } = await import('./f2-import-parse/xlsxReader'); // loyihaning yagona Excel o'quvchisi
  const kitob = await readXlsx(await fayl.arrayBuffer());
  const varaqlar = [...kitob.sheets].sort((a, b) => Number(kalit(b.name) === 'REYESTR') - Number(kalit(a.name) === 'REYESTR'));
  for (const v of varaqlar) {
    const r = reestrdanQatorlar(sanalarniTuzat(v.rows as unknown[][]));
    if (r.sarlavhaQatori >= 0) return r;
  }
  return bosh;
}
