/**
 * SuhbatChat yadrosi — bitta suhbatning (1:1 yoki guruh) xabarlari, a'zolari va o'qish kursorlari.
 * Sof funksiyalar: holat faqat `sql` da; vaqt tashqaridan (`hozir`) beriladi. DO o'rami: chat-do.ts.
 *
 * Qator yozish byudjeti (ADR §2): xabar = 1 qator (+ klient_id unique indeksi); o'qildi = 1 qator.
 * "Yozmoqda"/onlayn bu yerda YO'Q (faqat xotira, user-do).
 */
import { qidiruvKaliti } from '../../../frontend/src/i18n/lotin-kirill';
import {
  GURUH_AZO_MAX, SAHIFA_MAX, SAHIFA_SUKUT, SuhbatXato, matnTekshir,
  type Aktor, type AzoRol, type SuhbatInfo, type SuhbatTuri, type Xabar,
} from './kontrakt';
import { bitta, type Sql } from './sql';

export const CHAT_SXEMA = [
  `create table if not exists meta (k text primary key, v text not null)`,
  `create table if not exists azo (
     u integer primary key, rol text not null, qoshildi integer not null,
     oqilgan integer not null default 0, chiqdi integer)`,
  `create table if not exists xabar (
     seq integer primary key, klient_id text not null unique, muallif integer not null, vaqt integer not null,
     turi text not null default 'matn', matn text, qidiruv text, javob_seq integer,
     forward text, media text, tahrirlandi integer, ochirildi integer)`,
];

export function chatSxema(sql: Sql): void {
  for (const s of CHAT_SXEMA) sql.exec(s);
}

type Meta = { id: string; turi: SuhbatTuri; nom: string | null; kompaniya_id: number | null; yaratuvchi: number; yaratildi: number };

export function metaOl(sql: Sql): Meta | null {
  const q = sql.exec<{ k: string; v: string }>(`select k, v from meta`);
  if (!q.length) return null;
  const m = Object.fromEntries(q.map(r => [r.k, r.v]));
  return {
    id: m.id, turi: m.turi as SuhbatTuri, nom: m.nom ?? null,
    kompaniya_id: m.kompaniya_id ? Number(m.kompaniya_id) : null,
    yaratuvchi: Number(m.yaratuvchi), yaratildi: Number(m.yaratildi),
  };
}

export type YaratKirish = {
  id: string; turi: SuhbatTuri; nom: string | null; kompaniya_id: number | null;
  yaratuvchi: number; azolar: number[]; hozir: number;
};

/**
 * Suhbatni yaratadi. Idempotent: xuddi shu id qayta kelsa — mavjud holat qaytadi (`yangi:false`).
 * Boshqa turdagi suhbat bilan ziddiyat — TURI_ZIDD.
 */
export function chatYarat(sql: Sql, k: YaratKirish): { info: SuhbatInfo; yangi: boolean } {
  const bor = metaOl(sql);
  if (bor) {
    if (bor.turi !== k.turi || bor.kompaniya_id !== k.kompaniya_id) throw new SuhbatXato('TURI_ZIDD', 409);
    return { info: infoOl(sql)!, yangi: false };
  }
  const azolar = [...new Set([k.yaratuvchi, ...k.azolar])];
  if (k.turi === 'dm' && azolar.length !== 2) throw new SuhbatXato('NOTOGRI_SOROV');
  if (azolar.length > GURUH_AZO_MAX) throw new SuhbatXato('AZO_KOP');
  const meta: Record<string, string | null> = {
    id: k.id, turi: k.turi, nom: k.nom, kompaniya_id: k.kompaniya_id == null ? null : String(k.kompaniya_id),
    yaratuvchi: String(k.yaratuvchi), yaratildi: String(k.hozir),
  };
  for (const [kk, v] of Object.entries(meta)) if (v != null) sql.exec(`insert into meta (k, v) values (?, ?)`, kk, v);
  for (const u of azolar) {
    const rol: AzoRol = k.turi === 'guruh' && u === k.yaratuvchi ? 'egasi' : 'azo';
    sql.exec(`insert into azo (u, rol, qoshildi) values (?, ?, ?)`, u, rol, k.hozir);
  }
  return { info: infoOl(sql)!, yangi: true };
}

