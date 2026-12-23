/**
 * SuhbatUser yadrosi — bitta foydalanuvchining suhbatlar ro'yxati va o'qilmaganlar soni.
 * Ro'yxat qatori SuhbatChat fan-out hodisasidan yangilanadi (idempotent: seq bo'yicha).
 */
import { xabarKorinishi, type Aktor, type RoyxatElement, type SuhbatSozlama, type SuhbatTuri, type Xabar } from './kontrakt';
import { bitta, type Sql } from './sql';

export const USER_SXEMA = [
  `create table if not exists royxat (
     suhbat text primary key, turi text not null, nom text, kompaniya_id integer, hamroh integer,
     oxirgi_seq integer not null default 0, oxirgi_vaqt integer not null default 0, oxirgi_muallif integer,
     oxirgi_korinish text, oqilgan integer not null default 0, oqilmagan integer not null default 0)`,
  `create table if not exists royxat_sozlama (
     suhbat text primary key, qadalgan integer not null default 0, ovozsiz integer not null default 0, arxiv integer not null default 0)`,
];

export function userSxema(sql: Sql): void {
  for (const s of USER_SXEMA) sql.exec(s);
}

/** Suhbat haqida ro'yxat uchun zarur ma'lumot (fan-out bilan keladi). */
export type SuhbatKarta = { suhbat: string; turi: SuhbatTuri; nom: string | null; kompaniya_id: number | null; azolar: number[]; yaratildi: number };

type RoyxatQator = {
  suhbat: string; turi: string; nom: string | null; kompaniya_id: number | null; hamroh: number | null;
  oxirgi_seq: number; oxirgi_vaqt: number; oxirgi_muallif: number | null; oxirgi_korinish: string | null;
  oqilgan: number; oqilmagan: number;
};

const elementga = (r: RoyxatQator): RoyxatElement => ({
  suhbat: r.suhbat, turi: r.turi as SuhbatTuri, nom: r.nom,
  kompaniya_id: r.kompaniya_id == null ? null : Number(r.kompaniya_id),
  hamroh: r.hamroh == null ? null : Number(r.hamroh),
  oxirgi_seq: Number(r.oxirgi_seq), oxirgi_vaqt: Number(r.oxirgi_vaqt),
  oxirgi_muallif: r.oxirgi_muallif == null ? null : Number(r.oxirgi_muallif),
  oxirgi_korinish: r.oxirgi_korinish, oqilgan: Number(r.oqilgan), oqilmagan: Number(r.oqilmagan),
});

export function elementOl(sql: Sql, suhbat: string): RoyxatElement | null {
  const r = bitta(sql.exec<RoyxatQator>(`select * from royxat where suhbat = ?`, suhbat));
  return r ? elementga(r) : null;
}

/** Suhbat ro'yxatga qo'shiladi (yaratilganda). Mavjud bo'lsa — o'zgarmaydi. */
export function royxatgaQosh(sql: Sql, men: number, k: SuhbatKarta): RoyxatElement {
  const hamroh = k.turi === 'dm' ? (k.azolar.find(u => u !== men) ?? null) : null;
  sql.exec(
    `insert into royxat (suhbat, turi, nom, kompaniya_id, hamroh, oxirgi_vaqt) values (?, ?, ?, ?, ?, ?)
     on conflict(suhbat) do nothing`,
    k.suhbat, k.turi, k.nom, k.kompaniya_id, hamroh, k.yaratildi,
  );
  return elementOl(sql, k.suhbat)!;
}

/**
 * Yangi xabar hodisasi. Takror (yoki eski) seq ro'yxatni o'zgartirmaydi; boshqaning xabari o'qilmaganni 1 ga oshiradi.
 * O'z xabari — kursor ham shu seq ga siljiydi.
 */
export function xabarKeldi(sql: Sql, men: number, k: SuhbatKarta, x: Xabar): { element: RoyxatElement; ozgardi: boolean } {
  royxatgaQosh(sql, men, k);
  const joriy = elementOl(sql, k.suhbat)!;
  if (x.seq <= joriy.oxirgi_seq) return { element: joriy, ozgardi: false };
  const ozim = x.muallif === men;
  sql.exec(
    `update royxat set oxirgi_seq = ?, oxirgi_vaqt = ?, oxirgi_muallif = ?, oxirgi_korinish = ?,
       oqilgan = case when ? then ? else oqilgan end,
       oqilmagan = case when ? then 0 else oqilmagan + 1 end
     where suhbat = ?`,
    x.seq, x.vaqt, x.muallif, xabarKorinishi(x), ozim ? 1 : 0, x.seq, ozim ? 1 : 0, k.suhbat,
  );
  return { element: elementOl(sql, k.suhbat)!, ozgardi: true };
}

