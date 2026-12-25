/**
 * t2-ish-jurnali.ts — «Общий журнал работ» uchun manbalarni davr bo'yicha BIR MARTA o'qiydi (mavjud o'qish funksiyalari qayta ishlatiladi).
 * Yangi RPC faqat to'xtalishlar uchun (t2_maydon_ol_v1, ixtiyoriy manba). Har manba alohida: o'qib bo'lmasa (ruxsat/tarmoq/javob noto'g'ri) — `{ ok: false, sabab }`, boshqalar ishlayveradi.
 * Har javob chegarada tekshiriladi: kutilgan ro'yxat massiv bo'lmasa xato (sahifani yiqitmaydi).
 */
import { sbOqi } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';
import { naryadlarOl } from './t2-naryad';
import { hrOyOl, hrXodimlarOl } from './t2-hr';
import { sbAosrV2Ol, sbLabProtokollarOl, SINOV_NATIJA_NOM, SINOV_TURI_NOM } from './t2-ijro';
import { haqiqiyAkt } from '../lib/aosr-hayot';
import { murojaatlarOl } from './t2-tomon';
import { fotoRoyxatOl } from './t2-foto-dalil';
import { omborHisobot, omborKontekst } from './t2-ombor';
import { funksiyaYoqmi, prostoyOl } from './t2-maydon';
import type { AosrYozuv, FaktYozuv, FotoYozuv, LabYozuv, Manba, ManbaToplam, MaterialYozuv, MurojaatYozuv, NaryadYozuv, OdamYozuv, ProstoyYozuv, TexnikaYozuv } from '../lib/ish-jurnali/yigish';