/**
 * Taklif havolasi orqali a'zo qilish (BFF havolani serverda tekshirgan). Faqat kompaniyasiz guruh. Idempotent:
 * allaqachon faol a'zo bo'lsa `yangi:false`; chiqib ketgan a'zo qaytadi. Sig'im GURUH_AZO_MAX.
 */
export function azoQosh(sql: Sql, u: number, hozir: number): { yangi: boolean } {
  const m = metaOl(sql);
  if (!m) throw new SuhbatXato('SUHBAT_TOPILMADI', 404);
  if (m.turi !== 'guruh' || m.kompaniya_id != null) throw new SuhbatXato('KOMPANIYA_YOPIQ', 403);
  const bor = bitta(sql.exec<{ chiqdi: number | null }>(`select chiqdi from azo where u = ?`, u));
  if (bor && bor.chiqdi == null) return { yangi: false };
  const soni = Number(bitta(sql.exec<{ n: number }>(`select count(*) as n from azo where chiqdi is null`))?.n ?? 0);
  if (soni >= GURUH_AZO_MAX) throw new SuhbatXato('AZO_KOP');
  if (bor) sql.exec(`update azo set chiqdi = null, qoshildi = ? where u = ?`, hozir, u);
  else sql.exec(`insert into azo (u, rol, qoshildi) values (?, 'azo', ?)`, u, hozir);
  return { yangi: true };
}

export function infoOl(sql: Sql): SuhbatInfo | null {
  const m = metaOl(sql);
  if (!m) return null;
  const azolar = sql.exec<{ u: number; rol: string; oqilgan: number }>(
    `select u, rol, oqilgan from azo where chiqdi is null order by u`,
  ).map(r => ({ u: Number(r.u), rol: r.rol as AzoRol, oqilgan: Number(r.oqilgan) }));
  return { ...m, azolar, oxirgi_seq: oxirgiSeq(sql) };
}

export function oxirgiSeq(sql: Sql): number {
  return Number(bitta(sql.exec<{ s: number | null }>(`select max(seq) as s from xabar`))?.s ?? 0);
}

/**
 * Kirish huquqi: suhbat bor, aktor faol a'zo; kompaniya guruhi bo'lsa — aktor shu kompaniyaning FAOL a'zosi
 * (BFF har so'rovda yangi DB vakolatidan beradi). Kompaniyadan chiqqan odam guruhni ko'rmaydi, 1:1 suhbatlari esa qoladi.
 */
export function kirish(sql: Sql, aktor: Aktor): Meta {
  const m = metaOl(sql);
  if (!m) throw new SuhbatXato('SUHBAT_TOPILMADI', 404);
  const a = bitta(sql.exec(`select u from azo where u = ? and chiqdi is null`, aktor.u));
  if (!a) throw new SuhbatXato('AZO_EMAS', 403);
  if (m.kompaniya_id != null && !aktor.kompaniyalar.includes(m.kompaniya_id)) throw new SuhbatXato('KOMPANIYA_YOPIQ', 403);
  return m;
}

type XabarQator = {
  seq: number; klient_id: string; muallif: number; vaqt: number; turi: string; matn: string | null;
  javob_seq: number | null; tahrirlandi: number | null; ochirildi: number | null;
};
const USTUNLAR = `seq, klient_id, muallif, vaqt, turi, matn, javob_seq, tahrirlandi, ochirildi`;

function xabarga(id: string, r: XabarQator): Xabar {
  const ochirildi = r.ochirildi != null;
  return {
    suhbat: id, seq: Number(r.seq), klient_id: r.klient_id, muallif: Number(r.muallif), vaqt: Number(r.vaqt),
    turi: 'matn', matn: ochirildi ? null : r.matn, javob_seq: r.javob_seq == null ? null : Number(r.javob_seq),
    tahrirlandi: r.tahrirlandi == null ? null : Number(r.tahrirlandi), ochirildi,
  };
}

export type YozKirish = { klient_id: string; matn: string; javob_seq?: number | null; hozir: number };

/**
 * Xabar yozadi. Idempotent (`klient_id` = operation_id): takror yuborishda xuddi shu xabar qaytadi (`yangi:false`),
 * boshqa muallif/matn bilan bir xil klient_id — KLIENT_ID_ZIDD. Javob (reply) faqat shu suhbatdagi mavjud xabarga.
 */
