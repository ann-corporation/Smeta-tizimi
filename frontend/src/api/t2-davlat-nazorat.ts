/**
 * t2-davlat-nazorat.ts - davlat nazorati (inspeksiya) kartasi va inspektor pasporti yuklovchilari. Yangi endpoint YO'Q: mavjud /api/tomon va
 * /api/laboratoriya o'qishlari birlashtiriladi. Har javob chegarada tekshiriladi (qoida 16): kutilgan ro'yxat massiv bo'lmasa - oddiy xato.
 * Inspektorga PUL o'tmaydi: obyekt va laboratoriya natijalari allow-list proyeksiyadan o'tadi (lib/nazorat/davlat-nazorat).
 */
import { aloqalarOl, murojaatlarOl, zakazchikObyektlarOl, type Aloqa, type TomonJavob } from './t2-tomon';
import { aosrStolOl, eslatmalarOl, tekshiruvlarOl, type TekshiruvQisqa } from './t2-nazorat';
import { labNatijalarOl } from './t2-lab-sorov';
import {
  DAVLAT_ROL, hujjatToplami, pulsizLabNatijalar, pulsizObyektlar, royxatKerak,
  type AosrQator, type HujjatToplami, type PredEslatma, type PulsizLabNatija, type PulsizObyekt,
} from '../lib/nazorat/davlat-nazorat';

const xato = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : String(e) });

/** eslatmalar javobi: { eslatmalar: [] } shaklida bo'lishi shart. */
function eslatmalarRoyxati(v: unknown): PredEslatma[] {
  const o = v as { eslatmalar?: unknown } | null;
  return royxatKerak<PredEslatma>(o?.eslatmalar, 'eslatmalar');
}

export type DavlatKartaMalumot = { ulangan: boolean; predpisaniyalar: PredEslatma[] };

/** Pudratchi: obyektdagi davlat inspeksiyasi predpisaniyalari (inspeksiya aloqasi bo'yicha, shu obyektga). */
export async function davlatKartaOl(kompaniyaId: number, obyektId: number): Promise<TomonJavob<DavlatKartaMalumot>> {
  try {
    const a = await aloqalarOl(kompaniyaId);
    if (!a.ok) return a;
    const davlat = royxatKerak<Aloqa>(a.natija, 'aloqalar').filter((x) => x.holat === 'faol' && x.qarshi_rol === DAVLAT_ROL);
    if (davlat.length === 0) return { ok: true, natija: { ulangan: false, predpisaniyalar: [] } };
    const idlar = new Set<number>();
    for (const al of davlat) {
      const m = await murojaatlarOl(kompaniyaId, { yonalish: 'menga', aloqaId: al.id });
      if (!m.ok) return m;
      for (const x of royxatKerak<{ id: number; turi: string }>(m.natija, 'murojaatlar')) if (x.turi === 'predpisaniya') idlar.add(x.id);
    }
    const e = await eslatmalarOl(kompaniyaId, { yonalish: 'menga', obyektId });
    if (!e.ok) return e;
    const royxat = eslatmalarRoyxati(e.natija).filter((x) => idlar.has(x.id));
    return { ok: true, natija: { ulangan: true, predpisaniyalar: royxat } };
  } catch (err) { return xato(err); }
}

export type DavlatPasport = {
  obyekt: PulsizObyekt | null;
  hujjat: HujjatToplami | null;
  lab: PulsizLabNatija[];
  predpisaniyalar: PredEslatma[];
  tashriflar: TekshiruvQisqa[];
  /** Bo'lim nomi -> xato matni: bitta bo'lim yiqilsa qolganlari ko'rinadi. */
  xatolar: Record<string, string>;
};

/** Inspektor pasporti: har bo'lim mustaqil yuklanadi va tekshiriladi. */
export async function davlatPasportOl(kompaniyaId: number, obyektId: number): Promise<DavlatPasport> {
  const xatolar: Record<string, string> = {};
  const bol = async <T,>(nom: string, f: () => Promise<T>, bosh: T): Promise<T> => {
    try { return await f(); } catch (e) { xatolar[nom] = e instanceof Error ? e.message : String(e); return bosh; }
  };
  const ol = <T,>(r: TomonJavob<T> | { ok: true; natija: T } | { ok: false; error: string }): T => { if (!r.ok) throw new Error(r.error); return r.natija; };
  const [obyekt, aosr, lab, pred, tash] = await Promise.all([
    bol('obyekt', async () => pulsizObyektlar(ol(await zakazchikObyektlarOl(kompaniyaId))).find((o) => o.obyekt_id === obyektId) ?? null, null as PulsizObyekt | null),
    bol('aosr', async () => {
      const s = ol(await aosrStolOl(kompaniyaId, { filtr: 'hammasi', obyektId })) as unknown as { qatorlar?: unknown };
      return royxatKerak<AosrQator>(s?.qatorlar, 'aosr qatorlari');
    }, null as AosrQator[] | null),
    bol('lab', async () => pulsizLabNatijalar(ol(await labNatijalarOl(kompaniyaId, obyektId))), [] as PulsizLabNatija[]),
    bol('predpisaniya', async () => eslatmalarRoyxati(ol(await eslatmalarOl(kompaniyaId, { yonalish: 'mendan', obyektId }))).filter((x) => (x as { turi?: string }).turi !== 'remark'), [] as PredEslatma[]),
    bol('tashrif', async () => royxatKerak<TekshiruvQisqa>(ol(await tekshiruvlarOl(kompaniyaId, { obyektId, limit: 5 })), 'tekshiruvlar'), [] as TekshiruvQisqa[]),
  ]);
  return { obyekt, hujjat: aosr ? hujjatToplami(aosr, lab) : null, lab, predpisaniyalar: pred, tashriflar: tash, xatolar };
}
