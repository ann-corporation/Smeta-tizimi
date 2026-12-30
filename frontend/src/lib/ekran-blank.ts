/**
 * Ekrandagi rasmiy blank/reestr modeli (BepulKorish uchun). Faqat ko'rsatish: fayl yasalmaydi, hisob yo'q.
 * Rasmiy hujjat matni ruscha; noma'lum maydon bo'sh chiziq - o'ylab topilmaydi.
 */
import type { KorinishQator, KorinishQatorTuri, KorinishVaraq } from './hujjat-yozuvchi/korinish';

export type BlankKatak = { matn: string; span?: number; qalin?: boolean; tekis?: 'left' | 'center' | 'right' };
export type BlankQator = { turi?: KorinishQatorTuri; kataklar: BlankKatak[] };

export const BOSH_CHIZIQ = '______________';
export const sanaRu = (iso: string | null | undefined): string => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : BOSH_CHIZIQ);

export function blankVaraq(nom: string, kengliklar: readonly number[], qatorlar: readonly BlankQator[]): KorinishVaraq {
  const q: KorinishQator[] = qatorlar.map((x, i) => {
    let c = 0;
    const kataklar = x.kataklar.map((k) => {
      const span = k.span ?? 1;
      const out = { c, span, matn: k.matn, son: null, qalin: !!k.qalin, kursiv: false, fon: null, formula: false, tekis: k.tekis ?? 'left' };
      c += span;
      return out;
    });
    return { r: i + 1, turi: x.turi ?? 'oddiy', kataklar };
  });
  return { nom, ustunlar: kengliklar.map((kenglik, c) => ({ c, kenglik })), qatorlar: q, raqamQatori: null };
}

export type PredpisaniyaMalumot = {
  raqam: string | null; sana: string | null; obyekt: string | null; joy: string | null; beruvchi: string | null; ijrochi: string | null;
  mazmun: string; punkt?: string | null; muddat: string | null; muddatKun?: number | null; qoralama: boolean; namuna?: boolean;
};

export function predpisaniyaVaraq(p: PredpisaniyaMalumot): KorinishVaraq {
  const juft = (a: string, b: string): BlankQator => ({ kataklar: [{ matn: a, qalin: true }, { matn: b }] });
  const muddat = p.muddat ? sanaRu(p.muddat) : p.muddatKun ? `${p.muddatKun} календ. дн. со дня вручения` : BOSH_CHIZIQ;
  return blankVaraq('Предписание', [28, 62], [
    { turi: 'bolim', kataklar: [{ matn: `ПРЕДПИСАНИЕ № ${p.raqam ?? BOSH_CHIZIQ}${p.qoralama ? ' (ПРОЕКТ, не направлено)' : ''}`, span: 2, qalin: true, tekis: 'center' }] },
    juft('Дата', sanaRu(p.sana)),
    juft('Объект', p.obyekt || BOSH_CHIZIQ),
    juft('Место (этаж, оси, участок)', p.joy || BOSH_CHIZIQ),
    juft('Выдано', p.beruvchi || BOSH_CHIZIQ),
    juft('Кому', p.ijrochi || BOSH_CHIZIQ),
    ...(p.punkt ? [juft('Пункт проверки', p.punkt)] : []),
    juft('Выявленное нарушение', p.mazmun || BOSH_CHIZIQ),
    juft('Срок устранения', muddat),
    { turi: 'bosh', kataklar: [{ matn: '', span: 2 }] },
    juft('Предписание выдал', `${BOSH_CHIZIQ}  (подпись, Ф.И.О.)`),
    juft('Предписание получил', `${BOSH_CHIZIQ}  (подпись, Ф.И.О.)`),
    juft('Отметка об устранении', `${BOSH_CHIZIQ}  (дата, подпись)`),
  ]);
}
