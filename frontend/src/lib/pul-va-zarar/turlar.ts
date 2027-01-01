/** Server javobi (20270216120000). Hamma summa: null — noma'lum, 0 emas. `_qqs_bilan` kalitlari QQS bilan, qolgani QQS siz. */
export type Son = number | null;

export type QotganXom = {
  generated_at: string; obyekt_soni: number;
  f2siz: { ustamali: Son; ustamasiz: Son; soni: number; nomalum_soni: number; narxsiz_qator_soni: number; dan: string | null;
    top: { obyekt_id: number; nom: string; ustamali: Son; ustamasiz: Son; qoralama_ustamali: Son; dan: string | null }[] };
  f3siz: { ustamali: Son; ustamasiz: Son; soni: number; nomalum_soni: number; noaniq_soni: number; dan: string | null; esf_yuborilmagan_soni: number;
    /** Shu F-2 larga allaqachon kelgan to'lov (20270304110400); eski serverda yo'q. */
    oldindan?: { ustamali: Son; qqs_bilan: Son; soni: number; nomalum_soni: number };
    top: { obyekt_id: number; nom: string; ustamali: Son; ustamasiz: Son; akt_soni: number; dan: string | null; f3_tayyor: boolean }[] };
  tolanmagan: { soni: number; nomalum_soni: number; dan: string | null;
    shartnomalar: { shartnoma_id: number; raqam: string | null; kontragent: string | null; qarz_qqs_bilan: number; nds_foiz: Son; dan: string | null }[] };
  material: { summa: Son; soni: number; nomalum_soni: number; ortiqcha_chiqim_soni: number; dan: string | null;
    top: { nomi: string; birligi: string | null; qoldiq: number; summa: Son; dan: string | null; narxsiz: boolean; obyekt_id: number | null; obyekt: string | null }[] };
  avans: { summa_qqs_bilan: Son; soni: number; nomalum_soni: number; dan: string | null;
    top: { shartnoma_id: number; raqam: string | null; kontragent: string | null; summa_qqs_bilan: number; dan: string | null }[] };
};

export type PaketXom = { ustamali: Son; ustamasiz: Son; kesim?: Record<string, Son> } | null;

export type ZararObyektXom = {
  obyekt_id: number; nom: string; smeta: PaketXom; fakt: PaketXom; f2: PaketXom;
  xarajat: { jami: Son; toliq: boolean; yetishmaydi: string[]; kesim: Record<string, Son>; prixod?: { narxsiz_soni?: number } };
  foyda: { toliq: boolean; ustamali: Son; sabab: string | null };
  narx_tasiri: { summa: Son; mos_soni: number; topilmadi_soni: number; narxsiz_soni: number; top: { nomi: string; summa: number }[] };
  oylar: { oy: string; f2_ustamali: Son; xarajat: Son }[];
};
export type ZararXom = { generated_at: string; obyektlar: ZararObyektXom[]; boshlanmagan_soni: number };
