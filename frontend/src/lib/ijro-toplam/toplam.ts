/**
 * ijro-toplam/toplam.ts — obyekt IJRO HUJJATLARI REESTRI: tizimda BOR yozuvlardan bitta ro'yxat, topshirish papkasi tartibida.
 * Sof mantiq (tarmoq yo'q, pul yo'q). Hech narsa o'ylab topilmaydi: manba o'qilmasa — «o'qilmadi» (bo'sh bo'lim emas),
 * bog'lanish yo'q bo'lsa — «bog'lanmagan». Hujjatdagi nomlar ruscha, ekran kalitlari o'zbekcha (t()).
 */
import type { AosrV2, LabProtokol } from '../../api/t2-ijro';
import type { ToplamKorinishi } from '../../api/t2-loyihachi';
import { imzoHolati, qoralamaSababi } from '../aosr-hayot';
import type { FotoElement } from '../foto-dalil';
import type { JurnalQisqa } from '../jurnallar/reestr';
import { labVaraqlari } from '../laboratoriya/varaqlar';
import { amaldami } from '../loyihachi/chizma-ruxsat';
import type { Kamchilik } from '../nuqson/royxat';
import type { GeodezYozuv, NazoratYozuv, SxemaYozuv } from '../quruvchi/sifat';
import { PPR_TUR_RU, type PprYozuv } from '../quruvchi/sifat-reja';
import type { RazdelInfo } from '../razdel-xaritasi';
import { TUR_RU, type RuxsatQator } from '../ruxsat/ruxsat';

export type BolimKod = 'aosr' | 'oraliq' | 'sinov' | 'sxema' | 'geodez' | 'lab' | 'sertifikat' | 'chizma' | 'jurnal' | 'remark' | 'akt' | 'foto' | 'ruxsat' | 'ppr';
/** Topshirish papkasi tartibi: ekran nomi (t() kaliti), hujjatdagi ruscha nom. Papka raqami = tartib o'rni. */
export const BOLIMLAR: ReadonlyArray<{ kod: BolimKod; nom: string; ru: string }> = [
  { kod: 'aosr', nom: 'Yashirin ishlar dalolatnomalari (AOSR)', ru: 'Акты освидетельствования скрытых работ' },
  { kod: 'oraliq', nom: 'Muhim konstruksiyalarni oraliq qabul dalolatnomalari', ru: 'Акты промежуточной приемки ответственных конструкций' },
  { kod: 'sinov', nom: 'Sinov va o‘rnatish dalolatnomalari', ru: 'Акты испытаний и монтажа' },
  { kod: 'sxema', nom: 'Ijro sxemalari', ru: 'Исполнительные схемы' },
  { kod: 'geodez', nom: 'Geodezik aktlar', ru: 'Геодезические акты' },
  { kod: 'lab', nom: 'Laboratoriya protokollari', ru: 'Протоколы лабораторных испытаний' },
  { kod: 'sertifikat', nom: 'Material pasportlari va sertifikatlari', ru: 'Паспорта и сертификаты на материалы' },
  { kod: 'chizma', nom: 'Ishga ruxsat berilgan chizmalar', ru: 'Рабочие чертежи, выданные в производство работ' },
  { kod: 'jurnal', nom: 'Ish jurnallari', ru: 'Журналы производства работ' },
  { kod: 'remark', nom: 'Nazorat remarklari va ularning yopilishi', ru: 'Замечания надзора и их устранение' },
  { kod: 'akt', nom: 'Bajarilgan ish aktlari (F-2, F-3)', ru: 'Акты выполненных работ (Ф-2, Ф-3)' },
  { kod: 'foto', nom: 'Fotodalillar', ru: 'Фотофиксация работ' },
  { kod: 'ruxsat', nom: 'Ruxsatnomalar va texnik shartlar', ru: 'Разрешительные документы и технические условия' },
  { kod: 'ppr', nom: 'PPR va texnologik kartalar', ru: 'Проекты производства работ и технологические карты' },
];
const TARTIB: ReadonlyMap<BolimKod, number> = new Map(BOLIMLAR.map((b, i) => [b.kod, i]));
export const bolimPapkasi = (kod: BolimKod): string => {
  const i = TARTIB.get(kod) ?? 0;
  return `${String(i + 1).padStart(2, '0')}_${BOLIMLAR[i].ru.replace(/[^\p{L}\p{N}-]+/gu, '_').replace(/_+$/, '')}`;
};

