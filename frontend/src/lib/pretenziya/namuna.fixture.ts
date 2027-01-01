/** Sinov ma'lumoti (sintetik). */
import type { DalilTur, PretenziyaManba, PretenziyaTafsil } from './model';

export const tafsilNamuna = (p: Partial<PretenziyaTafsil['p']> = {}, q: Partial<Omit<PretenziyaTafsil, 'p'>> = {}): PretenziyaTafsil => ({
  p: { id: 7, shartnomaId: 9, shartnomaRaqam: 'T-9', obyektId: 5, obyekt: 'O-5', yonalish: 'bizdan', mavzu: 'kechikish', tomonNom: 'ООО Субподряд', tomonRol: 'Subpudratchi', tomonInn: null, raqam: '12', matn: 'Нарушен срок работ.', talab: 'Устранить отставание.',
    sana: '2026-12-10', javobMuddati: '2026-12-20', holat: 'ochiq', natija: null, javobSana: null, javobMatn: null, xatDocumentId: null, xatFayl: null, javobDocumentId: null, javobFayl: null, masulId: null, masul: null, yozgan: 'A', versiya: 2,
    talabSumma: null, talabQqs: null, talabAsos: null, qabulSumma: null, qabulQqs: null, qabulAsos: null, ...p },
  summaKorinadi: true, yozish: true, summaYozish: true, dalillar: [], tarix: [], ...q });
const bosh: Record<DalilTur, null> = { prostoy: null, akt: null, sub_akt: null, murojaat: null, foto: null, hujjat: null };
export const manbaNamuna = (p: Partial<PretenziyaManba> = {}): PretenziyaManba => ({ yozish: true, azolar: [{ id: 3, ism: 'Yurist' }], dalillar: { ...bosh, hujjat: [] },
  shartnomalar: [{ id: 9, raqam: 'T-9', nom: null, asosiy: true, bekor: false, tomonlar: [{ nom: 'ООО Мы', rol: 'Pudratchi', inn: null, biz: true }, { nom: 'ООО Субподряд', rol: 'Subpudratchi', inn: null, biz: false }], obyektlar: [{ id: 5, nom: 'O-5' }] }], ...p });
