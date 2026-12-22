/**
 * Hujjatdan to'ldirish (kirim / xarid): o'qilgan hujjat va uning qatorlari.
 * Hujjatning O'Z raqamlari saqlanadi (tuzatilmaydi); yo'q qiymat — null (0 emas).
 */
export type OqilganQator = {
  nomi: string; birligi: string | null; miqdori: number | null; narxi: number | null;
  jamiNdsSiz: number | null; ndsSummasi: number | null; jamiNdsBilan: number | null; ndsStavkasi: number | null;
};
export type OqilganHujjat = {
  raqam: string | null; sana: string | null; yetkazuvchi: string | null; inn: string | null;
  jamiNdsSiz: number | null; ndsSummasi: number | null; jamiNdsBilan: number | null; qatorlar: OqilganQator[];
  /** esf_json — bepul, AI siz; ai — rasm/PDF modeldan. */
  manba: 'esf_json' | 'ai';
};
export type OqishNatija = { ok: true; hujjat: OqilganHujjat } | { ok: false; xabar: string; code?: string };