/** Eski xabar o'zgardi (tahrir/o'chirish/reaksiya): ro'yxatdagi oxirgi xabar bo'lsa ko'rinishi yangilanadi. Qaytadi: o'zgargan qator yoki null. */
export function xabarOzgardi(sql: Sql, x: Xabar): RoyxatElement | null {
  const e = elementOl(sql, x.suhbat);
  const k = xabarKorinishi(x);
  if (!e || e.oxirgi_seq !== x.seq || e.oxirgi_korinish === k) return null;
  sql.exec(`update royxat set oxirgi_korinish = ? where suhbat = ?`, k, x.suhbat);
  return { ...e, oxirgi_korinish: k };
}

type SozlamaQator = { suhbat: string; qadalgan: number; ovozsiz: number; arxiv: number };
const sozlamaga = (r: SozlamaQator): SuhbatSozlama => ({ qadalgan: !!r.qadalgan, ovozsiz: !!r.ovozsiz, arxiv: !!r.arxiv });
export function sozlamaOl(sql: Sql, suhbat: string): SuhbatSozlama {
  const r = bitta(sql.exec<SozlamaQator>(`select * from royxat_sozlama where suhbat = ?`, suhbat));
  return r ? sozlamaga(r) : { qadalgan: false, ovozsiz: false, arxiv: false };
}
/** Qadash / ovozsiz / arxiv. Arxivlangan suhbat qadalmaydi. Suhbat ro'yxatda borligini chaqiruvchi tekshiradi. */
export function sozlamaYoz(sql: Sql, suhbat: string, q: Partial<SuhbatSozlama>): SuhbatSozlama {
  const s = { ...sozlamaOl(sql, suhbat), ...q };
  if (q.arxiv) s.qadalgan = false; else if (q.qadalgan) s.arxiv = false;
  sql.exec(
    `insert into royxat_sozlama (suhbat, qadalgan, ovozsiz, arxiv) values (?, ?, ?, ?)
     on conflict (suhbat) do update set qadalgan = excluded.qadalgan, ovozsiz = excluded.ovozsiz, arxiv = excluded.arxiv`,
    suhbat, s.qadalgan ? 1 : 0, s.ovozsiz ? 1 : 0, s.arxiv ? 1 : 0,
  );
  return s;
}
/** Barcha sozlamali suhbatlar (faqat ro'yxatda ko'rinadiganlari). */
export function sozlamalarOl(sql: Sql, korinadi: readonly RoyxatElement[]): Record<string, SuhbatSozlama> {
  const bor = new Set(korinadi.map(e => e.suhbat));
  return Object.fromEntries(sql.exec<SozlamaQator>(`select * from royxat_sozlama`).filter(r => bor.has(r.suhbat)).map(r => [r.suhbat, sozlamaga(r)]));
}

/** O'qildi natijasi (SuhbatChat hisoblagan) ro'yxatga yoziladi; kursor orqaga ketmaydi. */
export function oqildiQayd(sql: Sql, suhbat: string, oqilgan: number, oqilmagan: number): RoyxatElement | null {
  sql.exec(
    `update royxat set oqilgan = max(oqilgan, ?), oqilmagan = ? where suhbat = ? and oqilgan <= ?`,
    oqilgan, oqilmagan, suhbat, oqilgan,
  );
  return elementOl(sql, suhbat);
}

/**
 * Ro'yxat: oxirgi faollik bo'yicha. Kompaniya guruhi faqat aktor hozir shu kompaniyaning faol a'zosi bo'lsa ko'rinadi
 * (chiqqan odam guruhni ko'rmaydi; 1:1 va shaxsiy guruhlar doim ko'rinadi).
 */
export function royxatOl(sql: Sql, aktor: Aktor): RoyxatElement[] {
  return sql.exec<RoyxatQator>(`select * from royxat order by oxirgi_vaqt desc, suhbat`)
    .map(elementga)
    .filter(e => e.kompaniya_id == null || aktor.kompaniyalar.includes(e.kompaniya_id));
}

/** O'qilmagan xabarlar xaritasi (suhbat id -> son, faqat > 0): WS salom bilan keladi — nishon uchun HTTP so'rovi kerak emas. */
export function oqilmaganXarita(sql: Sql, aktor: Aktor): Record<string, number> {
  const x: Record<string, number> = {};
  const ovozsiz = new Set(ovozsizlar(sql));
  for (const e of royxatOl(sql, aktor)) if (e.oqilmagan > 0 && !ovozsiz.has(e.suhbat)) x[e.suhbat] = e.oqilmagan;
  return x;
}

/** Ovozsiz qilingan suhbatlar: nishonga (umumiy o'qilmaganlar soniga) kirmaydi. */
export const ovozsizlar = (sql: Sql): string[] => sql.exec<{ suhbat: string }>(`select suhbat from royxat_sozlama where ovozsiz = 1`).map(r => r.suhbat);
