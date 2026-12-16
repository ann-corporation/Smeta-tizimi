/**
 * Qobiq bo'limlarining ko'rinishi (v3): reestrdagi `kim` qoidasi. «hamma» — doim; «ruxsatli» — Sozlama qatlami (Kompaniya)
 * ruxsati bilan BIR xil funksiya (sozlama/ruxsat.ts); «superadmin» — Pult faqat platforma superadminiga. Bu KO'RINISH qoidasi:
 * ruxsatni server baribir har so'rovda tekshiradi. Yangi ruxsat qoidasi YO'Q.
 */
import { QOBIQ_BOLIMLAR, QOBIQ_REESTR, type QobiqBolim } from './reestr';
import { qatlamKorinadi, type SozlamaKontekst } from './sozlama/ruxsat';

export function bolimKorinadi(b: QobiqBolim, k: SozlamaKontekst, platforma = 'veb'): boolean {
  if (!b.platforma.includes(platforma)) return false;
  if (b.kim === 'superadmin') return k.superadmin;
  if (b.kim === 'ruxsatli') {
    const q = QOBIQ_REESTR.sozlama.qatlamlar.find((x) => x.kod === b.kod);
    return !!q && qatlamKorinadi(q, QOBIQ_REESTR.sozlama.bolimlar, k);
  }
  return true;
}

/** Shu foydalanuvchiga ko'rinadigan bo'limlar (reestr tartibida). */
export function korinadiganBolimlar(k: SozlamaKontekst, platforma = 'veb'): QobiqBolim[] {
  return QOBIQ_BOLIMLAR.filter((b) => bolimKorinadi(b, k, platforma));
}

/** Telefon pastki tabbari: ko'rinadigan bo'limlardan `tabbar:false` bo'lmaganlar (Kompaniya, Pult chekkada va Men orqali). */
export function tabbarBolimlari(royxat: readonly QobiqBolim[]): QobiqBolim[] {
  return royxat.filter((b) => b.tabbar !== false);
}