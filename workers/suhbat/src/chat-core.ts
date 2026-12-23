/**
 * SuhbatChat yadrosi — bitta suhbatning (1:1 yoki guruh) xabarlari, a'zolari va o'qish kursorlari.
 * Sof funksiyalar: holat faqat `sql` da; vaqt tashqaridan (`hozir`) beriladi. DO o'rami: chat-do.ts.
 *
 * Qator yozish byudjeti (ADR §2): xabar = 1 qator (+ klient_id unique indeksi); o'qildi = 1 qator.
 * "Yozmoqda"/onlayn bu yerda YO'Q (faqat xotira, user-do).
 */
import { qidiruvKaliti } from '../../../frontend/src/i18n/lotin-kirill';
import {
  GURUH_AZO_MAX, KARTA_BELGI, QIDIRUV_MIN, REAKSIYALAR, SAHIFA_MAX, SAHIFA_SUKUT, SuhbatXato, TAHRIR_MUDDAT_MS, matnTekshir,
  type Aktor, type AzoRol, type KartaHavola, type MediaMeta, type Reaksiya, type SuhbatInfo, type SuhbatTuri, type Uzatilgan, type Xabar,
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
  `create table if not exists reaksiya (seq integer not null, u integer not null, e text not null, primary key (seq, u)) without rowid`,
  // 1:1 suhbatda kim bloklagan (BFF yozadi): WebSocket orqali yuborish ham blokni chetlab o'tolmaydi
  `create table if not exists blok (u integer primary key)`,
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
  javob_seq: number | null; tahrirlandi: number | null; ochirildi: number | null; forward: string | null; media: string | null;
};
const USTUNLAR = `seq, klient_id, muallif, vaqt, turi, matn, javob_seq, tahrirlandi, ochirildi, forward, media`;

/** Qator -> kontrakt shakli. Bazada turi='karta' bo'lsa `media` ustunida hujjat havolasi; tashqariga turi='matn' (eski klient belgi matnini ko'rsatadi). */
function xabarga(id: string, r: XabarQator, reaksiyalar?: Reaksiya[]): Xabar {
  const ochirildi = r.ochirildi != null;
  const x: Xabar = {
    suhbat: id, seq: Number(r.seq), klient_id: r.klient_id, muallif: Number(r.muallif), vaqt: Number(r.vaqt),
    turi: r.turi === 'media' && !ochirildi ? 'media' : 'matn', matn: ochirildi ? null : r.matn, javob_seq: r.javob_seq == null ? null : Number(r.javob_seq),
    tahrirlandi: r.tahrirlandi == null ? null : Number(r.tahrirlandi), ochirildi,
  };
  if (ochirildi) return x;
  if (r.media) { if (r.turi === 'karta') x.karta = JSON.parse(r.media) as KartaHavola; else x.media = JSON.parse(r.media) as MediaMeta; }
  if (r.forward) x.forward = JSON.parse(r.forward) as Uzatilgan;
  if (reaksiyalar?.length) x.reaksiyalar = reaksiyalar;
  return x;
}

function reaksiyaOl(sql: Sql, dan: number, gacha: number): Map<number, Reaksiya[]> {
  const m = new Map<number, Reaksiya[]>();
  for (const r of sql.exec<{ seq: number; u: number; e: string }>(`select seq, u, e from reaksiya where seq between ? and ? order by seq, e, u`, dan, gacha)) {
    const l = m.get(Number(r.seq)) ?? [];
    const bor = l.find(x => x.e === r.e);
    if (bor) bor.u.push(Number(r.u)); else l.push({ e: r.e, u: [Number(r.u)] });
    m.set(Number(r.seq), l);
  }
  return m;
}
/** Qatorlar -> xabarlar, reaksiyalari bitta qo'shimcha so'rovda. */
function xabarlarga(sql: Sql, id: string, q: XabarQator[]): Xabar[] {
  if (!q.length) return [];
  const s = q.map(r => Number(r.seq));
  const re = reaksiyaOl(sql, Math.min(...s), Math.max(...s));
  return q.map(r => xabarga(id, r, re.get(Number(r.seq))));
}

/** Bitta xabar (a'zolik tekshirilgan): media yuklab olish va uzatish uchun. Yo'q yoki o'chirilgan — SUHBAT_TOPILMADI. */
export function xabarOl(sql: Sql, aktor: Aktor, seq: number): Xabar {
  const m = kirish(sql, aktor);
  return xabarlarga(sql, m.id, [ozgartiriladigan(sql, seq)])[0];
}