const yoq = (sabab: string): { ok: false; sabab: string } => ({ ok: false, sabab });
const massiv = (x: unknown): x is unknown[] => Array.isArray(x);
const son = (x: unknown): number | null => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null);
const matn = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : null);
const bo = <T,>(a: readonly T[], n: number): T[][] => { const o: T[][] = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const oylar = (dan: string, gacha: string): string[] => { const o: string[] = []; for (let y = +dan.slice(0, 4), m = +dan.slice(5, 7); `${y}-${String(m).padStart(2, '0')}` <= gacha.slice(0, 7); m++) { if (m > 12) { m = 1; y++; } o.push(`${y}-${String(m).padStart(2, '0')}`); if (o.length > 4) break; } return o; };

/** Server bergan sabab yashirilmaydi: «o'qilmadi» yoniga qo'shiladi (nima tuzatilishi kerakligi ko'rinsin). */
const sababli = (bosh: string, x: unknown): string => {
  const j = x as { error?: unknown; code?: unknown } | null;
  const s = matn(j?.error) ?? matn(j?.code);
  return s ? `${bosh}: ${s}` : bosh;
};

async function catch_<T>(f: () => Promise<Manba<T>>, sabab: string): Promise<Manba<T>> { try { return await f(); } catch { return yoq(sabab); } }

export async function faktOl(obyektId: number, dan: string, gacha: string): Promise<Manba<FaktYozuv>> {
  const a = await sbOqi<{ id: number; sana: string | null }>({ jadval: 't2_akt', filtr: `obyekt_id=eq.${obyektId}&tur=eq.fakt&holat=neq.bekor`, ustunlar: 'id,sana', limit: 20000 });
  if (!a.ok || !massiv(a.qatorlar) || a.toliq === false) return yoq('Fakt hujjatlari o‘qilmadi');
  const sanaOf = new Map<number, string>();
  for (const x of a.qatorlar) { const s = matn(x.sana)?.slice(0, 10); if (s && s >= dan && s <= gacha) sanaOf.set(Number(x.id), s); }
  if (!sanaOf.size) return { ok: true, qatorlar: [] };
  const aq: Array<{ akt_id: number; qator_id: number; hajm: number | null; izoh?: string | null }> = [];
  for (const b of bo([...sanaOf.keys()], 100)) {
    const r = await sbOqi<{ akt_id: number; qator_id: number; hajm: number | null; izoh?: string | null }>({ jadval: 't2_akt_qator', filtr: `obyekt_id=eq.${obyektId}&akt_id=in.(${b.join(',')})&hajm=neq.0`, ustunlar: 'akt_id,qator_id,hajm,izoh', limit: 200000 });
    if (!r.ok || !massiv(r.qatorlar) || r.toliq === false) return yoq('Fakt qatorlari o‘qilmadi');
    aq.push(...r.qatorlar);
  }
  const ids = [...new Set(aq.map((x) => Number(x.qator_id)).filter((x) => Number.isSafeInteger(x) && x > 0))];
  const meta = new Map<number, { kod: string | null; nom: string | null; birlik: string | null; tur: string | null; smetaMinus: boolean }>();
  for (const b of bo(ids, 100)) {
    // versiya: 'tarix' — fakt eski smeta versiyasidagi qatorga yozilgan bo'lishi mumkin (tarix o'qish, A-qoida emas).
    const r = await sbOqi<{ id: number; kod: string | null; nom: string | null; birlik: string | null; tur: string | null; hajm?: number | null }>({ jadval: 't2_qator', filtr: `obyekt_id=eq.${obyektId}&id=in.(${b.join(',')})`, ustunlar: 'id,kod,nom,birlik,tur,hajm', limit: 1000, versiya: 'tarix' });
    if (!r.ok || !massiv(r.qatorlar)) return yoq('Smeta qator nomlari o‘qilmadi');
    for (const x of r.qatorlar) meta.set(Number(x.id), { kod: matn(x.kod), nom: matn(x.nom), birlik: matn(x.birlik), tur: matn(x.tur), smetaMinus: (son(x.hajm) ?? 0) < 0 });
  }
  const out: FaktYozuv[] = [];
  for (const x of aq) {
    const h = son(x.hajm); const mt = meta.get(Number(x.qator_id));
    if (h == null || h === 0 || !mt || (mt.tur && mt.tur !== 'bl')) continue; // faqat ish qatorlari; resurs qatorlari kirmaydi
    // Minus hajm «bajarilgan ish» emas — tuzatish: sababi bilan belgilanadi (saqlangan hajm o'zgarmaydi).
    const tuzatish = h < 0 ? { tuzatish: mt.smetaMinus ? 'smeta_minus' as const : 'kamaytirish' as const, sabab: matn(x.izoh) } : {};
    out.push({ sana: sanaOf.get(Number(x.akt_id))!, qatorId: Number(x.qator_id), kod: mt.kod, nom: mt.nom ?? `#${x.qator_id}`, birlik: mt.birlik, hajm: h, aktId: Number(x.akt_id), ...tuzatish });
  }
  return { ok: true, qatorlar: out };
}

export async function odamOl(kompaniyaId: number, obyektId: number, dan: string, gacha: string): Promise<Manba<OdamYozuv>> {
  const x = await hrXodimlarOl(kompaniyaId);
  if (!('xodimlar' in x) || !massiv(x.xodimlar)) return yoq(sababli('Xodimlar ro‘yxati o‘qilmadi (ruxsat yoki tarmoq)', x));
  const bog = x.xodimlar.filter((e) => massiv(e.obyektlar) && e.obyektlar.some((o) => o.obyekt_id === obyektId && (!o.dan || o.dan <= gacha) && (!o.gacha || o.gacha >= dan)));
  const out: OdamYozuv[] = [];
  for (const oy of oylar(dan, gacha)) {
    const t = await hrOyOl(kompaniyaId, oy);
    if (!('tabel' in t) || !massiv(t.tabel)) return yoq(sababli('Tabel o‘qilmadi (ruxsat yoki tarmoq)', t));
    for (const q of t.tabel) {
      const e = bog.find((y) => y.kadr_id === q.kadr_id); if (!e || !q.kunlar || typeof q.kunlar !== 'object') continue;
      for (const [kun, belgi] of Object.entries(q.kunlar)) {
        const s = `${oy}-${String(Number(kun)).padStart(2, '0')}`;
        if (belgi === 'K' && s >= dan && s <= gacha) out.push({ sana: s, ism: e.ism });
      }
    }
  }
  return { ok: true, qatorlar: out };
}

async function naryadOl(kompaniyaId: number, obyektId: number): Promise<Manba<NaryadYozuv>> {
  const r = await naryadlarOl(kompaniyaId, { obyektId, limit: 500 });
  if (!r || !massiv(r)) return yoq('Naryadlar o‘qilmadi');
  return { ok: true, qatorlar: r.filter((n) => n.holat !== 'bekor').map((n) => ({ raqam: n.raqam, usta: n.usta_nom, brigada: n.brigada, dan: n.davr_dan, gacha: n.davr_gacha, yaratildi: n.yaratildi })) };
}

type Reys = { sana?: string; holat?: string; mashina_nomi?: string | null; davlat_raqami?: string | null; haydovchi_ism?: string | null; taqsimot?: Array<{ obyekt_id?: number }> };
async function texnikaOl(kompaniyaId: number, obyektId: number, dan: string, gacha: string): Promise<Manba<TexnikaYozuv>> {
  const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'transport_ol_v1', kompaniya_id: kompaniyaId, bolim: 'reyslar', filtr: { dan, gacha, limit: 500 } }) });
  const j = await r.json().catch(() => null) as { ok?: boolean; natija?: { ok?: boolean; reyslar?: unknown } } | null;
  const rs = j?.ok && j.natija?.ok ? j.natija.reyslar : null;
  if (!massiv(rs)) return yoq('Reyslar o‘qilmadi (ruxsat yoki tarmoq)');
  const out: TexnikaYozuv[] = [];
  for (const x of rs as Reys[]) {
    if (!x || x.holat === 'bekor' || x.holat === 'reja' || typeof x.sana !== 'string') continue;
    if (!massiv(x.taqsimot) || !x.taqsimot.some((q) => q?.obyekt_id === obyektId)) continue; // obyekt reysga bog'lanmagan bo'lsa — taxmin qilinmaydi
    out.push({ sana: x.sana.slice(0, 10), nom: matn(x.mashina_nomi) ?? '—', raqam: matn(x.davlat_raqami), haydovchi: matn(x.haydovchi_ism) });
  }
  return { ok: true, qatorlar: out };
}

