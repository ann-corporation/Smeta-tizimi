/**
 * obyekt-taklif — «bu hujjat ehtimol X obyektiga tegishli». Faqat TAKLIF: obyekt nomi yoki uning saqlangan boshqa nomi
 * hujjat matnida butun so‘z(lar) bo‘lib uchrasa. Tasdiqni odam beradi; hech narsa o‘zi bog‘lanmaydi.
 */
export type TaklifObyekt = { id: number; nom: string };
export type TaklifSinonim = { obyekt_id: number; nom: string };
export type ObyektTaklif = { obyekt_id: number; nom: string; mos: string };

/** Kichik harf, ё→е, harf-raqam bo‘lmagan hamma narsa bitta bo‘shliq. */
export const nomKalit = (s: string): string => ` ${s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

export function obyektTaklif(matn: string, obyektlar: readonly TaklifObyekt[], sinonimlar: readonly TaklifSinonim[]): ObyektTaklif[] {
  const m = nomKalit(matn);
  if (m.trim().length < 3) return [];
  const eng = new Map<number, string>();
  const qara = (id: number, nom: string) => {
    const k = nomKalit(nom);
    if (k.trim().length >= 3 && m.includes(k) && k.trim().length > nomKalit(eng.get(id) ?? '').trim().length) eng.set(id, nom);
  };
  for (const o of obyektlar) qara(o.id, o.nom);
  for (const s of sinonimlar) qara(s.obyekt_id, s.nom);
  const nomi = new Map(obyektlar.map((o) => [o.id, o.nom]));
  /* Uzunroq moslik — aniqroq; bir nechta nomzod bo‘lsa hammasi ko‘rsatiladi. */
  return [...eng.entries()].filter(([id]) => nomi.has(id)).map(([id, mos]) => ({ obyekt_id: id, nom: nomi.get(id)!, mos }))
    .sort((a, b) => nomKalit(b.mos).length - nomKalit(a.mos).length || a.obyekt_id - b.obyekt_id);
}