/** Matnli xabar (HTTP/WS) yoki BFF tuzgan maxsus xabar: media (matn = izoh yoki null), hujjat kartasi, uzatilgan. */
export type YozKirish = { klient_id: string; matn: string | null; javob_seq?: number | null; hozir: number; media?: MediaMeta | null; karta?: KartaHavola | null; forward?: Uzatilgan | null };

/**
 * Xabar yozadi. Idempotent (`klient_id` = operation_id): takror yuborishda xuddi shu xabar qaytadi (`yangi:false`),
 * boshqa muallif/matn bilan bir xil klient_id — KLIENT_ID_ZIDD. Javob (reply) faqat shu suhbatdagi mavjud xabarga.
 */
export function xabarYoz(sql: Sql, aktor: Aktor, k: YozKirish): { xabar: Xabar; yangi: boolean } {
  const m = kirish(sql, aktor);
  // Har kirish yo'li (HTTP, WS, ichki) uchun bir xil normallash; matnsiz faqat media yoki karta bo'ladi.
  const izoh = (k.media || k.karta) && !k.matn?.trim() ? null : matnTekshir(k.matn);
  const matn = k.karta ? KARTA_BELGI[k.karta.jadval] + (izoh ? '\n' + izoh : '') : izoh;
  const bor = bitta(sql.exec<XabarQator>(`select ${USTUNLAR} from xabar where klient_id = ?`, k.klient_id));
  if (bor) {
    // Tahrirlangan/o'chirilgan xabarning kech qolgan takrori zidd emas: hozirgi holati qaytadi.
    if (Number(bor.muallif) !== aktor.u || (bor.matn !== matn && bor.tahrirlandi == null && bor.ochirildi == null)) throw new SuhbatXato('KLIENT_ID_ZIDD', 409);
    return { xabar: xabarlarga(sql, m.id, [bor])[0], yangi: false };
  }
  if (m.turi === 'dm' && bitta(sql.exec(`select u from blok limit 1`))) throw new SuhbatXato('RUXSAT_YOQ', 403);
  const javob = k.javob_seq ?? null;
  if (javob != null && !bitta(sql.exec(`select seq from xabar where seq = ?`, javob))) throw new SuhbatXato('NOTOGRI_SOROV');
  const seq = oxirgiSeq(sql) + 1;
  const turi = k.media ? 'media' : k.karta ? 'karta' : 'matn';
  const media = k.media ? JSON.stringify(k.media) : k.karta ? JSON.stringify(k.karta) : null;
  const forward = k.forward ? JSON.stringify(k.forward) : null;
  sql.exec(
    `insert into xabar (seq, klient_id, muallif, vaqt, turi, matn, qidiruv, javob_seq, forward, media) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    seq, k.klient_id, aktor.u, k.hozir, turi, matn, qidiruvKaliti([matn, k.media?.nom].filter(Boolean).join(' ')), javob, forward, media,
  );
  // O'z xabari o'qilgan hisoblanadi (o'qilmaganlar soniga kirmaydi).
  sql.exec(`update azo set oqilgan = ? where u = ? and oqilgan < ?`, seq, aktor.u, seq);
  return {
    xabar: xabarga(m.id, { seq, klient_id: k.klient_id, muallif: aktor.u, vaqt: k.hozir, turi, matn, javob_seq: javob, tahrirlandi: null, ochirildi: null, forward, media }),
    yangi: true,
  };
}

function ozgartiriladigan(sql: Sql, seq: number): XabarQator {
  const r = bitta(sql.exec<XabarQator>(`select ${USTUNLAR} from xabar where seq = ?`, seq));
  if (!r || r.ochirildi != null) throw new SuhbatXato('SUHBAT_TOPILMADI', 404);
  return r;
}

/** Tahrir: faqat o'z matnli xabari (yoki media izohi), 48 soat ichida; uzatilgan xabar va hujjat kartasi tahrirlanmaydi. */
export function xabarTahrir(sql: Sql, aktor: Aktor, k: { seq: number; matn: string; hozir: number }): { xabar: Xabar; ozgardi: boolean } {
  const m = kirish(sql, aktor);
  const matn = matnTekshir(k.matn);
  const r = ozgartiriladigan(sql, k.seq);
  if (Number(r.muallif) !== aktor.u || r.forward || r.turi === 'karta') throw new SuhbatXato('RUXSAT_YOQ', 403);
  if (k.hozir - Number(r.vaqt) > TAHRIR_MUDDAT_MS) throw new SuhbatXato('MUDDAT_OTDI', 409);
  if (r.matn === matn) return { xabar: xabarlarga(sql, m.id, [r])[0], ozgardi: false };
  const nom = r.media ? (JSON.parse(r.media) as MediaMeta).nom : null;
  sql.exec(`update xabar set matn = ?, qidiruv = ?, tahrirlandi = ? where seq = ?`, matn, qidiruvKaliti([matn, nom].filter(Boolean).join(' ')), k.hozir, k.seq);
  return { xabar: xabarlarga(sql, m.id, [{ ...r, matn, tahrirlandi: k.hozir }])[0], ozgardi: true };
}

/** O'chirish (hammada): o'z xabari 48 soat ichida; guruh egasi/admini istalganini. Iz qoladi («Xabar o'chirildi»), mazmun bazadan ketadi. */
export function xabarOchir(sql: Sql, aktor: Aktor, k: { seq: number; hozir: number }): { xabar: Xabar } {
  const m = kirish(sql, aktor);
  const r = ozgartiriladigan(sql, k.seq);
  const rol = bitta(sql.exec<{ rol: string }>(`select rol from azo where u = ?`, aktor.u))?.rol;
  if (!(m.turi === 'guruh' && (rol === 'egasi' || rol === 'admin'))) {
    if (Number(r.muallif) !== aktor.u) throw new SuhbatXato('RUXSAT_YOQ', 403);
    if (k.hozir - Number(r.vaqt) > TAHRIR_MUDDAT_MS) throw new SuhbatXato('MUDDAT_OTDI', 409);
  }
  sql.exec(`update xabar set matn = null, qidiruv = null, media = null, forward = null, ochirildi = ? where seq = ?`, k.hozir, k.seq);
  if (bitta(sql.exec(`select seq from reaksiya where seq = ? limit 1`, k.seq))) sql.exec(`delete from reaksiya where seq = ?`, k.seq);
  return { xabar: xabarga(m.id, { ...r, ochirildi: k.hozir }) };
}

/** Reaksiya: bir odam — bitta; o'shasi yana bosilsa yoki e=null — olinadi. */
export function reaksiyaQoy(sql: Sql, aktor: Aktor, k: { seq: number; e: string | null }): { xabar: Xabar } {
  const m = kirish(sql, aktor);
  if (k.e != null && !(REAKSIYALAR as readonly string[]).includes(k.e)) throw new SuhbatXato('NOTOGRI_SOROV');
  const r = ozgartiriladigan(sql, k.seq);
  const bor = bitta(sql.exec<{ e: string }>(`select e from reaksiya where seq = ? and u = ?`, k.seq, aktor.u))?.e ?? null;
  if (k.e == null || bor === k.e) { if (bor) sql.exec(`delete from reaksiya where seq = ? and u = ?`, k.seq, aktor.u); }
  else sql.exec(`insert into reaksiya (seq, u, e) values (?, ?, ?) on conflict (seq, u) do update set e = excluded.e`, k.seq, aktor.u, k.e);
  return { xabar: xabarlarga(sql, m.id, [r])[0] };
}

/** Suhbat ichida qidiruv (lotin/kirill farqisiz): yangidan eskiga. O'chirilgan xabar chiqmaydi (qidiruv ustuni bo'shatilgan). */
export function qidir(sql: Sql, aktor: Aktor, q: { soz: string; oldin?: number | null; limit?: number | null }): { xabarlar: Xabar[]; yana: boolean } {
  const m = kirish(sql, aktor);
  const kalit = qidiruvKaliti(q.soz.slice(0, 100));
  if (kalit.length < QIDIRUV_MIN) throw new SuhbatXato('NOTOGRI_SOROV');
  const limit = Math.min(Math.max(1, q.limit ?? 30), SAHIFA_SUKUT);
  const r = sql.exec<XabarQator>(
    `select ${USTUNLAR} from xabar where seq < ? and qidiruv like ? escape '!' order by seq desc limit ?`,
    q.oldin ?? Number.MAX_SAFE_INTEGER, '%' + kalit.replace(/[!%_]/g, c => '!' + c) + '%', limit + 1,
  );
  return { xabarlar: xabarlarga(sql, m.id, r.slice(0, limit)), yana: r.length > limit };
}

/** 1:1 blok belgisi (aktorning o'zi uchun). O'zgarmasa yozuv yo'q. */
export function blokQoy(sql: Sql, aktor: Aktor, yoq: boolean): void {
  const m = kirish(sql, aktor);
  if (m.turi !== 'dm') throw new SuhbatXato('NOTOGRI_SOROV');
  const bor = !!bitta(sql.exec(`select u from blok where u = ?`, aktor.u));
  if (yoq && !bor) sql.exec(`insert into blok (u) values (?)`, aktor.u);
  else if (!yoq && bor) sql.exec(`delete from blok where u = ?`, aktor.u);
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
  return { xabarlar: xabarlarga(sql, m.id, qatorlar.slice(0, limit).reverse()), yana };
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
