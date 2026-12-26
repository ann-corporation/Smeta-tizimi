/**
 * Oy faktidan AOSR qoralamalari TAKLIFI: har yashirin ishga bitta qoralama. Sof mantiq (tarmoq yo'q).
 * Sana va imzo O'YLAB TOPILMAYDI: fakt sanasi yo'q - akt sanasi ham bo'sh (`bugun` berilmaydi), a'zo yo'q - bo'sh.
 */
import type { AosrCoverage } from '../api/t2-aosr';
import type { AosrMalumot } from '../api/t2-ijro';
import type { ObyektImzochi } from '../api/obyekt-imzochi';
import { SERTIFIKAT_RU, type NazoratYozuv } from './quruvchi/sifat';
import { qoralamaTanlangandan } from './aosr-qoralama';
import {
  keyingiIshNomi, qoralamaGuruhdan, qoralamaYetishmaydi, sanaOraligi,
  type FaktAktQatorLink, type FaktAktSana, type QatorMeta, type QoralamaOpsiya, type YetishmaydiGuruh,
} from './ijro-tayyorla';

export type OmmaviyTaklif = {
  qatorId: number; razdelId: number | null; razdel: string; nom: string; birlik: string | null; hajm: number;
  /** Qatorga bog'lanadigan id lar (ish + resurslari). */
  bogIds: number[];
  malumot: AosrMalumot;
  /** Fakt oylari (YYYY-MM); bo'sh - sana noma'lum. */
  oylar: string[];
  materialSoni: number; pasportli: number;
  oldingiIsh: string | null;
  yetishmaydi: string[];
};

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru-RU');
const kunRu = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** Kirim nazoratidagi hujjatli (pasport/sertifikat) yozuvlardan materialga ilova matni. Rad va qaytarilganlar olinmaydi. */
export function pasportMatni(c: Pick<AosrCoverage, 'qator_id' | 'nom'>, yozuvlar: readonly NazoratYozuv[]): string {
  const mos = yozuvlar.filter((y) => y.holat === 'faol' && y.natija !== 'rad' && y.sertifikatRaqam
    && (y.qatorId != null ? y.qatorId === c.qator_id : norm(y.nomi) === norm(c.nom)));
  return [...new Set(mos.map((y) => `${SERTIFIKAT_RU[y.sertifikatTuri ?? 'sertifikat']} № ${y.sertifikatRaqam}${y.sertifikatSana ? ` от ${kunRu(y.sertifikatSana)}` : ''}`))].join(', ');
}

export function ommaviyTakliflar(p: {
  guruhlar: readonly YetishmaydiGuruh[];
  coverage: readonly AosrCoverage[];
  meta: readonly QatorMeta[];
  fakt: { links: readonly FaktAktQatorLink[]; aktlar: readonly FaktAktSana[] };
  imzochilar: ReadonlyMap<number | null, readonly ObyektImzochi[]>;
  nazorat: readonly NazoratYozuv[];
  sukut?: QoralamaOpsiya['sukut'];
}): OmmaviyTaklif[] {
  const metaMap = new Map(p.meta.map((m) => [m.id, m] as const));
  const tr = (id: number) => metaMap.get(id)?.tartib ?? id;
  const sanaMap = new Map(p.fakt.aktlar.map((a) => [a.id, a.sana?.slice(0, 10) ?? null] as const));
  const out: OmmaviyTaklif[] = [];
  for (const g of p.guruhlar) {
    for (const c of g.ishlar) {
      if (!(Number(c.fakt_hajm) > 0)) continue;
      const resurslar = g.resurslar.filter((r) => r.ishId === c.qator_id).map((r) => r.c);
      const bogIds = [c.qator_id, ...resurslar.map((r) => r.qator_id)];
      const sanalar = sanaOraligi(bogIds, p.fakt.links, p.fakt.aktlar);
      const malumot = qoralamaGuruhdan(g, [c], {
        raqam: '', sanalar, imzochilar: p.imzochilar.get(g.razdelId) ?? null, sukut: p.sukut,
        keyingiIshlar: keyingiIshNomi([c], p.coverage, p.meta),
      });
      let pasportli = 0;
      if (resurslar.length) {
        malumot.materiallar = resurslar.map((r) => {
          const matn = qoralamaTanlangandan([r]).materiallar ?? '';
          const hujjat = pasportMatni(r, p.nazorat);
          if (hujjat) pasportli += 1;
          return hujjat ? `${matn} (${hujjat})` : matn;
        }).filter(Boolean).join('; ');
      }
      const ota = metaMap.get(c.qator_id)?.ota_id ?? null;
      const oldingi = p.coverage
        .filter((x) => x.yashirin && x.qator_id !== c.qator_id && (metaMap.get(x.qator_id)?.ota_id ?? null) === ota && tr(x.qator_id) < tr(c.qator_id) && x.nom)
        .sort((a, b) => tr(b.qator_id) - tr(a.qator_id))[0];
      const oylar = [...new Set(p.fakt.links.filter((l) => bogIds.includes(l.qator_id)).map((l) => sanaMap.get(l.akt_id)?.slice(0, 7)).filter((s): s is string => !!s))].sort();
      out.push({
        qatorId: c.qator_id, razdelId: g.razdelId, razdel: g.nom, nom: c.nom ?? '', birlik: c.birlik ?? null, hajm: Number(c.fakt_hajm),
        bogIds, malumot, oylar, materialSoni: resurslar.length, pasportli, oldingiIsh: oldingi?.nom ?? null,
        yetishmaydi: [...qoralamaYetishmaydi(malumot), ...(resurslar.length > pasportli ? ['pasport'] : [])],
      });
    }
  }
  return out;
}

/** Oy filtri: shu oyda fakti bor yoki sanasi noma'lum (belgilanib ko'rsatiladi). `''` - hammasi. */
export const oyBoyicha = (t: readonly OmmaviyTaklif[], oy: string): OmmaviyTaklif[] => (oy ? t.filter((x) => !x.oylar.length || x.oylar.includes(oy)) : [...t]);