export function xabarYoz(sql: Sql, aktor: Aktor, k: YozKirish): { xabar: Xabar; yangi: boolean } {
  const m = kirish(sql, aktor);
  k = { ...k, matn: matnTekshir(k.matn) }; // har kirish yo'li (HTTP, WS, ichki) uchun bir xil normallash
  const bor = bitta(sql.exec<XabarQator>(`select ${USTUNLAR} from xabar where klient_id = ?`, k.klient_id));
  if (bor) {
    if (Number(bor.muallif) !== aktor.u || bor.matn !== k.matn) throw new SuhbatXato('KLIENT_ID_ZIDD', 409);
    return { xabar: xabarga(m.id, bor), yangi: false };
  }
  const javob = k.javob_seq ?? null;
  if (javob != null && !bitta(sql.exec(`select seq from xabar where seq = ?`, javob))) throw new SuhbatXato('NOTOGRI_SOROV');
  const seq = oxirgiSeq(sql) + 1;
  sql.exec(
    `insert into xabar (seq, klient_id, muallif, vaqt, turi, matn, qidiruv, javob_seq) values (?, ?, ?, ?, 'matn', ?, ?, ?)`,
    seq, k.klient_id, aktor.u, k.hozir, k.matn, qidiruvKaliti(k.matn), javob,
  );
  // O'z xabari o'qilgan hisoblanadi (o'qilmaganlar soniga kirmaydi).
  sql.exec(`update azo set oqilgan = ? where u = ? and oqilgan < ?`, seq, aktor.u, seq);
  return {
    xabar: { suhbat: m.id, seq, klient_id: k.klient_id, muallif: aktor.u, vaqt: k.hozir, turi: 'matn', matn: k.matn, javob_seq: javob, tahrirlandi: null, ochirildi: false },
    yangi: true,
  };
}

/** Tarix: `oldin` dan kichik seq'li oxirgi `limit` ta xabar, o'sish tartibida (eski → yangi). */
export function tarix(sql: Sql, aktor: Aktor, q: { oldin?: number | null; limit?: number | null }): { xabarlar: Xabar[]; yana: boolean } {
  const m = kirish(sql, aktor);
  const limit = Math.min(Math.max(1, q.limit ?? SAHIFA_SUKUT), SAHIFA_MAX);
  const oldin = q.oldin ?? Number.MAX_SAFE_INTEGER;
  const qatorlar = sql.exec<XabarQator>(
    `select ${USTUNLAR} from xabar where seq < ? order by seq desc limit ?`, oldin, limit + 1,
  );
  const yana = qatorlar.length > limit;
  return { xabarlar: qatorlar.slice(0, limit).reverse().map(r => xabarga(m.id, r)), yana };
}

/**
 * O'qildi kursori: faqat oldinga siljiydi, oxirgi seq dan oshmaydi. Qaytadi: yangi kursor va qolgan o'qilmaganlar soni
 * (boshqalarning kursordan keyingi xabarlari).
 */
export function oqildi(sql: Sql, aktor: Aktor, seq: number): { oqilgan: number; oqilmagan: number; ozgardi: boolean } {
  kirish(sql, aktor);
  const chegara = Math.min(seq, oxirgiSeq(sql));
  const joriy = Number(bitta(sql.exec<{ oqilgan: number }>(`select oqilgan from azo where u = ?`, aktor.u))?.oqilgan ?? 0);
  const yangi = Math.max(joriy, chegara);
  if (yangi !== joriy) sql.exec(`update azo set oqilgan = ? where u = ?`, yangi, aktor.u);
  const qoldi = Number(bitta(sql.exec<{ n: number }>(
    `select count(*) as n from xabar where seq > ? and muallif <> ?`, yangi, aktor.u,
  ))?.n ?? 0);
  return { oqilgan: yangi, oqilmagan: qoldi, ozgardi: yangi !== joriy };
}

/** Fan-out uchun: faol a'zolar ro'yxati. */
export function faolAzolar(sql: Sql): number[] {
  return sql.exec<{ u: number }>(`select u from azo where chiqdi is null order by u`).map(r => Number(r.u));
}
