/**
 * АОСР saqlashdan OLDINGI ogohlantirishlar: sana tartibi, imzochi, takror raqam, smetadan ortiq hajm. To'smaydi - so'raydi.
 */
import { sbOqi } from '../../api/supabase';
import { t } from '../../i18n/til';

export type Ogoh = { kod: 'ish_aktdan_keyin' | 'imzochi_yoq' | 'raqam_takror' | 'hajm_ortiq'; tafsilot: string };

type Forma = {
  id?: number; tur?: string | null; raqam?: string | null; sana?: string | null; tugash_sana?: string | null;
  komissiya?: ReadonlyArray<{ rol: string; fio?: string | null }> | null;
};

export function saqlashOgohlari(p: {
  forma: Forma;
  aktlar: ReadonlyArray<{ id: number; tur?: string | null; raqam: string | null; holat: string }>;
  ortiqcha: ReadonlyArray<{ nom: string | null; fakt: number | null; smeta: number | null }>;
}): Ogoh[] {
  const f = p.forma;
  const out: Ogoh[] = [];
  if (f.sana && f.tugash_sana && f.tugash_sana > f.sana) out.push({ kod: 'ish_aktdan_keyin', tafsilot: `${f.tugash_sana} > ${f.sana}` });
  const kom = f.komissiya ?? [];
  const bosh = kom.filter((k) => !String(k.fio ?? '').trim()).length;
  if (!kom.length || bosh) out.push({ kod: 'imzochi_yoq', tafsilot: String(bosh || '—') });
  const raqam = String(f.raqam ?? '').trim();
  if (raqam && p.aktlar.some((a) => a.id !== f.id && a.holat !== 'bekor' && (a.tur ?? 'aosr') === (f.tur ?? 'aosr') && String(a.raqam ?? '').trim() === raqam)) {
    out.push({ kod: 'raqam_takror', tafsilot: raqam });
  }
  /* Noma'lum smeta hajmi - ogohlantirish yo'q (NULL != 0). */
  const ortiq = p.ortiqcha.filter((x) => x.smeta != null && x.fakt != null && x.fakt > x.smeta + 1e-9).map((x) => x.nom || '—');
  if (ortiq.length) out.push({ kod: 'hajm_ortiq', tafsilot: ortiq.slice(0, 3).join(', ') });
  return out;
}

export function ogohMatni(o: Ogoh): string {
  if (o.kod === 'ish_aktdan_keyin') return t('Ish akt sanasidan keyin tugagan: {x}', { x: o.tafsilot });
  if (o.kod === 'imzochi_yoq') return t('Imzochi to‘ldirilmagan: {x}', { x: o.tafsilot });
  if (o.kod === 'raqam_takror') return t('Bu raqamli akt allaqachon bor: № {x}', { x: o.tafsilot });
  return t('Hajm smetadan ortiq: {x}', { x: o.tafsilot });
}

/** Bog'lanayotgan qatorlarning smeta hajmi (faqat o'qish). O'qilmasa - bo'sh xarita. */
export async function qatorSmetaHajmlariOl(qatorIds: readonly number[]): Promise<Map<number, number | null>> {
  const m = new Map<number, number | null>();
  if (!qatorIds.length) return m;
  try {
    const r = await sbOqi<{ id: number; hajm: number | null }>({ jadval: 't2_qator', filtr: `id=in.(${qatorIds.slice(0, 200).join(',')})`, ustunlar: 'id,hajm', tartib: 'id.asc', limit: 200 });
    if (r.ok) for (const q of r.qatorlar ?? []) m.set(q.id, q.hajm);
  } catch { /* o'qilmadi: ogohlantirish chiqmaydi */ }
  return m;
}
