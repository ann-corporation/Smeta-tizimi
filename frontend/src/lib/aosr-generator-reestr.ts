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

/** xlsx / csv fayl (brauzerda) -> REYESTR varag'i (nomi REYESTR bo'lsa o'sha, aks holda ACT_ID li birinchi varaq). */
export async function reestrFayldan(fayl: File): Promise<ReestrOqish> {
  const XLSX = await import('xlsx');
  const kitob = XLSX.read(await fayl.arrayBuffer(), { type: 'array', cellDates: false });
  const nomlar = [...kitob.SheetNames].sort((a, b) => Number(kalit(b) === 'REYESTR') - Number(kalit(a) === 'REYESTR'));
  for (const nom of nomlar) {
    const jadval = XLSX.utils.sheet_to_json<unknown[]>(kitob.Sheets[nom], { header: 1, raw: false, dateNF: 'yyyy-mm-dd', defval: '' });
    const r = reestrdanQatorlar(jadval);
    if (r.sarlavhaQatori >= 0) return r;
  }
  return { qatorlar: [], sarlavhaQatori: -1, ustunlar: [], tashlangan: 0 };
}
