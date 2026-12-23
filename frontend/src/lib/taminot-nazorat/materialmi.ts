import { nakrutkaKat } from '../nakrutka-podval';

/** Qator material yoki uskunami (haqiqiy kirim narxi bilan solishtiriladigan qator). */
export const materialmi = (x: { tur: string; kat?: string | null }): boolean => x.tur === 'mat' || x.tur === 'ob' || (x.tur === 'rs' && ['МАТ', 'ОБ'].includes(nakrutkaKat(x.kat) ?? ''));