async function materialOl(kompaniyaId: number, obyektId: number, obyektNom: string, dan: string, gacha: string): Promise<Manba<MaterialYozuv>> {
  const k = await omborKontekst();
  if (!('omborlar' in k) || !massiv(k.omborlar)) return yoq('Ombor ro‘yxati o‘qilmadi');
  const out: MaterialYozuv[] = [];
  for (const o of k.omborlar.filter((x) => x.kompaniya_id === kompaniyaId)) {
    const h = await omborHisobot(kompaniyaId, o.id, { davr: 'ixtiyoriy', dan, gacha, operatsiya: 'prixod', obyekt: obyektNom }, 500, 0);
    if (!('qatorlar' in h) || !massiv(h.qatorlar)) return yoq('Ombor kirimi o‘qilmadi');
    if (h.jami_qator > h.qatorlar.length) return yoq('Ombor kirimi bir sahifaga sig‘madi — to‘liq emas');
    for (const q of h.qatorlar) if (q.obyekt_id === obyektId || (q.obyekt_id == null && q.obyekt === obyektNom)) out.push({ sana: q.sana.slice(0, 10), nomi: q.nomi, birlik: q.birligi, hajm: q.obyomi, yetkazuvchi: q.kontragent, id: q.id });
  }
  return { ok: true, qatorlar: out };
}

