/**
 * quruvchi/brigada-hisobot.ts — brigadaning KUNLIK hisoboti: kim ishladi, qaysi ishda, qancha hajm.
 * Manbalar mavjud yozuvlar: fakt (t2_akt / t2_akt_qator, ish qatorlari), tabel («K» — keldi) va naryad (brigada, davr, smeta qatorlari).
 * Ishni brigadaga BOG'LASH faqat naryad orqali: shu kuni faol naryadda shu smeta qatori bo'lsa — o'sha brigada.
 * Qator bir kunda ikki faol naryadda bo'lsa — «bir nechta brigada» (taxmin qilinmaydi). Naryadsiz ish — «brigadasi noma'lum».
 * Odamlar brigadaga bo'linmaydi: tabelda brigada a'zoligi yo'q (umumiy ro'yxat). Pul yo'q.
 */
import { birlikBoyicha, kun10, r3, type BirlikJami } from './umumiy';

export type FaktKirish = { sana: string; qatorId: number; kod: string | null; nom: string; birlik: string | null; hajm: number };
export type OdamKirish = { sana: string; ism: string };
export type NaryadKirish = {
  raqam: string; usta: string; brigada: string | null; dan: string | null; gacha: string | null; yaratildi: string | null;
  /** Naryaddagi smeta qatorlari; null — tafsilot o'qilmagan (bog'lab bo'lmaydi). */
  qatorIdlar: number[] | null;
};

export type BrigadaIsh = { qatorId: number; kod: string | null; nom: string; birlik: string | null; hajm: number };
export type BrigadaKun = {
  raqam: string; usta: string; brigada: string | null; ishlar: BrigadaIsh[]; jami: BirlikJami[];
  /** Naryad tafsiloti o'qilmagan — ishlar bog'lanmadi. */
  tafsilotYoq: boolean;
};
export type BrigadaHisobot = {
  sana: string;
  brigadalar: BrigadaKun[];
  /** Hech bir faol naryadda yo'q ishlar. */
  brigadasiz: BrigadaIsh[];
  /** Bir kunda bir nechta faol naryadda bo'lgan qatorlar. */
  ikkilangan: Array<BrigadaIsh & { naryadlar: string[] }>;
  odamlar: string[];
  jami: BirlikJami[];
};

/** Naryad shu kuni faolmi (davr yo'q bo'lsa — yaratilgan kun). */
export function naryadFaolmi(n: Pick<NaryadKirish, 'dan' | 'gacha' | 'yaratildi'>, sana: string): boolean {
  const dn = kun10(n.dan) ?? kun10(n.yaratildi);
  const gc = kun10(n.gacha) ?? dn;
  return !!dn && !!gc && sana >= dn && sana <= gc;
}

function kunIshlari(fakt: readonly FaktKirish[], sana: string): BrigadaIsh[] {
  const m = new Map<number, BrigadaIsh>();
  for (const f of fakt) {
    if (f.sana.slice(0, 10) !== sana || !Number.isFinite(f.hajm) || f.hajm === 0) continue;
    const e = m.get(f.qatorId);
    if (e) e.hajm = r3(e.hajm + f.hajm);
    else m.set(f.qatorId, { qatorId: f.qatorId, kod: f.kod, nom: f.nom, birlik: f.birlik, hajm: r3(f.hajm) });
  }
  return [...m.values()].sort((a, b) => (a.kod ?? '').localeCompare(b.kod ?? '', 'ru') || a.qatorId - b.qatorId);
}

export function brigadaHisoboti(p: { sana: string; fakt: readonly FaktKirish[]; odam: readonly OdamKirish[]; naryad: readonly NaryadKirish[] }): BrigadaHisobot {
  const ishlar = kunIshlari(p.fakt, p.sana);
  const faol = p.naryad.filter((n) => naryadFaolmi(n, p.sana));
  const egalar = new Map<number, NaryadKirish[]>();
  for (const n of faol) for (const id of n.qatorIdlar ?? []) { const l = egalar.get(id) ?? []; if (!l.includes(n)) l.push(n); egalar.set(id, l); }
  const brigadalar: BrigadaKun[] = faol.map((n) => ({ raqam: n.raqam, usta: n.usta, brigada: n.brigada, ishlar: [], jami: [], tafsilotYoq: n.qatorIdlar == null }));
  const brigadasiz: BrigadaIsh[] = [];
  const ikkilangan: BrigadaHisobot['ikkilangan'] = [];
  for (const i of ishlar) {
    const e = egalar.get(i.qatorId) ?? [];
    if (e.length === 1) brigadalar[faol.indexOf(e[0])].ishlar.push(i);
    else if (e.length > 1) ikkilangan.push({ ...i, naryadlar: e.map((n) => n.raqam) });
    else brigadasiz.push(i);
  }
  for (const b of brigadalar) b.jami = birlikBoyicha(b.ishlar);
  const odamlar = [...new Set(p.odam.filter((o) => o.sana.slice(0, 10) === p.sana).map((o) => o.ism))].sort((a, b) => a.localeCompare(b, 'ru'));
  return { sana: p.sana, brigadalar, brigadasiz, ikkilangan, odamlar, jami: birlikBoyicha(ishlar) };
}

/** Davr bo'yicha qisqa ko'rinish: har kun nechta ish, odam, faol brigada. */
export function brigadaDavri(p: { kunlar: readonly string[]; fakt: readonly FaktKirish[]; odam: readonly OdamKirish[]; naryad: readonly NaryadKirish[] }) {
  return p.kunlar.map((sana) => ({
    sana,
    ishSoni: new Set(p.fakt.filter((f) => f.sana.slice(0, 10) === sana && f.hajm !== 0).map((f) => f.qatorId)).size,
    odamSoni: new Set(p.odam.filter((o) => o.sana.slice(0, 10) === sana).map((o) => o.ism)).size,
    brigadaSoni: p.naryad.filter((n) => naryadFaolmi(n, sana)).length,
  }));
}
