/** Taklif qilinadigan tomon rollari: kalit — aloqa roli (server `_t2_yonalish_munosabat_kalit_v1` taniydi), nom — t() kaliti. */
export const TAKLIF_ROLLARI = [
  { kalit: 'zakazchik', nom: 'Buyurtmachi' }, { kalit: 'texnadzor', nom: 'Texnik nazorat' }, { kalit: 'subpudratchi', nom: 'Subpudratchi' }, { kalit: 'loyihachi', nom: 'Loyihachi' },
  { kalit: 'pudratchi', nom: 'Pudratchi' }, { kalit: 'laboratoriya', nom: 'Laboratoriya' }, { kalit: 'inspeksiya', nom: 'Inspeksiya' }, { kalit: 'taminotchi', nom: 'Yetkazib beruvchi' }, { kalit: 'tashuvchi', nom: 'Tashuvchi' },
  { kalit: 'bank', nom: 'Bank' }, { kalit: 'investor', nom: 'Investor' },
] as const;
export type TaklifRoli = (typeof TAKLIF_ROLLARI)[number]['kalit'];
/** Saqlangan rolning o'qiladigan nomi (t() kaliti); eski erkin matnli rol o'zicha qoladi. */
export const taklifRolNomi = (rol: string): string => TAKLIF_ROLLARI.find((r) => r.kalit === rol)?.nom ?? rol;