export type Holat = 'bor' | 'imzolanmagan' | 'yoq';
export const HOLAT_NOM: Record<Holat, string> = { bor: 'bor', imzolanmagan: 'imzolanmagan', yoq: 'yo‘q' };

export type Belgi =
  | 'skan_yoq' | 'qogozda' | 'qoralama' | 'mos_emas' | 'kutilmoqda' | 'sertifikatsiz' | 'rad' | 'ruxsatsiz' | 'ochiq' | 'tekshiruvda'
  | 'fayl_yoq' | 'muddati_otgan' | 'ariza' | 'tayyorlanmoqda' | 'almashtirilgan';
export const BELGI_NOM: Record<Belgi, { uz: string; ru: string }> = {
  skan_yoq: { uz: 'imzo belgisi bor, skan yo‘q', ru: 'отметка о подписи, скана нет' },
  qogozda: { uz: 'qog‘ozda imzolangan', ru: 'подписан на бумаге' },
  qoralama: { uz: 'qoralama, imzolanmagan', ru: 'не подписан' },
  mos_emas: { uz: 'natija mos emas', ru: 'результат не соответствует' },
  kutilmoqda: { uz: 'natija kutilmoqda', ru: 'результат ожидается' },
  sertifikatsiz: { uz: 'sifat hujjati kiritilmagan', ru: 'нет документа о качестве' },
  rad: { uz: 'rad etilgan', ru: 'отклонено' },
  ruxsatsiz: { uz: 'ishga ruxsat berilmagan', ru: 'не выдан в производство работ' },
  ochiq: { uz: 'bartaraf etilmagan', ru: 'не устранено' },
  tekshiruvda: { uz: 'bajarildi, tasdiq kutilmoqda', ru: 'устранено, ожидает подтверждения' },
  fayl_yoq: { uz: 'fayl biriktirilmagan', ru: 'файл не приложен' },
  muddati_otgan: { uz: 'muddati o‘tgan', ru: 'срок действия истек' },
  ariza: { uz: 'ariza bosqichida', ru: 'на стадии заявления' },
  tayyorlanmoqda: { uz: 'hujjat tayyorlanmoqda', ru: 'документ готовится' },
  almashtirilgan: { uz: 'yangi reviziya bilan almashtirilgan', ru: 'заменён новой ревизией' },
};

/** Aktga nima yetishmaydi (lib/ijro-toplam/akt-kamchilik). `soni` — nechta material/ish; `matn` — sinov turlari (ruscha). */
export type AktYetishmas = { kod: 'imzo' | 'sxema' | 'sertifikat' | 'protokol' | 'hajm_ortiq' | 'hajm_kam' | 'hajm_nomalum'; soni?: number; matn?: string };
export const AKT_YETISHMAS_NOM: Record<AktYetishmas['kod'], { uz: string; ru: string }> = {
  imzo: { uz: 'imzo yo‘q', ru: 'нет подписи' },
  sxema: { uz: 'ijro sxemasi yo‘q', ru: 'нет исполнительной схемы' },
  sertifikat: { uz: 'material sifat hujjati yo‘q', ru: 'нет документа о качестве материала' },
  protokol: { uz: 'laboratoriya protokoli yo‘q', ru: 'нет протокола испытаний' },
  hajm_ortiq: { uz: 'fakt akt hajmidan kam', ru: 'объём по акту больше фактического' },
  hajm_kam: { uz: 'fakt akt hajmidan ko‘p', ru: 'объём по акту меньше фактического' },
  hajm_nomalum: { uz: 'akt hajmi noma’lum', ru: 'объём в акте не указан' },
};
export const yetishmasMatni = (y: AktYetishmas, til: 'uz' | 'ru', tr: (s: string) => string = (s) => s): string =>
  `${tr(AKT_YETISHMAS_NOM[y.kod][til])}${y.matn ? ` (${y.matn})` : y.soni != null && y.soni > 1 ? ` (${y.soni})` : ''}`;

