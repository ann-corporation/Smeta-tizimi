/**
 * `aosr` toolining `amal:"eksport"`: АОСР ni egasining АКТ shabloniga (xlsx; ШНК 3.01.01-22 Прил.6) chiqarish.
 * Dvigatel — frontend/src/lib/aosr-shablon (sayt bilan YAGONA). Arzon: faqat tanlangan aktlarning o'z qatorlari (bitta SELECT, `id = any`),
 * hajm/lab ilovalari o'qilmaydi. Standart PREVIEW (hech narsa yozilmaydi); `tasdiq:true` — fayl(lar) `papka` ga yoziladi
 * (bitta akt — xlsx; bir nechta — har biri alohida xlsx + `AOSR_paket.zip`). PDF — saytda (jsPDF dvigateli MCP ga kiritilmagan).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Mijoz } from '../db';
import { aosrFaylNomi, aosrShablonXlsx, aosrShablonZip, type AosrKirish } from '../frontend';
import { azoTekshir } from './ish-oqimi';
import { faylNomiTozala, standartPapka } from './hujjat';

export type EksportKirish = { aosr_id?: number; aosr_ids?: number[]; obyekt_id?: number; papka?: string; tasdiq?: boolean; dry_run?: boolean; sanasiz?: boolean; format?: 'xlsx' | 'pdf' };

type Satr = {
  id: number; kompaniya_id: number; obyekt_id: number; obyekt: string | null; tur: AosrKirish['tur']; raqam: string | null; sana: string | null;
  ish_nomi: string | null; ish_tavsifi: string | null; boshlanish_sana: string | null; tugash_sana: string | null;
  blank_varianti: 'subpudratchili' | 'subpudratchisiz'; loyiha_tashkiloti: string | null; loyiha_hujjati: string | null; materiallar: string | null;
  chetlanishlar: string | null; keyingi_ishlar: string | null; komissiya: AosrKirish['komissiya'] | null; holat: string; kompaniya_nom: string | null;
  seriya_nom?: string | null; sinov?: AosrKirish['sinov']; asos_raqam?: string | null;
};

/** DB satri -> eksport kirishi. Yangi maydon (yadro filiali) — shu yerda va `katak-xarita.ts` da bitta qator. */
export const satrdanKirish = (s: Satr): AosrKirish => ({
  tur: s.tur, raqam: s.raqam, sana: s.sana, ishNomi: s.ish_nomi, obyektNomi: s.obyekt, ishTavsifi: s.ish_tavsifi, smoNomi: s.kompaniya_nom,
  loyihaTashkiloti: s.loyiha_tashkiloti, loyihaHujjati: s.loyiha_hujjati, materiallar: s.materiallar, chetlanishlar: s.chetlanishlar,
  boshlanishSana: s.boshlanish_sana, tugashSana: s.tugash_sana, keyingiIshlar: s.keyingi_ishlar, blankVarianti: s.blank_varianti,
  komissiya: Array.isArray(s.komissiya) ? s.komissiya : [],
  seriyaNom: s.seriya_nom ?? null, sinov: s.sinov ?? null, asosRaqam: s.asos_raqam ?? null,
});

