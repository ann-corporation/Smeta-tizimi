/** AOSR akt hayoti yozuv/o'qish chaqiruvlari. Har javob chegarada tekshiriladi: `{ok:true}` yolg'iz — muvaffaqiyat EMAS. */
import { sbOqi, yangiOperationId } from './supabase';

export class HayotFunksiyaYoq extends Error {
  code = 'FUNKSIYA_YOQ';
}

type Jsonb = Record<string, unknown>;

async function yoz(body: Jsonb): Promise<Jsonb> {
  const r = await fetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await r.json()) as Jsonb;
  const n = (j.natija && typeof j.natija === 'object' ? j.natija : j) as Jsonb;
  if (j.ok === false || n.ok === false) {
    const matn = String(n.error ?? j.error ?? n.code ?? j.code ?? 'Xato');
    if (/FUNKSIYA_YOQ|PGRST202|Noma'lum amal|Could not find the function/i.test(`${matn} ${String(j.code ?? '')}`)) {
      throw new HayotFunksiyaYoq('Server hali yangilanmagan');
    }
    throw new Error(matn);
  }
  return n;
}

const royxat = <T>(x: unknown, nom: string): T[] => {
  if (!Array.isArray(x)) throw new Error(`Server javobi noto‘g‘ri: ${nom}`);
  return x as T[];
};

export type TasdiqNatija = { soni: number; otkazildi: { aosr_id: number; sabab: string }[] };

export async function aosrTasdiqla(kompaniyaId: number, aosrIds: number[], qoralama = false): Promise<TasdiqNatija> {
  const n = await yoz({ amal: 'aosr_tasdiqla_v1', kompaniya_id: kompaniyaId, aosr_ids: aosrIds, qoralama, dry_run: false, operation_id: yangiOperationId() });
  const idlar = royxat<number>(n.aosr_ids, 'aosr_ids');
  return { soni: idlar.length, otkazildi: royxat(n.otkazildi, 'otkazildi') };
}

export type KochirNatija = { raqam: string | null; uzildiIsh: number; tiklandiIsh: number; tiklanmadiIsh: number };

export async function aosrKochir(a: { kompaniyaId: number; aosrId: number; obyektId: number; sabab: string; versiya?: number; yangiRaqam?: string }): Promise<KochirNatija> {
  const n = await yoz({ amal: 'aosr_kochir_v1', kompaniya_id: a.kompaniyaId, aosr_id: a.aosrId, obyekt_id: a.obyektId, sabab: a.sabab,
    kutilgan_versiya: a.versiya, yangi_raqam: a.yangiRaqam || undefined, dry_run: false, operation_id: yangiOperationId() });
  if (Number(n.aosr_id) !== a.aosrId || Number(n.obyekt_id) !== a.obyektId) throw new Error('Server javobi noto‘g‘ri: akt ko‘chirilgani tasdiqlanmadi');
  return { raqam: (n.raqam as string | null) ?? null, uzildiIsh: Number(n.uzildi_ish ?? 0), tiklandiIsh: Number(n.tiklandi_ish ?? 0), tiklanmadiIsh: Number(n.tiklanmadi_ish ?? 0) };
}

export type Nusxa = { obyekt_id: number; raqam?: string; ish_tavsifi?: string; materiallar?: { nomi: string; marka?: string; xarakteristika?: string; soni?: number; birlik?: string }[] };
export type NusxaNatija = { yaratildi: { obyekt_id: number; aosr_id: number; raqam?: string }[]; otkazildi: { obyekt_id: number; sabab: string }[] };

export async function aosrNusxa(kompaniyaId: number, manbaId: number, nusxalar: Nusxa[]): Promise<NusxaNatija> {
  const n = await yoz({ amal: 'aosr_nusxa_v1', kompaniya_id: kompaniyaId, manba_aosr_id: manbaId, nusxalar, dry_run: false, operation_id: yangiOperationId() });
  return { yaratildi: royxat(n.yaratildi, 'yaratildi'), otkazildi: royxat(n.otkazildi, 'otkazildi') };
}

export type AktHodisa = {
  id: number; aosr_id: number; tur: 'tasdiq' | 'qoralama' | 'kochirish' | 'nusxa'; sabab: string | null; kim: string | null; vaqt: string;
  eski_obyekt: string | null; yangi_obyekt: string | null; tafsilot: { eski_obyekt_id?: number; eski_raqam?: string | null; yangi_raqam?: string | null; manba_raqam?: string | null } | null;
};

export async function aosrHodisalar(kompaniyaId: number, aosrId: number): Promise<AktHodisa[]> {
  const r = await sbOqi<AktHodisa>({ jadval: 't2_aosr_hodisa_v1', filtr: 'kompaniya_id=eq.' + kompaniyaId + '&aosr_id=eq.' + aosrId, tartib: 'id.desc', limit: 200 });
  if (!r.ok) throw new HayotFunksiyaYoq(r.error || 'Tarix o‘qilmadi');
  return royxat<AktHodisa>(r.qatorlar, 'qatorlar');
}