export type YozuvFayl = { documentId: number; nom: string };
export type Yozuv = {
  kalit: string; bolim: BolimKod; nom: string; raqam: string | null; sana: string | null; holat: Holat; belgilar: Belgi[];
  /** Bog'langan smeta qatorlari. Bo'sh — qator bilan bog'lanmagan (yoki obyekt darajasidagi hujjat). */
  qatorIds: number[];
  /** Protokolning mavjud akt bog'lari (bog'lashda saqlab qolinadi). */
  aosrIds?: number[];
  /** Manbada razdel to'g'ridan yozilgan bo'lsa (fotodalil). */
  razdelId?: number | null;
  fayllar: YozuvFayl[];
  /** Faqat aktlarda: nima yetishmaydi. */
  yetishmaydi?: AktYetishmas[];
  /** Hujjat yasaladigan/yuritiladigan ekran. */
  havola: string;
};

/** Qo'shimcha manba: o'qildi (massiv) yoki o'qilmadi (sabab). */
export type Olingan<T> = { ok: true; q: T } | { ok: false; sabab: string };
export type F2Qisqa = { id: number; raqam: string | null; oy: string; holat: string; lifecycle_status?: string | null; hujjat_id?: number | null };
export type F3Qisqa = { id: number; raqam: string | null; davr_boshi: string | null; davr_oxiri: string | null; holat: string };
export type AosrFayl = { aosr_id: number; document_id: number; tur: 'pdf' | 'skan'; imzolangan: boolean; fayl: string | null };

export type Manbalar = {
  aosr: Olingan<AosrV2[]>;
  aosrFayl: Olingan<AosrFayl[]>;
  aosrBog: ReadonlyMap<number, readonly number[]>;
  lab: Olingan<LabProtokol[]>;
  sxema: Olingan<SxemaYozuv[]>;
  geodez: Olingan<GeodezYozuv[]>;
  nazorat: Olingan<NazoratYozuv[]>;
  chizma: Olingan<ToplamKorinishi[]>;
  remark: Olingan<Kamchilik[]>;
  f2: Olingan<F2Qisqa[]>;
  f3: Olingan<F3Qisqa[]>;
  foto: Olingan<FotoElement[]>;
  ruxsat: Olingan<RuxsatQator[]>;
  /** Ish jurnallari (ixtiyoriy manba). */
  jurnal?: Olingan<JurnalQisqa[]>;
  /** PPR va texnologik kartalar (ixtiyoriy manba; bazada yoqilmagan bo'lsa berilmaydi). */
  ppr?: Olingan<PprYozuv[]>;
};

export type ManbaKod = Exclude<keyof Manbalar, 'aosrBog'>;
export const MANBA_BOLIM: Record<ManbaKod, BolimKod[]> = {
  aosr: ['aosr', 'oraliq', 'sinov'], aosrFayl: ['aosr', 'oraliq', 'sinov'], lab: ['lab'], sxema: ['sxema'], geodez: ['geodez'], nazorat: ['sertifikat'],
  chizma: ['chizma'], remark: ['remark'], f2: ['akt'], f3: ['akt'], foto: ['foto'], ruxsat: ['ruxsat'], jurnal: ['jurnal'], ppr: ['ppr'],
};
export function oqilmaganlar(m: Manbalar): Array<{ manba: ManbaKod; bolimlar: BolimKod[]; sabab: string }> {
  return (Object.keys(MANBA_BOLIM) as ManbaKod[]).flatMap((k) => { const x = m[k]; return !x || x.ok ? [] : [{ manba: k, bolimlar: MANBA_BOLIM[k], sabab: x.sabab }]; });
}

