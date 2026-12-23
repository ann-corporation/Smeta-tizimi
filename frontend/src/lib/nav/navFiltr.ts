/**
 * Menyu filtri — sidebar, sahifa tablari (BolimTablari) va Ctrl+K uchun BITTA sof funksiya (AdminShell chaqiradi).
 * Manba — yagona navigatsiya reestri (navReestr.ts). Bu ko'rinish, xavfsizlik EMAS: sahifani server tekshiradi.
 *
 * Tartib:
 *   1) modul o'chirilgan → yo'q (lib/modullar);
 *   2) tizimga oid sahifa («Platforma» qatlami yoki `faqatSuperadmin`, navReestr.faqatSuperadminYolmi) → faqat platforma
 *      superadmini (`k.superadmin`, capability emas). Marshrut qo'riqchisi (RuxsatGuard) AYNAN shu funksiyani o'qiydi;
 *   3) superadmin → qolgan hammasi;
 *   4) rolga yopiq capability (buxgalter F2 yozmaydi — menyuRolYopiq) → yo'q;
 *   5) reestr ruxsati (menyuRuxsati; reestrda yo'q → yo'q) joriy kompaniya capability lariga mosmi.
 * Kompaniya capability lari kelmagan (eski DB javobi) bo'lsa — rolning frontend ko'zgusi (ROLE_PERMISSIONS).
 */
import type { Modul } from '../modul-tur';
import { ROLE_PERMISSIONS, type CompanyMembershipRole } from '../company-authorization/effective-authorization';
import { menyuRuxsati } from '../company-authorization/route-permission';
import { menyuModulYoqilgan } from '../modullar';
import { menyuRolYopiq } from './menyuRolYopiq';
import { yashirinSahifami } from './yashirinSahifalar';
import { KUNDALIK_ISHLAR, NAV_GURUHLAR, NAV_SAHIFALAR, faqatSuperadminYolmi, ruxsatMos, type NavGuruh, type NavIkonka, type NavQatlam } from './navReestr';
import { ILOVALAR, type IlovaKod, type IlovaTa } from '../ilova/ilovalar';

export type NavKontekst = {
  superadmin: boolean;
  /** Joriy kompaniyadagi effektiv rol ('' — kompaniya tanlanmagan). */
  rol: string;
  /** Joriy kompaniyadagi capability lar (t2_men_v1); null/undefined — eski javob. */
  permissions?: readonly string[] | null;
  modullar?: readonly Modul[];
  /** Server (`tizim_xaritasi_ruxsat_tekshir_v1`) tizim xaritasini ko'rishga ruxsat berdimi. Kelmagan — yo'q. */
  tizimXaritasi?: boolean;
  /** Ilova menyusi (ekotizim P1): berilsa — faqat shu ilova sahifalari; yo'q yoki 'hammasi' — «Barcha bo'limlar» (hammasi). */
  ilova?: IlovaKod | 'hammasi';
  /** «Modullarim» (foydalanuvchi o'zi tanlagan ilovalar, lib/modullarim): yo'l ko'rinadimi. Faqat TORAYTIRADI — ruxsat bermaydi;
   *  berilmasa (tanlov yo'q) filtr yo'q. */
  modulTanlov?: ((yol: string) => boolean) | null;
  /** Qo'shimcha (hali ishlatilmaydigan) bo'limlar: 'hammasi' (sukut, o'zgarishsiz) | 'yashir' (asosiy menyu) | 'faqat' (`Qo'shimcha bo'limlar` guruhi). */
  qoshimcha?: 'hammasi' | 'yashir' | 'faqat';
};

/** Platforma darajasidagi ruxsat bilan ochiladigan sahifa (kompaniya capability si emas). */
export const TIZIM_XARITASI_YOL = '/admin/tizim-xaritasi';

export type MenyuTab = { yol: string; nom: string };
/** Sidebar bandi: `yol` — birinchi ko'ringan sahifa; `tablar` — 2+ sahifa bo'lsa (BolimTablari). */
export type MenyuBand = { yol: string; nom: string; ikonka: NavIkonka; tablar?: MenyuTab[] };
export type MenyuGuruh = { id: string; nom: string; ikonka: NavIkonka; qatlam: NavQatlam; bandlar: MenyuBand[] };

/** Kontekstdagi capability lar (eski javobda — rolning frontend ko'zgusi). */
export function ruxsatlar(k: NavKontekst): readonly string[] {
  if (k.permissions) return k.permissions;
  return ROLE_PERMISSIONS[k.rol as CompanyMembershipRole] ?? [];
}

