/**
 * t2-moliyachi.ts — bank, investor va sug'urta ko'rinishi (t2_moliyachi_korinish_v1, 20270303182000). Shlyuz: /api/tomon?bolim=moliyachi.
 * FAQAT O'QISH: yozuvchi amal yo'q. Raqamlar serverda grant bo'yicha qirqiladi; `ruxsat[k] === false` — rahbar ochmagan, qiymat null — noma'lum (0 emas).
 */
import { royxatTekshir, tomonOqi, type ObyektFotoXulosa, type ObyektMuddat } from './t2-tomon';

export type MoliyachiRol = 'bank' | 'investor' | 'sugurta';
export const MOLIYACHI_ROLLARI: readonly MoliyachiRol[] = ['bank', 'investor', 'sugurta'];
/** Aloqadagi rol bank/investor/sug'urtami (server: _t2_tomon_moliyachi_mi_v1). */
export const moliyachiRolimi = (rol: string | null | undefined): boolean => (MOLIYACHI_ROLLARI as readonly string[]).includes(String(rol ?? '').trim().toLowerCase());

export type MoliyachiRuxsat = Record<'obyekt_holat' | 'shartnoma_xulosa' | 'fakt' | 'f2' | 'tolov_holati' | 'foto' | 'grafik', boolean>;
type Pul = { soni: number; oxirgi_sana: string | null; summa: number | null };
export type MoliyachiAloqa = { aloqa_id: number; rol: MoliyachiRol; qarshi_kompaniya_id: number; qarshi_nom: string; obyekt_soni: number };
export type MoliyachiObyekt = {
  aloqa_id: number; qarshi_nom: string; obyekt_id: number; obyekt_nom: string; ruxsat: MoliyachiRuxsat;
  /** Hamma summa QQS bilan. */
  shartnoma_raqam: string | null; shartnoma_summa: number | null;
  smeta: { qqs_bilan: number | null; narxsiz_soni: number | null } | null;
  fakt: { qqs_bilan: number | null; narxsiz_soni: number | null } | null;
  f2: { soni: number; oxirgi_oy: string | null; qqs_bilan: number | null } | null;
  f3: Pul | null; tolangan: Pul | null;
  muddat: ObyektMuddat | null; foto: ObyektFotoXulosa | null;
};
export type MoliyachiKorinish = { sana: string; /** false — a'zoning o'zida pul ko'rish huquqi yo'q: summalar null. */ pul_korinadi: boolean; aloqalar: MoliyachiAloqa[]; obyektlar: MoliyachiObyekt[] };

/** Funksiya bazada hali yo'q bo'lsa — code 'FUNKSIYA_YOQ'. */
export const moliyachiOl = (kompaniyaId: number) => royxatTekshir(tomonOqi<MoliyachiKorinish>('moliyachi', kompaniyaId), 'aloqalar', 'obyektlar');
