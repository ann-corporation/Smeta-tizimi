/**
 * Avto raqam va oy (egasi 2026-12-20, «bir marta kiritish»): F2 qoralama yaratadigan joylar (slichitelniy sikli, pereraschet)
 * raqam va oyni foydalanuvchidan so'ramaydi — raqam = obyektdagi keyingi bo'sh raqam (F2 tayyorlash bilan BIR XIL `keyingiF2Raqam`),
 * oy = obyektning faol oyi (`useIshOyi`). Foydalanuvchi yozsa — uning qiymati (qo'lda) ustun; bo'sh qoldirsa — taklif qaytadi.
 * Saqlangan/tasdiqlangan aktlarga tegilmaydi: faqat yangi qoralamaning boshlang'ich qiymati.
 */
import { useMemo, useState } from 'react';
import { keyingiF2Raqam } from '../f2-tayyorlash-korinish';
import { useIshOyi } from './useQadamMalumot';

export type F2RaqamOyManba = 'qolda' | 'taklif' | 'faollik' | 'bugun' | 'yoq';

export function useF2RaqamOy(obyektId: number | null, aktlar: Parameters<typeof keyingiF2Raqam>[0]) {
  const ishOy = useIshOyi(obyektId);
  const taklif = useMemo(() => keyingiF2Raqam(aktlar), [aktlar]);
  const [raqamQolda, setRaqamQolda] = useState<string | null>(null);
  const [oyQolda, setOyQolda] = useState<string | null>(null);
  const raqam = raqamQolda ?? taklif ?? '';
  const oy = oyQolda && oyQolda.trim() ? oyQolda : ishOy.oy;
  const raqamManba: F2RaqamOyManba = raqamQolda != null && raqamQolda.trim() ? 'qolda' : taklif ? 'taklif' : 'yoq';
  const oyManba: F2RaqamOyManba = oyQolda && oyQolda.trim() ? 'qolda' : ishOy.manba === 'faollik' ? 'faollik' : 'bugun';
  return {
    raqam, oy, raqamManba, oyManba, taklif,
    setRaqam: (v: string) => setRaqamQolda(v),
    setOy: (v: string) => setOyQolda(v),
  };
}