const olish = <T,>(x: Olingan<T[]>): T[] => (x.ok ? x.q : []);
const kun = (v: string | null | undefined): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const bitta = (id: number | null | undefined, nom: string | null | undefined, zaxira: string): YozuvFayl[] => (id ? [{ documentId: Number(id), nom: nom || zaxira }] : []);

export function reestrYig(m: Manbalar, aktYetishmas?: ReadonlyMap<number, AktYetishmas[]>): Yozuv[] {
  const bog = m.aosrBog;
  const aosrFayl = new Map<number, AosrFayl[]>();
  for (const f of olish(m.aosrFayl)) { const l = aosrFayl.get(f.aosr_id) ?? []; l.push(f); aosrFayl.set(f.aosr_id, l); }
  const qatorlar = (aosrId: number | null | undefined, qatorId?: number | null): number[] =>
    [...new Set([...(qatorId ? [qatorId] : []), ...(aosrId ? bog.get(aosrId) ?? [] : [])])];
  const out: Yozuv[] = [];

  for (const a of olish(m.aosr)) {
    if (a.holat === 'bekor') continue;
    const fayllar = (aosrFayl.get(a.id) ?? []).slice().sort((x, y) => Number(y.tur === 'skan') - Number(x.tur === 'skan'))
      .map((f) => ({ documentId: f.document_id, nom: f.fayl || `АОСР-${a.raqam ?? a.id}.pdf` }));
    const skansiz = imzoHolati(a) === 'skan_yoq';
    const imzolangan = (a.holat === 'tasdiqlangan' || a.holat === 'qogoz') && !skansiz && !qoralamaSababi(a);
    const belgilar: Belgi[] = [];
    if (skansiz) belgilar.push('skan_yoq'); else if (!imzolangan) belgilar.push('qoralama'); else if (a.holat === 'qogoz') belgilar.push('qogozda');
    if (m.aosrFayl.ok && !fayllar.length) belgilar.push('fayl_yoq');
    out.push({
      kalit: `aosr:${a.id}`, bolim: a.tur === 'oraliq_qabul' ? 'oraliq' : a.tur === 'sinov' || a.tur === 'ustanovka' ? 'sinov' : 'aosr',
      nom: a.ish_nomi?.trim() || 'Наименование работ не указано', raqam: a.raqam, sana: kun(a.sana), holat: imzolangan ? 'bor' : 'imzolanmagan', belgilar,
      qatorIds: qatorlar(a.id), fayllar, havola: `/admin/aosr?obyekt=${a.obyekt_id}&akt=${a.id}`, ...(aktYetishmas?.has(a.id) ? { yetishmaydi: aktYetishmas.get(a.id) } : {}),
    });
  }
  for (const l of olish(m.lab)) {
    if (l.holat === 'bekor') continue;
    const varaqlar = labVaraqlari(l);
    const fayllar = varaqlar.map((id, i) => ({ documentId: id, nom: i ? `Протокол-${l.raqam}_лист-${i + 1}.pdf` : `Протокол-${l.raqam}.pdf` }));
    const belgilar: Belgi[] = l.natija === 'mos' ? [] : [l.natija];
    if (!fayllar.length) belgilar.push('fayl_yoq');
    out.push({
      kalit: `lab:${l.id}`, bolim: 'lab', nom: [l.konstruksiya, l.marka].filter(Boolean).join(', ') || l.laboratoriya || 'Протокол испытаний',
      raqam: l.raqam, sana: kun(l.sana), holat: l.natija === 'kutilmoqda' ? 'imzolanmagan' : 'bor', belgilar,
      qatorIds: [...new Set([...l.qator_ids, ...l.aosr_ids.flatMap((id) => [...(bog.get(id) ?? [])])])], fayllar, havola: '/admin/aosr', aosrIds: l.aosr_ids,
    });
  }
  for (const s of olish(m.sxema)) {
    const fayllar = bitta(s.documentId, s.fayl, `Схема-${s.raqam ?? s.id}.pdf`);
    out.push({
      kalit: `sxema:${s.id}`, bolim: 'sxema', nom: s.nom, raqam: s.raqam, sana: kun(s.sana), holat: s.tekshirdi ? 'bor' : 'imzolanmagan',
      belgilar: [...(s.tekshirdi ? [] : ['qoralama' as const]), ...(fayllar.length ? [] : ['fayl_yoq' as const])],
      qatorIds: qatorlar(s.aosrId, s.qatorId), fayllar, havola: '/admin/maydon?tab=ijro',
    });
  }
  for (const g of olish(m.geodez)) {
    const fayllar = bitta(g.documentId, g.fayl, `Геодезический-акт-${g.raqam}.pdf`);
    out.push({
      kalit: `geodez:${g.id}`, bolim: 'geodez', nom: g.joy || 'Геодезический акт', raqam: g.raqam, sana: kun(g.sana),
      holat: fayllar.length ? 'bor' : 'imzolanmagan', belgilar: fayllar.length ? [] : ['fayl_yoq'],
      qatorIds: qatorlar(g.aosrId, g.qatorId), fayllar, havola: '/admin/maydon?tab=geodezist',
    });
  }
  for (const n of olish(m.nazorat)) {
    const fayllar = bitta(n.documentId, n.fayl, `Сертификат-${n.sertifikatRaqam ?? n.id}.pdf`);
    const hujjatBor = !!(n.sertifikatRaqam || fayllar.length);
    const belgilar: Belgi[] = [];
    if (n.natija === 'rad') belgilar.push('rad');
    if (!hujjatBor) belgilar.push('sertifikatsiz'); else if (!fayllar.length) belgilar.push('fayl_yoq');
    out.push({
      kalit: `nazorat:${n.id}`, bolim: 'sertifikat', nom: n.nomi, raqam: n.sertifikatRaqam, sana: kun(n.sertifikatSana ?? n.kirimSana),
      holat: hujjatBor ? 'bor' : 'yoq', belgilar, qatorIds: n.qatorId ? [n.qatorId] : [], fayllar, havola: '/admin/maydon?tab=kirish',
    });
  }
  for (const c of olish(m.chizma)) {
    const r = c.revizyalar.filter((x) => amaldami(x, c.egasi)).sort((a, b) => b.revizya - a.revizya)[0];
    const fayllar = r ? bitta(r.document_id, r.fayl, `${c.marka}-${c.varaq}.pdf`) : [];
    out.push({
      kalit: `chizma:${c.id}`, bolim: 'chizma', nom: [c.marka, c.nom].filter(Boolean).join(' — '), raqam: r ? `${c.varaq}, рев. ${r.revizya}` : c.varaq,
      sana: kun(r?.ruxsat_vaqti), holat: r ? 'bor' : 'yoq', belgilar: !r ? ['ruxsatsiz'] : fayllar.length ? [] : ['fayl_yoq'],
      qatorIds: [], fayllar, havola: '/admin/loyihachi',
    });
  }
  for (const k of olish(m.remark)) {
    if (k.holat === 'rad') continue;
    out.push({
      kalit: k.kalit, bolim: 'remark', nom: k.sarlavha, raqam: null, sana: k.sana,
      holat: k.holat === 'yopilgan' ? 'bor' : k.holat === 'tekshiruvda' ? 'imzolanmagan' : 'yoq',
      belgilar: k.holat === 'yopilgan' ? [] : [k.holat === 'tekshiruvda' ? 'tekshiruvda' : 'ochiq'],
      qatorIds: k.qatorId ? [k.qatorId] : [], fayllar: [], havola: k.havola,
    });
  }
  for (const a of olish(m.f2)) {
    const l = a.lifecycle_status ?? a.holat;
    if (/cancel|bekor|superseded|rejected|rad/i.test(String(l))) continue;
    const tasdiq = /^(approved|tasdiqlandi|tasdiqlangan)$/i.test(String(l));
    const fayllar = bitta(a.hujjat_id, null, `Ф-2-${a.raqam ?? a.id}.xlsx`);
    out.push({
      kalit: `f2:${a.id}`, bolim: 'akt', nom: 'Акт выполненных работ Ф-2', raqam: a.raqam, sana: kun(a.oy), holat: tasdiq ? 'bor' : 'imzolanmagan',
      belgilar: tasdiq ? [] : ['qoralama'], qatorIds: [], fayllar, havola: `/admin/f2?akt=${a.id}`,
    });
  }
  for (const f of olish(m.f3)) {
    if (/cancel|bekor|rejected|rad/i.test(f.holat)) continue;
    const tasdiq = /^(approved|tasdiqlandi|tasdiqlangan|certified)$/i.test(f.holat);
    out.push({
      kalit: `f3:${f.id}`, bolim: 'akt', nom: 'Справка о стоимости работ Ф-3', raqam: f.raqam, sana: kun(f.davr_oxiri), holat: tasdiq ? 'bor' : 'imzolanmagan',
      belgilar: tasdiq ? [] : ['qoralama'], qatorIds: [], fayllar: [], havola: '/admin/nakopitelniy',
    });
  }
  /* Fotodalil: bir kun va bir razdel suratlari — bitta yozuv. */
  const foto = new Map<string, FotoElement[]>();
  for (const f of olish(m.foto)) { const k = `${f.sana}:${f.razdel_id ?? 0}`; const l = foto.get(k) ?? []; l.push(f); foto.set(k, l); }
  for (const [k, l] of foto) {
    out.push({
      kalit: `foto:${k}`, bolim: 'foto', nom: `Фотофиксация${l[0].razdel_nom ? `: ${l[0].razdel_nom}` : ''} (${l.length} фото)`, raqam: null, sana: kun(l[0].sana),
      holat: 'bor', belgilar: [], qatorIds: [], razdelId: l[0].razdel_id,
      fayllar: l.map((f) => ({ documentId: f.document_id, nom: f.original_filename || `foto-${f.id}.jpg` })), havola: '/admin/foto',
    });
  }
  for (const r of olish(m.ruxsat)) {
    if (r.holat === 'bekor') continue;
    const fayllar = bitta(r.fayl_id, r.fayl_nom, `Разрешение-${r.raqam ?? r.id}.pdf`);
    const belgilar: Belgi[] = [];
    if (r.holat === 'rad') belgilar.push('rad');
    if (r.holat === 'ariza') belgilar.push('ariza');
    if (r.holat === 'tayyorlanmoqda') belgilar.push('tayyorlanmoqda');
    if (r.holat_hosila === 'muddati_otgan') belgilar.push('muddati_otgan');
    if (!fayllar.length) belgilar.push('fayl_yoq');
    out.push({
      kalit: `ruxsat:${r.id}`, bolim: 'ruxsat', nom: [TUR_RU[r.tur] ?? 'Разрешительный документ', r.beruvchi_nom].filter(Boolean).join(' — '), raqam: r.raqam, sana: kun(r.sana),
      holat: r.holat === 'amalda' ? 'bor' : r.holat === 'ariza' ? 'imzolanmagan' : 'yoq', belgilar, qatorIds: [], fayllar, havola: `/admin/obyektlar/${r.obyekt_id}`,
    });
  }
  for (const p of m.ppr ? olish(m.ppr) : []) {
    const fayllar = bitta(p.documentId, p.fayl, `${p.tur === 'ppr' ? 'ППР' : 'Техкарта'}-${p.raqam}.pdf`);
    const imzoli = p.holat !== 'qoralama';
    out.push({
      kalit: `ppr:${p.id}`, bolim: 'ppr', nom: `${PPR_TUR_RU[p.tur]}: ${p.nom}`, raqam: p.reviziya ? `${p.raqam}, рев. ${p.reviziya}` : p.raqam, sana: p.tasdiqSana, holat: imzoli ? 'bor' : 'imzolanmagan',
      belgilar: [...(imzoli ? [] : ['qoralama' as const]), ...(p.holat === 'almashtirilgan' ? ['almashtirilgan' as const] : []), ...(fayllar.length ? [] : ['fayl_yoq' as const])],
      qatorIds: p.ishlar, fayllar, havola: '/admin/maydon?tab=reja',
    });
  }
  for (const j of m.jurnal ? olish(m.jurnal) : []) {
    out.push({
      kalit: `jurnal:${j.tur}`, bolim: 'jurnal', nom: `${j.nom} (записей: ${j.soni})`, raqam: null, sana: kun(j.sana), holat: j.tasdiqsiz ? 'imzolanmagan' : 'bor',
      belgilar: j.tasdiqsiz ? ['qoralama'] : [], qatorIds: j.qatorIds, fayllar: [], havola: '/admin/maydon?tab=jurnal',
    });
  }
  /* Kirish nazorati jurnali: ombor kirimidagi yozuvlardan (alohida kiritilmaydi). */
  const kirish = olish(m.nazorat);
  if (kirish.length) out.push({
    kalit: 'jurnal:kirish', bolim: 'jurnal', nom: `Журнал входного контроля материалов (записей: ${kirish.length})`, raqam: null, sana: kun(kirish.map((n) => n.kirimSana).sort()[kirish.length - 1]),
    holat: 'bor', belgilar: [], qatorIds: [...new Set(kirish.map((n) => n.qatorId).filter((x): x is number => x != null))], fayllar: [], havola: '/admin/maydon?tab=kirish',
  });
  return out.sort((a, b) => (TARTIB.get(a.bolim)! - TARTIB.get(b.bolim)!) || (a.sana ?? '9999').localeCompare(b.sana ?? '9999')
    || (a.raqam ?? '').localeCompare(b.raqam ?? '', 'ru', { numeric: true }) || a.kalit.localeCompare(b.kalit));
}