/** Bitta sahifa (yo'l) shu kontekstda menyuda ko'rinadimi. */
export function sahifaKorinadi(guruh: Pick<NavGuruh, 'qatlam'>, yol: string, k: NavKontekst): boolean {
  if (!menyuModulYoqilgan(yol, k.modullar)) return false;
  if (k.modulTanlov && !k.modulTanlov(yol)) return false;
  // Tizim xaritasi: faqat server ruxsati (superadmin ham server javobi orqali) — rol/qatlamdan qat'i nazar.
  if (yol === TIZIM_XARITASI_YOL) return k.tizimXaritasi === true;
  if (guruh.qatlam === 'platforma' || faqatSuperadminYolmi(yol)) return k.superadmin;
  if (k.superadmin) return true;
  if (yashirinSahifami(yol)) return false;
  if (menyuRolYopiq(k.rol, yol)) return false;
  const r = menyuRuxsati(yol);
  return r != null && ruxsatMos(r, ruxsatlar(k));
}

/** Ilova menyusida sahifa ko'rinadimi. Ishga tushirgichda yo'q umumiy ilovalar (yadro: kompaniya, sozlamalar,
 *  akkaunt; platforma) har qaysi ilovada ko'rinadi — aks holda sozlamalarga yo'l yo'qoladi (egasi 2026-11-05). */
function ilovaMenyusida(sahifaIlova: IlovaKod, tanlangan: NavKontekst['ilova']): boolean {
  if (!tanlangan || tanlangan === 'hammasi' || sahifaIlova === tanlangan) return true;
  return ILOVALAR.some((i) => i.kod === sahifaIlova && !i.ishgaTushirgich);
}

/** Kontekst bo'yicha filtrlangan menyu (bo'sh band va guruhlar tushib qoladi). */
export function menyuQur(k: NavKontekst, guruhlar: readonly NavGuruh[] = NAV_GURUHLAR): MenyuGuruh[] {
  return guruhlar.map((g) => ({
    id: g.id, nom: g.nom, ikonka: g.ikonka, qatlam: g.qatlam,
    bandlar: g.bandlar.flatMap((b): MenyuBand[] => {
      const sahifalar = b.sahifalar.filter((s) => ilovaMenyusida(s.ilova, k.ilova) && sahifaKorinadi(g, s.yol, k)
        && (k.qoshimcha === 'yashir' ? !s.qoshimcha : k.qoshimcha === 'faqat' ? !!s.qoshimcha : true));
      if (!sahifalar.length) return [];
      const band: MenyuBand = { yol: sahifalar[0].yol, nom: b.sahifalar.length > 1 ? b.nom : sahifalar[0].nom, ikonka: b.ikonka };
      /* Tabli band: tablar faqat ko'ringan sahifalardan; bittasi qolsa ham tab-guruh saqlanadi (BolimTablari 2+ da chizadi). */
      if (b.sahifalar.length > 1) band.tablar = sahifalar.map((s) => ({ yol: s.yol, nom: s.nom }));
      return [band];
    }),
  })).filter((g) => g.bandlar.length > 0);
}

/** Yon menyu tepasidagi «Kundalik ishlar»: reestrdagi KUNDALIK_ISHLAR dan shu kontekstda ko'rinadiganlari (yagona filtr). */
export function kundalikIshlar(k: NavKontekst): Array<{ yol: string; nom: string; ikonka: NavIkonka }> {
  return KUNDALIK_ISHLAR.filter((b) => {
    const s = NAV_SAHIFALAR.find((x) => x.yol === b.yol);
    return !!s && sahifaKorinadi(s.guruh, s.yol, k);
  });
}

/** Test/hisobot uchun: menyudagi barcha ko'ringan yo'llar (tablar bilan). */
export function menyuYollari(menyu: readonly MenyuGuruh[]): string[] {
  return menyu.flatMap((g) => g.bandlar.flatMap((b) => (b.tablar ? b.tablar.map((t) => t.yol) : [b.yol])));
}

/** Ilova ishga tushirgich: kontekstda kamida bitta KO'RINADIGAN sahifasi bor ilovalar (ishgaTushirgich=true), tartib bo'yicha.
 *  yol — ilovaning birinchi ko'rinadigan sahifasi (bosilganda shu ochiladi). */
export type IlovaKarta = IlovaTa & { yol: string; sahifaSoni: number };
export function ilovalarRoyxati(k: NavKontekst): IlovaKarta[] {
  /* Qo'shimcha (hali ishlatilmaydigan) bo'limlar ilova ishga tushirgichni to'ldirmaydi — ular yon menyudagi «Qo'shimcha bo'limlar»da. */
  const hammasi = menyuQur({ ...k, ilova: 'hammasi', qoshimcha: 'yashir' });
  const yollar = new Set(menyuYollari(hammasi));
  const natija: IlovaKarta[] = [];
  for (const i of [...ILOVALAR].sort((a, b) => a.tartib - b.tartib)) {
    if (!i.ishgaTushirgich) continue;
    const s = NAV_SAHIFALAR.filter((x) => x.ilova === i.kod && yollar.has(x.yol));
    if (s.length) natija.push({ ...i, yol: s[0].yol, sahifaSoni: s.length });
  }
  return natija;
}