async function aosrOl(kompaniyaId: number, obyektId: number): Promise<Manba<AosrYozuv>> {
  const r = await sbAosrV2Ol(kompaniyaId, obyektId);
  if (!r.ok || !massiv(r.qatorlar)) return yoq('АОСР reestri o‘qilmadi');
  // Avtomatik qoralama jurnalga «dalolatnoma» bo'lib kirmaydi (PTO tasdiqlagach o'zi chiqadi).
  return { ok: true, qatorlar: r.qatorlar.filter(haqiqiyAkt).map((a) => ({ sana: a.sana ?? a.tugash_sana, raqam: a.raqam, nom: a.ish_nomi, holat: a.holat })) };
}
async function labOl(kompaniyaId: number, obyektId: number): Promise<Manba<LabYozuv>> {
  const r = await sbLabProtokollarOl(kompaniyaId, obyektId);
  if (!r.ok || !massiv(r.qatorlar)) return yoq(sababli('Laboratoriya protokollari o‘qilmadi', r));
  return { ok: true, qatorlar: r.qatorlar.map((a) => ({ sana: a.sana, raqam: a.raqam, tur: SINOV_TURI_NOM[a.sinov_turi] ?? a.sinov_turi, natija: SINOV_NATIJA_NOM[a.natija] ?? a.natija, konstruksiya: a.konstruksiya, id: a.id, sinovTuri: a.sinov_turi, marka: a.marka })) };
}
async function murojaatOl(kompaniyaId: number, obyektNom: string): Promise<Manba<MurojaatYozuv>> {
  const [a, b] = await Promise.all([murojaatlarOl(kompaniyaId, { yonalish: 'menga' }), murojaatlarOl(kompaniyaId, { yonalish: 'mendan' })]);
  if (!a.ok || !b.ok || !massiv(a.natija) || !massiv(b.natija)) return yoq('Remark va predpisaniyalar o‘qilmadi');
  const m = new Map<number, MurojaatYozuv>();
  for (const x of [...a.natija, ...b.natija]) {
    if (x.obyekt_nom !== obyektNom) continue; // ro'yxatda faqat obyekt NOMI bor (id yo'q)
    m.set(x.id, { id: x.id, turi: x.turi, sarlavha: x.sarlavha, holat: x.holat, berildi: x.yaratildi, yopildi: x.holat === 'yopildi' ? x.yangilandi : null, muddat: x.muddat });
  }
  return { ok: true, qatorlar: [...m.values()] };
}
async function fotoOl(kompaniyaId: number, obyektId: number, dan: string, gacha: string): Promise<Manba<FotoYozuv>> {
  const r = await fotoRoyxatOl(kompaniyaId, obyektId, { dan, gacha, limit: 1 });
  if (!massiv(r.sanalar)) return yoq('Foto hisobi o‘qilmadi');
  return { ok: true, qatorlar: r.sanalar.map((s) => ({ sana: s.sana.slice(0, 10), soni: s.soni })) };
}

/** To'xtalishlar (Qurilish maydoni yozuvi, t2_maydon_ol_v1): bekor qilingani kirmaydi. Server yangilanmagan bo'lsa — aniq sabab. */
export async function prostoyManbaOl(kompaniyaId: number, obyektId: number, dan: string, gacha: string): Promise<Manba<ProstoyYozuv>> {
  const r = await prostoyOl(kompaniyaId, obyektId, dan, gacha);
  if (!r.ok) return yoq(funksiyaYoqmi(r) ? 'Server hali yangilanmagan — to‘xtalish yozuvlari yoqilmagan' : 'To‘xtalishlar o‘qilmadi');
  return { ok: true, qatorlar: r.qatorlar.filter((q) => q.holat === 'faol').map((q) => ({ sana: q.sana, soat: q.soat, sabab: q.sabab, javobgar: q.javobgar, ish: q.ish, brigada: q.brigada, odamSoni: q.odam_soni, izoh: q.izoh })) };
}

/** Hamma manbani parallel, bir martadan o'qiydi. */
export async function ishJurnaliManbalari(p: { kompaniyaId: number; obyektId: number; obyektNom: string; dan: string; gacha: string }): Promise<ManbaToplam> {
  const { kompaniyaId: k, obyektId: o, obyektNom: nom, dan, gacha } = p;
  const [fakt, odam, naryad, texnika, material, aosr, lab, murojaat, foto, prostoy] = await Promise.all([
    catch_(() => faktOl(o, dan, gacha), 'Fakt o‘qilmadi'), catch_(() => odamOl(k, o, dan, gacha), 'Tabel o‘qilmadi'), catch_(() => naryadOl(k, o), 'Naryad o‘qilmadi'),
    catch_(() => texnikaOl(k, o, dan, gacha), 'Reyslar o‘qilmadi'), catch_(() => materialOl(k, o, nom, dan, gacha), 'Ombor o‘qilmadi'), catch_(() => aosrOl(k, o), 'АОСР o‘qilmadi'),
    catch_(() => labOl(k, o), 'Laboratoriya o‘qilmadi'), catch_(() => murojaatOl(k, nom), 'Murojaatlar o‘qilmadi'), catch_(() => fotoOl(k, o, dan, gacha), 'Foto o‘qilmadi'),
    catch_(() => prostoyManbaOl(k, o, dan, gacha), 'To‘xtalishlar o‘qilmadi'),
  ]);
  return { fakt, odam, naryad, texnika, material, aosr, lab, murojaat, foto, prostoy };
}