/** Yozuvning razdellari (bog'langan ishlar orqali). Bo'sh — razdel bilan bog'lanmagan. */
export function yozuvRazdellari(y: Yozuv, xarita: ReadonlyMap<number, RazdelInfo>): number[] {
  if (y.razdelId) return [y.razdelId];
  return [...new Set(y.qatorIds.map((id) => xarita.get(id)?.id).filter((x): x is number => x != null))];
}

/** `ichida` — tanlangan razdel va uning pastki razdellari (razdelAvlodlari); berilmasa faqat razdelId o'zi. */
export type Suzgich = { razdelId: number | null; dan: string | null; gacha: string | null; ichida?: ReadonlySet<number> };
export type Suzilgan = { yozuvlar: Yozuv[]; /** Filtr tufayli ko'rinmayotgan sanasiz / razdelsiz yozuvlar. */ sanasiz: number; razdelsiz: number };
export function reestrSuz(yozuvlar: readonly Yozuv[], s: Suzgich, xarita: ReadonlyMap<number, RazdelInfo>): Suzilgan {
  let sanasiz = 0, razdelsiz = 0;
  const out = yozuvlar.filter((y) => {
    if (s.razdelId != null) {
      const r = yozuvRazdellari(y, xarita);
      if (!r.length) { razdelsiz++; return false; }
      const ichida = s.ichida;
      if (ichida ? !r.some((x) => ichida.has(x)) : !r.includes(s.razdelId)) return false;
    }
    if (s.dan || s.gacha) {
      if (!y.sana) { sanasiz++; return false; }
      if (s.dan && y.sana < s.dan) return false;
      if (s.gacha && y.sana > s.gacha) return false;
    }
    return true;
  });
  return { yozuvlar: out, sanasiz, razdelsiz };
}
