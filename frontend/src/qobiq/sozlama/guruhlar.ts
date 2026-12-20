/**
 * Sozlama qatlamlari ro'yxatining guruhlari va belgilari (Variant A: guruhlangan chap ro'yxat).
 * Bo'limlarning O'ZI `qobiq-reestr.json` `sozlama` da; bu yerda faqat ko'rinish: qaysi guruh sarlavhasi ostida va qaysi belgi bilan.
 * Reestrda bor, lekin guruhda yo'q bo'lim yo'qolmaydi — oxirgi «Boshqa» guruhiga tushadi (test shuni kafolatlaydi).
 */
import {
  Bell, Bot, Briefcase, Lock, Building2, Coins, Crown, Fingerprint, History, KeyRound, Library, MonitorSmartphone, PenLine, Plug, ScrollText,
  ShieldCheck, SlidersHorizontal, Trash2, User, UserCog, Users, Wallet, HeartPulse, FileText, type LucideIcon,
} from 'lucide-react';

export type SozlamaGuruh = { nom: string; kodlar: readonly string[] };

export const SOZLAMA_GURUH: Readonly<Record<string, readonly SozlamaGuruh[]>> = {
  men: [
    { nom: 'Hisob', kodlar: ['profil', 'kirish', 'pin', 'imzo', 'maxfiylik'] },
    { nom: 'Ilova', kodlar: ['korinish', 'bildirish', 'seans'] },
    { nom: 'Ish joyi va hisob', kodlar: ['kompaniyalarim', 'xizmatlar', 'token', 'korzinka'] },
  ],
  kompaniya: [
    { nom: 'Tashkilot', kodlar: ['rekvizit', 'azolar', 'rollar'] },
    { nom: 'Ish tartibi', kodlar: ['hujjatlar', 'integratsiya'] },
    { nom: 'Nazorat', kodlar: ['audit', 'korzinka'] },
  ],
  pult: [
    { nom: 'Platforma', kodlar: ['kompaniyalar', 'foydalanuvchilar'] },
    { nom: 'Pul va AI', kodlar: ['tarif', 'ai'] },
    { nom: 'Nazorat', kodlar: ['audit', 'soglik', 'kontent'] },
  ],
};

/** `qatlam.kod` -> belgi (lucide; qobiq chekkasi bilan bir to'plam). */
export const SOZLAMA_IKON: Readonly<Record<string, LucideIcon>> = {
  'men.profil': User, 'men.kirish': KeyRound, 'men.pin': Fingerprint, 'men.imzo': PenLine,
  'men.korinish': SlidersHorizontal, 'men.bildirish': Bell, 'men.seans': MonitorSmartphone,
  'men.maxfiylik': Lock, 'men.xizmatlar': Briefcase, 'men.kompaniyalarim': Building2, 'men.token': Coins, 'men.korzinka': Trash2,
  'kompaniya.rekvizit': FileText, 'kompaniya.azolar': Users, 'kompaniya.rollar': UserCog,
  'kompaniya.hujjatlar': ScrollText, 'kompaniya.integratsiya': Plug, 'kompaniya.audit': History, 'kompaniya.korzinka': Trash2,
  'pult.kompaniyalar': Building2, 'pult.foydalanuvchilar': Users, 'pult.tarif': Wallet, 'pult.ai': Bot,
  'pult.audit': ShieldCheck, 'pult.soglik': HeartPulse, 'pult.kontent': Library,
};
export const QATLAM_IKON: Readonly<Record<string, LucideIcon>> = { men: User, kompaniya: Building2, pult: Crown };

export function sozlamaIkon(qatlam: string, kod: string): LucideIcon {
  return SOZLAMA_IKON[`${qatlam}.${kod}`] ?? QATLAM_IKON[qatlam] ?? User;
}

/** Ko'rinadigan bo'limlarni guruhlarga ajratadi; guruhsizlar oxirgi «Boshqa» guruhiga. Bo'lim yo'qolmaydi, takrorlanmaydi. */
export function guruhla<T extends { kod: string }>(qatlam: string, bolimlar: readonly T[]): { nom: string; bolimlar: T[] }[] {
  const ishlatilgan = new Set<string>();
  const chiqish = (SOZLAMA_GURUH[qatlam] ?? []).map((g) => ({
    nom: g.nom,
    bolimlar: g.kodlar.flatMap((k) => {
      const b = bolimlar.find((x) => x.kod === k);
      if (!b || ishlatilgan.has(k)) return [];
      ishlatilgan.add(k);
      return [b];
    }),
  })).filter((g) => g.bolimlar.length > 0);
  const qolgan = bolimlar.filter((b) => !ishlatilgan.has(b.kod));
  if (qolgan.length) chiqish.push({ nom: 'Boshqa', bolimlar: [...qolgan] });
  return chiqish;
}