export async function aosrEksport(
  mu: { aktorKerak(): number; kompaniyaDoira?: number[] | null; oqish<T>(f: (m: Mijoz) => Promise<T>): Promise<T> },
  a: EksportKirish,
) {
  const aktor = mu.aktorKerak();
  if (a.format === 'pdf') throw new Error('FORMAT_PDF_SAYTDA: PDF saytda (АОСР sahifasi > PDF) chiqariladi; MCP faqat xlsx beradi.');
  const idlar = [...new Set([...(a.aosr_ids ?? []), ...(a.aosr_id != null ? [a.aosr_id] : [])])];
  if (!idlar.length) throw new Error('amal="eksport" uchun `aosr_id` yoki `aosr_ids` majburiy (ko\'pi bilan 100).');
  if (idlar.length > 100) throw new Error('amal="eksport": bir chaqiruvda ko\'pi bilan 100 akt.');
  const satrlar = (await mu.oqish((m) => m.query<Satr>(
    `select r.id, r.kompaniya_id, r.obyekt_id, r.obyekt, r.tur, r.raqam, r.sana::text as sana, r.ish_nomi, r.ish_tavsifi,
            r.boshlanish_sana::text as boshlanish_sana, r.tugash_sana::text as tugash_sana, r.blank_varianti, r.loyiha_tashkiloti, r.loyiha_hujjati,
            r.materiallar, r.chetlanishlar, r.keyingi_ishlar, r.komissiya, r.holat, k.nom as kompaniya_nom,
            r.seriya_nom, to_jsonb(sv) - 'kompaniya_id' - 'aosr_id' as sinov, asos.raqam as asos_raqam
       from public.t2_aosr_reestr_v2 r left join public.t2_kompaniya k on k.id = r.kompaniya_id
       left join public.t2_aosr_sinov sv on sv.aosr_id = r.id
       left join public.t2_aosr asos on asos.id = r.asos_aosr_id
      where r.id = any($1::bigint[])`, [idlar]))).rows;
  const topilgan = new Map(satrlar.map((s) => [Number(s.id), s]));
  const rad: Array<{ aosr_id: number; sabab: string }> = [];
  const yaroqli: Satr[] = [];
  const tekshirilgan = new Set<number>();
  for (const id of idlar) {
    const s = topilgan.get(id);
    if (!s) { rad.push({ aosr_id: id, sabab: 'topilmadi' }); continue; }
    const kid = Number(s.kompaniya_id);
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) { rad.push({ aosr_id: id, sabab: 'RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q' }); continue; }
    if (!tekshirilgan.has(kid)) { await mu.oqish((m) => azoTekshir(m, kid, aktor)); tekshirilgan.add(kid); }
    if (s.holat === 'bekor') { rad.push({ aosr_id: id, sabab: 'akt bekor qilingan' }); continue; }
    yaroqli.push(s);
  }
  const kirishlar = yaroqli.map(satrdanKirish);
  const tasdiq = a.tasdiq === true && a.dry_run !== true;
  const sanasiz = a.sanasiz === true;
  const faylNomlari = kirishlar.map((k) => aosrFaylNomi(k.obyektNomi, k.raqam, sanasiz ? null : k.sana));
  const natija: Record<string, unknown> = {
    rejim: tasdiq ? 'tasdiq (fayl yoziladi)' : 'preview (hech narsa yozilmadi) — yozish uchun tasdiq:true',
    shablon: 'АКТ (ШНК 3.01.01-22 Прил.6): ' + [...new Set(kirishlar.map((k) => (k.blankVarianti === 'subpudratchili' ? 'subpudratchili (TPL_WITH_SUB)' : 'subpudratchisiz (TEMPLATE_NO_SUB_SHEET)')))].join(', '),
    aktlar: yaroqli.map((s, i) => ({ aosr_id: Number(s.id), raqam: s.raqam, tur: s.tur, variant: s.blank_varianti, fayl: faylNomlari[i], sana_bor: !!(s.sana || s.tugash_sana) })),
    rad_etilgan: rad,
    eslatma: 'Token MCP da yechilmaydi (faqat lokal fayl); saytdagi eksport token bilan beriladi.',
  };
  if (!tasdiq || !kirishlar.length) return natija;
  const papka = path.resolve(a.papka ?? standartPapka());
  await fs.mkdir(papka, { recursive: true });
  const yozildi: string[] = [];
  if (kirishlar.length === 1) {
    const yol = path.join(papka, faylNomiTozala(faylNomlari[0]));
    await fs.writeFile(yol, aosrShablonXlsx(sanasiz ? { ...kirishlar[0], sana: null, boshlanishSana: null, tugashSana: null } : kirishlar[0]));
    yozildi.push(yol);
  } else {
    const { zip, fayllar } = aosrShablonZip(kirishlar, { sanasiz });
    const yol = path.join(papka, 'AOSR_paket.zip');
    await fs.writeFile(yol, zip);
    yozildi.push(yol);
    natija.zip_ichida = fayllar;
  }
  return { ...natija, papka, yozildi };
}
