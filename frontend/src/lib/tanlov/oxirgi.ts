/**
 * tanlov/oxirgi.ts - tanlovning «oxirgi / tez-tez ishlatilgan» xotirasi: faqat brauzer localStorage (serversiz), foydalanuvchi + ro'yxat nomi bo'yicha.
 * Xotira yo'q yoki buzuq bo'lsa jim bo'sh qaytadi (tanlov ishlashda davom etadi).
 */
type Xotira = { oxirgi: string[]; soni: Record<string, number> };
/** Kirgan foydalanuvchi (ilova qobig'i bir marta belgilaydi): har odamning «oxirgi»si alohida; belgilanmasa 'u'. */
let joriyFoydalanuvchi: string | number | null = null;
export function oxirgiFoydalanuvchiBelgila(id: string | number | null | undefined): void { joriyFoydalanuvchi = id ?? null; }
const KALIT = (nom: string, foydalanuvchi?: string | number | null) => `qurai.tanlov.${nom}.${foydalanuvchi ?? joriyFoydalanuvchi ?? 'u'}`;
const BOSH: Xotira = { oxirgi: [], soni: {} };
const MAX_OXIRGI = 12;

export function oxirgiOl(nom: string, foydalanuvchi?: string | number | null, storage: Pick<Storage, 'getItem'> | null = bor()): Xotira {
  try {
    const j = JSON.parse(storage?.getItem(KALIT(nom, foydalanuvchi)) ?? 'null') as Partial<Xotira> | null;
    return { oxirgi: Array.isArray(j?.oxirgi) ? j!.oxirgi!.filter((x) => typeof x === 'string').slice(0, MAX_OXIRGI) : [], soni: j?.soni && typeof j.soni === 'object' ? j.soni : {} };
  } catch { return { ...BOSH }; }
}

export function oxirgiYoz(nom: string, kod: string, foydalanuvchi?: string | number | null, storage: Pick<Storage, 'getItem' | 'setItem'> | null = bor()): Xotira {
  const h = oxirgiOl(nom, foydalanuvchi, storage);
  const yangi: Xotira = { oxirgi: [kod, ...h.oxirgi.filter((x) => x !== kod)].slice(0, MAX_OXIRGI), soni: { ...h.soni, [kod]: (h.soni[kod] ?? 0) + 1 } };
  try { storage?.setItem(KALIT(nom, foydalanuvchi), JSON.stringify(yangi)); } catch { /* kvota/yopiq rejim - xotirasiz davom */ }
  return yangi;
}

function bor(): Storage | null { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } }
