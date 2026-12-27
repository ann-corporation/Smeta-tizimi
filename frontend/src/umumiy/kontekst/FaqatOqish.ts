/** Ulashilgan (faqat ko'rish) obyekt: ichkaridagi yozish boshqaruvlari yashiriladi. Yakuniy to'siq serverda. */
import { createContext, useContext } from 'react';

export const FaqatOqishKontekst = createContext(false);
export const useFaqatOqish = (): boolean => useContext(FaqatOqishKontekst);
