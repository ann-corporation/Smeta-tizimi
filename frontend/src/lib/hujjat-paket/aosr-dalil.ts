/**
 * АОСР dalillari o'zi biriktiriladi - faqat BOG'LANISH BOR bo'lsa: foto (manba = shu smeta qatori) va laboratoriya bayonnomasi
 * (shu qatorga bog'langan). Mavjud yozish yo'llari; mavjud bog'lar saqlanadi (faqat qo'shiladi). Dalil o'ylab topilmaydi.
 */
import { fotoRoyxatOl } from '../../api/t2-foto-dalil';
import { aosrFotoBiriktir } from '../../api/t2-nazorat';
import { sbLabProtokolBogSaqla, sbLabProtokollarOl, type LabProtokol } from '../../api/t2-ijro';
import type { FotoElement } from '../foto-dalil';

export type DalilManba = { fotolar: FotoElement[]; protokollar: LabProtokol[] };

export async function dalilManbaOl(kompaniyaId: number, obyektId: number): Promise<DalilManba> {
  const [f, p] = await Promise.all([
    fotoRoyxatOl(kompaniyaId, obyektId, { manbaTuri: 'qator', limit: 500 }).catch(() => null),
    sbLabProtokollarOl(kompaniyaId, obyektId).catch(() => null),
  ]);
  return { fotolar: f && Array.isArray(f.fotolar) ? f.fotolar : [], protokollar: p?.ok && Array.isArray(p.qatorlar) ? p.qatorlar : [] };
}

export function dalilReja(bogIds: readonly number[], m: DalilManba): { fotoDocIdlar: number[]; protokollar: LabProtokol[] } {
  const ids = new Set(bogIds);
  return {
    fotoDocIdlar: m.fotolar.filter((f) => f.manba_turi === 'qator' && f.manba_id != null && ids.has(f.manba_id)).map((f) => f.document_id).slice(0, 20),
    /* Faqat «mos»: natijasi yomon, kutilayotgan yoki noma'lum bayonnoma yaxshi dalil sifatida ilova qilinmaydi. */
    protokollar: m.protokollar.filter((p) => p.natija === 'mos' && (p.qator_ids ?? []).some((q) => ids.has(q))),
  };
}

export async function dalilniBiriktir(kompaniyaId: number, aosrId: number, bogIds: readonly number[], m: DalilManba): Promise<{ foto: number; lab: number; xato: string | null }> {
  const reja = dalilReja(bogIds, m);
  let foto = 0; let lab = 0; let xato: string | null = null;
  try {
    if (reja.fotoDocIdlar.length) {
      const r = await aosrFotoBiriktir(kompaniyaId, aosrId, reja.fotoDocIdlar);
      if (r.ok) foto = reja.fotoDocIdlar.length; else xato = r.error;
    }
    for (const p of reja.protokollar) {
      const aosr = [...new Set([...(p.aosr_ids ?? []), aosrId])];
      const r = await sbLabProtokolBogSaqla(kompaniyaId, p.id, aosr, p.qator_ids ?? []);
      /* Keyingi akt shu bayonnomaga qo'shilganda oldingi bog' o'chmasin. */
      if (r.ok) { p.aosr_ids = aosr; lab += 1; } else xato = r.error ?? xato;
    }
  } catch (e) { xato = e instanceof Error ? e.message : String(e); }
  return { foto, lab, xato };
}
