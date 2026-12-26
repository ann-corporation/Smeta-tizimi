/**
 * Raqam/nom bo'yicha yozuv qidiruvi (yuqori qidiruv va Ctrl+K uchun bitta manba): shartnoma (BP-…), F-2 akt, birja so'rovi (RFQ #…), chizma.
 * Mavjud o'qishlar; faqat so'rov yozilganda o'qiladi. Ruxsati yo'q yoki server javobi buzuq manba jim tushadi (qolganlari ishlaydi).
 */
import { useQuery } from '@tanstack/react-query';
import { sbT2ShartnomalarOl } from '../../api/t2-shartnoma';
import { sbT2AktReestrKompaniyaOl } from '../../api/supabase';
import { sbBirjaSorovOl } from '../../api/t2-birja';
import { chizmalarOl } from '../../api/t2-loyihachi';
import { yozuvQidir } from '../../lib/reestr/qidiruv';
import { t } from '../../i18n/til';

export type YozuvTuri = 'shartnoma' | 'akt' | 'rfq' | 'chizma';
export type Yozuv = { kalit: string; tur: YozuvTuri; nom: string; izoh: string; yol: string; matn: string };

const sozlama = { staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: false } as const;
const royxat = <T,>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);

export async function shartnomaYozuvlari(kid: number): Promise<Yozuv[]> {
  const r = await sbT2ShartnomalarOl(kid, false);
  return r.ok ? royxat<{ id: number; raqam: string; nom: string | null; taraf: string | null }>(r.qatorlar)
    .map((x) => ({ kalit: `shartnoma-${x.id}`, tur: 'shartnoma', nom: `№ ${x.raqam}${x.nom ? ' — ' + x.nom : ''}`, izoh: t('Shartnoma'), yol: '/admin/shartnoma-liniya', matn: `${x.raqam} ${x.nom ?? ''} ${x.taraf ?? ''}` })) : [];
}
export async function aktYozuvlari(kid: number): Promise<Yozuv[]> {
  const r = await sbT2AktReestrKompaniyaOl(kid, 'f2');
  return r.ok ? royxat<{ id: number; raqam: string | null; obyekt: string | null; obyekt_id: number }>(r.qatorlar).filter((x) => x.raqam)
    .map((x) => ({ kalit: `akt-${x.id}`, tur: 'akt', nom: `F2 № ${x.raqam}`, izoh: x.obyekt ?? 'F2', yol: '/admin/f2-reestr', matn: `${x.raqam} F2-${x.raqam} Ф2-${x.raqam} F-2 ${x.raqam} ${x.obyekt ?? ''}` })) : [];
}
export async function rfqYozuvlari(): Promise<Yozuv[]> {
  const r = await sbBirjaSorovOl();
  return r.ok ? royxat<{ id: number; nom: string | null }>(r.qatorlar)
    .map((x) => ({ kalit: `rfq-${x.id}`, tur: 'rfq', nom: `RFQ #${x.id}${x.nom ? ' — ' + x.nom : ''}`, izoh: t('So‘rov'), yol: '/admin/yetkazuvchi', matn: `RFQ #${x.id} #${x.id} ${x.nom ?? ''}` })) : [];
}
export async function chizmaYozuvlari(kid: number): Promise<Yozuv[]> {
  const r = await chizmalarOl(kid);
  return r.ok ? royxat<{ id: number; marka: string; varaq: string; nom: string | null; obyekt_nom: string | null }>(r.natija.toplamlar)
    .map((x) => ({ kalit: `chizma-${x.id}`, tur: 'chizma', nom: `${x.marka} ${x.varaq}${x.nom ? ' — ' + x.nom : ''}`, izoh: x.obyekt_nom ?? t('Chizma'), yol: '/admin/chizmalar', matn: `${x.marka} ${x.varaq} ${x.nom ?? ''} ${x.obyekt_nom ?? ''}` })) : [];
}

/** `yoq` — so'ralayotgan turlar o'qilmaydi (chaqiruvchida manbasi bor bo'lsa). */
export function useYozuvQidiruv(sorov: string, kid: number | null, yoniq: boolean, turlar: readonly YozuvTuri[], chegara = 5) {
  const s = sorov.trim();
  const faol = yoniq && kid != null && s.length >= 2;
  const q = (tur: YozuvTuri, f: () => Promise<Yozuv[]>) => ({ queryKey: ['yozuv-qidiruv', tur, kid], queryFn: f, enabled: faol && turlar.includes(tur), ...sozlama });
  const sh = useQuery(q('shartnoma', () => shartnomaYozuvlari(kid as number)));
  const akt = useQuery(q('akt', () => aktYozuvlari(kid as number)));
  const rfq = useQuery(q('rfq', rfqYozuvlari));
  const ch = useQuery(q('chizma', () => chizmaYozuvlari(kid as number)));
  const hammasi = [sh, akt, rfq, ch];
  return {
    natija: faol ? hammasi.flatMap((x) => yozuvQidir(x.data ?? [], s, (y) => y.matn, chegara)) : [],
    yuklanmoqda: faol && hammasi.some((x) => x.isLoading),
  };
}
