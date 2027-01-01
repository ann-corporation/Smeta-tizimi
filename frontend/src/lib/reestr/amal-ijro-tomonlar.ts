/**
 * AMAL IJROCHILARI — 2-to'plam (hujjat aylanishi, subpudrat, texnadzor, laboratoriya, solishtiruv, yuk birjasi).
 * amal-ijro.ts dagi IJROCHILAR ga qo'shiladi. Qoidalar o'sha: faqat MAVJUD API klientlari (yangi server mantiqi yo'q), har yozuv
 * oldindan ko'rish + foydalanuvchi tasdig'idan keyin (motor tekshiradi), ruxsat — sahifa capability si (server — oxirgi qo'riqchi).
 * Chegara (16-qoida): har ro'yxat javobi Array.isArray bilan tekshiriladi; `{ ok: true }` (bo'sh) javob sahifani yiqitmaydi.
 */
import { aloqalarOl, taqdimlarOl } from '../../api/t2-tomon';
import { kiruvchiOl, xatlarOl, xatQabul, xatYubor, zanjirlarOl, zanjirQarori, zanjirQayta, type XatTuri } from '../../api/t2-hujjat-aylanish';
import { subAktlarOl, subAktQaytar, subAktQarori, subAktYubor } from '../../api/t2-sub';
import { aosrQaytaYubor, aosrRemarkYoz, aosrStolOl } from '../../api/t2-nazorat';
import { labStolOl, protokolQaytaYubor } from '../../api/t2-lab-sorov';
import { solishtiruvOl, solishtiruvTushuntir, solishtiruvYangila } from '../../api/t2-solishtiruv';
import { praysOl, praysSaqla, type PraysQator } from '../../api/t2-yetkazuvchi';
import { ybXato, ybYoz, ybYuk, ybYuklarim } from '../../api/t2-yuk-birjasi';
import { yaxlit2 } from '../hisob-yadro';
import { nomKaliti } from '../ombor-moslash/moslash';
import type { AmalKontekst, AmalNatija, AmalSessiya, Ijrochi, Nomzod } from './amal-motor';

const som = (n: number): string => `${yaxlit2(n).toLocaleString('ru-RU')} so‘m`;
const xatoMatn = (r: unknown, zaxira: string): string => {
  const x = (r ?? {}) as { error?: unknown; xabar?: unknown };
  return (typeof x.xabar === 'string' && x.xabar) || (typeof x.error === 'string' && x.error) || zaxira;
};
const okmi = (r: unknown): boolean => !!r && (r as { ok?: unknown }).ok === true;
const natija = (r: unknown, ok: string, havola: string, zaxira: string): AmalNatija => (okmi(r) ? { ok: true, xabar: ok, havola } : { ok: false, xabar: xatoMatn(r, zaxira) });
/** Ro'yxat javobi: massiv bo'lmasa (masalan `{ ok: true }` yoki eski server) — null. */
const royxat = <T>(x: unknown): T[] | null => (Array.isArray(x) ? (x as T[]) : null);
const KOMPANIYA_YOQ: AmalNatija = { ok: false, xabar: 'Kompaniya tanlanmagan.' };
const obyektNomi = (ctx: AmalKontekst, id: unknown): string => ctx.obyektlar.find((o) => o.id === Number(id))?.nom ?? `#${String(id)}`;
const nomi = (s: AmalSessiya | undefined, param: string, zaxira: string): string => (s?.malumot[`${param}Nom`] as string | undefined) ?? zaxira;

const TOLDIRUVCHI = /^(qabul|qil|rad|tasdiqla\w*|yubor\w*|qayta|xat\w*|akt\w*|zanjir\w*|kelgan|baho\w*|bekor|e.?lon|yukni|yuk|aosr\w*|аоср|protokol\w*|uchun|bilan|iltimos)$/iu;
/** Buyruq so'zlari (4+ harf) nomda ko'proq uchragan yozuvlar; hech biri mos kelmasa — butun ro'yxat (motor top 3 ni so'raydi). */
export function mosTanla<T>(qatorlar: readonly T[], matn: string, nomFn: (x: T) => string): T[] {
  const sozlar = matn.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !TOLDIRUVCHI.test(w));
  if (!sozlar.length) return [...qatorlar];
  const ball = qatorlar.map((x) => { const n = nomFn(x).toLowerCase(); return sozlar.filter((w) => n.includes(w.slice(0, Math.max(4, w.length - 2)))).length; });
  const eng = Math.max(0, ...ball);
  return eng > 0 ? qatorlar.filter((_, i) => ball[i] === eng) : [...qatorlar];
}

/** Faol aloqalar (tomonlar): so'rovdagi nom/rol bo'yicha filtr (buyurtmachi -> zakazchik …); `rol` berilsa faqat shu qarshi rol. */
export async function aloqaNomzod(ctx: AmalKontekst, matn: string, rol?: string): Promise<Nomzod[]> {
  if (ctx.kompaniyaId == null) return [];
  const r = await aloqalarOl(ctx.kompaniyaId);
  if (!r.ok) return [];
  const hammasi = royxat<{ id: number; holat: string; qarshi_nom: string; qarshi_rol: string }>(r.natija);
  if (!hammasi) return [];
  let rs = hammasi.filter((a) => a.holat === 'faol');
  if (rol) rs = rs.filter((a) => a.qarshi_rol === rol);
  const ROL_SIN: Record<string, string> = { buyurtmachi: 'zakazchik', заказчик: 'zakazchik', texnadzor: 'texnadzor', loyihachi: 'loyihachi', laboratoriya: 'laboratoriya', yetkazuvchi: 'taminotchi', поставщик: 'taminotchi', subpudratchi: 'subpudratchi' };
  const t = matn.toLowerCase();
  const rollar = Object.entries(ROL_SIN).filter(([k]) => t.includes(k)).map(([, v]) => v);
  const nomli = rs.filter((a) => rollar.includes(a.qarshi_rol) || (a.qarshi_nom && a.qarshi_nom.length >= 4 && t.includes(a.qarshi_nom.toLowerCase().slice(0, Math.max(4, a.qarshi_nom.length - 2)))));
  return (nomli.length ? nomli : rs).slice(0, 3).map((a) => ({ id: a.id, nom: `${a.qarshi_nom} (${a.qarshi_rol})` }));
}

/** Xat turi matndan (bir marta kiritish: aytilmasa — oddiy «xat»). */
export function xatTuri(matn: string): XatTuri {
  const t = matn.toLowerCase();
  if (/talabnoma|требован/u.test(t)) return 'talabnoma';
  if (/ogohlantir|предупрежд/u.test(t)) return 'ogohlantirish';
  if (/soprovod|сопровод/u.test(t)) return 'soprovod';
  if (/javob xat|ответное письмо|ответ на письмо/u.test(t)) return 'javob_xati';
  return 'xat';
}
/** Qaror izohi: qabul/tasdiqlashdan boshqa qarorga sabab (3+ belgi) majburiy — server bilan bir xil. */
const izohKerak = (p: Record<string, unknown>, qabul: string): { param: string; savol: string } | null =>
  p.qaror !== qabul && String(p.izoh ?? '').trim().length < 3 ? { param: 'izoh', savol: `«${String(p.qaror)}» uchun sababini qisqa yozing.` } : null;

type Zanjir = { id: number; sarlavha: string; hujjat_turi: string; egasi_nom: string | null; raund?: number };
type SubAkt = { id: number; obyekt_nom: string; oy: string; raqam: string | null; holat: string; taqdim_id: number | null; sub_nom: string; gc_nom: string; qator_soni: number; jami_qqs_siz: number | null };
const subAktNomi = (a: SubAkt, kimga: string): string =>
  `${a.obyekt_nom} — ${String(a.oy).slice(0, 7)}${a.raqam ? `, № ${a.raqam}` : ''} (${a.qator_soni} qator${a.jami_qqs_siz != null ? `, ${som(a.jami_qqs_siz)} QQS siz` : ''}) — ${kimga}`;
async function subAktlar(ctx: AmalKontekst, yonalish: 'kelgan' | 'yuborilgan'): Promise<SubAkt[]> {
  if (ctx.kompaniyaId == null) return [];
  const r = await subAktlarOl(ctx.kompaniyaId, yonalish);
  return (r.ok ? royxat<SubAkt>((r.natija as { aktlar?: unknown } | null)?.aktlar) : null) ?? [];
}
type Yuk = { id: number; nom: string; holat: string; versiya: number; a_nom: string | null; b_nom: string | null; tonna: number | null };
async function yuklar(ctx: AmalKontekst, holatlar: readonly string[]): Promise<Yuk[]> {
  if (ctx.kompaniyaId == null) return [];
  const r = await ybYuklarim(ctx.kompaniyaId, { limit: 50 });
  const rs = (r.ok ? royxat<Yuk>((r.natija as { yuklar?: unknown } | null)?.yuklar) : null) ?? [];
  return rs.filter((y) => holatlar.includes(y.holat));
}
const yukNomi = (y: Yuk): string => `${y.nom}${y.a_nom || y.b_nom ? ` (${y.a_nom ?? '—'} → ${y.b_nom ?? '—'})` : ''}${y.tonna != null ? `, ${y.tonna} t` : ''}`;
const nomzodlar = <T>(rs: readonly T[], matn: string, nomFn: (x: T) => string, idFn: (x: T) => number | string): Nomzod[] =>
  mosTanla(rs, matn, nomFn).slice(0, 3).map((x) => ({ id: idFn(x), nom: nomFn(x) }));
async function praysQatorlari(ctx: AmalKontekst): Promise<PraysQator[]> {
  if (ctx.kompaniyaId == null) return [];
  const r = await praysOl(ctx.kompaniyaId);
  return r.ok ? r.qatorlar : [];
}

export const IJROCHILAR_TOMONLAR: Readonly<Record<string, Ijrochi>> = {
  /* ── Hujjat aylanishi: rasmiy xat, kiruvchi xat qabuli, tasdiq zanjiri ─────────────────────────────────────────── */
  'xat.yubor': {
    nomzod: { aloqa: async (_p, ctx, s) => aloqaNomzod(ctx, s.matn) },
    tekshir: async (p, _ctx, s) => { if (!p.turi) p.turi = xatTuri(s.matn); return null; },
    korinish: (p, ctx, s) => ({ matn: `Rasmiy xat YUBORILADI (${String(p.turi ?? 'xat')}): «${String(p.mavzu)}» → ${nomi(s, 'aloqa', `aloqa #${String(p.aloqa)}`)}${ctx.obyektId ? `, obyekt: ${obyektNomi(ctx, ctx.obyektId)}` : ''}.\nXat tomonning kiruvchi qutisiga tushadi va chiquvchi raqam oladi.` }),
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const a = await aloqalarOl(ctx.kompaniyaId);
      const al = (a.ok ? royxat<{ id: number; qarshi_kompaniya_id: number | null }>(a.natija) : null)?.find((x) => x.id === Number(p.aloqa));
      if (!al?.qarshi_kompaniya_id) return { ok: false, xabar: 'Tomon kompaniyasi aniqlanmadi — aloqani sahifada tekshiring.' };
      const r = await xatYubor(ctx.kompaniyaId, { qabulKompaniyaId: al.qarshi_kompaniya_id, turi: (p.turi as XatTuri | undefined) ?? 'xat', mavzu: String(p.mavzu).trim(), obyektId: ctx.obyektId });
      const raqam = r.ok ? (r.natija as { raqam?: unknown } | null)?.raqam : undefined;
      return natija(r, `Xat yuborildi${typeof raqam === 'string' && raqam ? ` (№ ${raqam})` : ''}.`, '/admin/hujjat-aylanish', 'Xat yuborilmadi.');
    },
  },
  'xat.qabul': {
    nomzod: {
      xat: async (_p, ctx, s) => {
        if (ctx.kompaniyaId == null) return [];
        const r = await xatlarOl(ctx.kompaniyaId, { yonalish: 'kiruvchi', holat: 'yuborilgan' });
        const rs = (r.ok ? royxat<{ id: number; mavzu: string; raqam?: string; chiquvchi_raqam?: string; qarshi_nom: string | null; holat: string }>(r.natija) : null) ?? [];
        return nomzodlar(rs.filter((x) => x.holat === 'yuborilgan'), s.matn, (x) => `${x.chiquvchi_raqam ?? x.raqam ?? `#${x.id}`} — ${x.mavzu}${x.qarshi_nom ? ` (${x.qarshi_nom})` : ''}`, (x) => x.id);
      },
    },
    korinish: (p, _ctx, s) => ({ matn: `Kiruvchi xat QABUL QILINDI deb belgilanadi: ${nomi(s, 'xat', `xat #${String(p.xat)}`)}.\nYuboruvchi xat olinganini ko‘radi; xatga kiruvchi raqam beriladi.` }),
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const r = await xatQabul(ctx.kompaniyaId, Number(p.xat));
      const raqam = r.ok ? (r.natija as { kiruvchi_raqam?: unknown } | null)?.kiruvchi_raqam : undefined;
      return natija(r, `Xat qabul qilindi${typeof raqam === 'string' && raqam ? ` (kiruvchi № ${raqam})` : ''}.`, '/admin/hujjat-aylanish', 'Xat qabul qilinmadi.');
    },
  },
  'zanjir.qaror': {
    nomzod: {
      zanjir: async (_p, ctx, s) => {
        if (ctx.kompaniyaId == null) return [];
        const r = await kiruvchiOl(ctx.kompaniyaId);
        const rs = (r.ok ? royxat<Zanjir>((r.natija as { zanjirlar?: unknown } | null)?.zanjirlar) : null) ?? [];
        return nomzodlar(rs, s.matn, (z) => `${z.sarlavha} (${z.hujjat_turi}${z.egasi_nom ? `, ${z.egasi_nom}` : ''})`, (z) => z.id);
      },
    },
    tekshir: async (p) => izohKerak(p, 'qabul'),
    korinish: (p, _ctx, s) => ({ matn: `Tasdiq zanjirida QAROR: «${p.qaror === 'qabul' ? 'tasdiqlash' : p.qaror === 'rad' ? 'rad (yakuniy)' : 'qaytarish (tuzatishga)'}» — ${nomi(s, 'zanjir', `zanjir #${String(p.zanjir)}`)}${p.izoh ? `\nSabab: ${String(p.izoh)}` : ''}\nQaror hujjat egasi va keyingi qadamga ko‘rinadi.` }),
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const q = p.qaror === 'qabul' ? 'tasdiqlash' : p.qaror === 'rad' ? 'rad' : 'qaytarish';
      const r = await zanjirQarori(ctx.kompaniyaId, Number(p.zanjir), q, p.izoh ? String(p.izoh) : undefined);
      return natija(r, 'Zanjirdagi qaror yozildi.', '/admin/hujjat-aylanish', 'Qaror yozilmadi.');
    },
  },
  'zanjir.qayta': {
    nomzod: {
      zanjir: async (_p, ctx, s) => {
        if (ctx.kompaniyaId == null) return [];
        const r = await zanjirlarOl(ctx.kompaniyaId, { yonalish: 'mendan', holat: 'qaytarildi' });
        const rs = ((r.ok ? royxat<Zanjir & { holat: string; meniki: boolean }>(r.natija) : null) ?? []).filter((z) => z.holat === 'qaytarildi' && z.meniki !== false);
        return nomzodlar(rs, s.matn, (z) => `${z.sarlavha} (${z.hujjat_turi}, ${z.raund ?? 1}-raund)`, (z) => z.id);
      },
    },
    korinish: (p, _ctx, s) => ({ matn: `Qaytarilgan hujjat zanjiri QAYTA YUBORILADI: ${nomi(s, 'zanjir', `zanjir #${String(p.zanjir)}`)}${p.izoh ? `\nIzoh: ${String(p.izoh)}` : ''}\nZanjir birinchi qadamdan qayta boshlanadi (yangi raund).` }),
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      return natija(await zanjirQayta(ctx.kompaniyaId, Number(p.zanjir), p.izoh ? String(p.izoh) : undefined), 'Zanjir qayta yuborildi.', '/admin/hujjat-aylanish', 'Qayta yuborilmadi.');
    },
  },
  /* ── Subpudrat: subpudratchi akti (yuborish / qaytarib olish) va bosh pudratchi qarori ───────────────────────── */
  'sub.akt_yubor': {
    nomzod: { akt: async (_p, ctx, s) => nomzodlar((await subAktlar(ctx, 'yuborilgan')).filter((a) => a.holat === 'qoralama' || a.holat === 'tuzatish'), s.matn, (a) => subAktNomi(a, a.gc_nom), (a) => a.id) },
    korinish: (p, _ctx, s) => ({ matn: `Sub-akt bosh pudratchiga YUBORILADI: ${nomi(s, 'akt', `akt #${String(p.akt)}`)}.\nYuborilgach tahrirlab bo‘lmaydi — kerak bo‘lsa «qaytarib olish» bilan qaytarasiz.` }),
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      return natija(await subAktYubor(ctx.kompaniyaId, Number(p.akt)), 'Akt bosh pudratchiga yuborildi.', '/admin/subpudratchi', 'Akt yuborilmadi.');
    },
  },
  'sub.akt_qaytar': {
    nomzod: { akt: async (_p, ctx, s) => nomzodlar((await subAktlar(ctx, 'yuborilgan')).filter((a) => a.holat === 'yuborilgan'), s.matn, (a) => subAktNomi(a, a.gc_nom), (a) => a.id) },
    korinish: (p, _ctx, s) => ({ matn: `Yuborilgan sub-akt QAYTARIB OLINADI: ${nomi(s, 'akt', `akt #${String(p.akt)}`)}.\nBosh pudratchi uni ko‘rib chiqishni to‘xtatadi; tahrirlab qayta yuborasiz.` }),
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      return natija(await subAktQaytar(ctx.kompaniyaId, Number(p.akt)), 'Akt qaytarib olindi: tahrirlab qayta yuboring.', '/admin/subpudratchi', 'Akt qaytarib olinmadi.');
    },
  },
  'sub.qaror': {
    nomzod: {
      akt: async (_p, ctx, s) => {
        const rs = (await subAktlar(ctx, 'kelgan')).filter((a) => a.holat === 'yuborilgan' && a.taqdim_id != null);
        s.malumot.subAktlar = Object.fromEntries(rs.map((a) => [String(a.taqdim_id), a]));
        return nomzodlar(rs, s.matn, (a) => subAktNomi(a, a.sub_nom), (a) => a.taqdim_id as number);
      },
    },
    tekshir: async (p) => izohKerak(p, 'qabul'),
    korinish: (p, _ctx, s) => {
      const a = (s?.malumot.subAktlar as Record<string, SubAkt> | undefined)?.[String(p.akt)];
      return { summa: a?.jami_qqs_siz ?? null, matn: `Sub-aktga QAROR: «${String(p.qaror)}» — ${nomi(s, 'akt', `akt #${String(p.akt)}`)}${p.izoh ? `\nSabab: ${String(p.izoh)}` : ''}${p.qaror === 'qabul' ? '\nQabul qilinsa hajm faktga BIR MARTA yoziladi va subpudratchi oldidagi xarajat hisobga olinadi.' : '\nAkt subpudratchiga qaytariladi.'}` };
    },
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const r = await subAktQarori(ctx.kompaniyaId, Number(p.akt), String(p.qaror) as 'qabul' | 'rad' | 'tuzatish', p.qaror === 'qabul' ? undefined : String(p.izoh ?? '').trim());
      return natija(r, p.qaror === 'qabul' ? 'Sub-akt qabul qilindi: hajm faktga bir marta yozildi.' : 'Sub-akt subpudratchiga qaytarildi.', '/admin/subpudrat', 'Qaror yozilmadi.');
    },
  },
  /* ── Texnadzor: АОСР ga remark; pudratchi: tuzatilgan АОСР ni qayta yuborish; laboratoriya: protokolni qayta yuborish ─ */
  'aosr.remark': {
    nomzod: {
      taqdim: async (_p, ctx, s) => {
        if (ctx.kompaniyaId == null) return [];
        const r = await aosrStolOl(ctx.kompaniyaId, { filtr: 'kutayotgan', obyektId: ctx.obyektId });
        const rs = (r.ok ? royxat<{ taqdim_id: number; nom: string; obyekt_nom: string | null }>((r.natija as { qatorlar?: unknown } | null)?.qatorlar) : null) ?? [];
        return nomzodlar(rs, s.matn, (x) => `${x.nom}${x.obyekt_nom ? ` (${x.obyekt_nom})` : ''}`, (x) => x.taqdim_id);
      },
    },
    tekshir: async (p, _ctx, s) => { if (!p.turi) p.turi = /predpisan|предписан/iu.test(s.matn) ? 'predpisaniya' : 'remark'; return null; },
    korinish: (p, _ctx, s) => ({ matn: `АОСР ga ${p.turi === 'predpisaniya' ? 'PREDPISANIYA' : 'REMARK'} yoziladi: ${nomi(s, 'taqdim', `taqdim #${String(p.taqdim)}`)}\nMazmuni: «${String(p.sarlavha)}»\nPudratchi ko‘radi va tuzatib qayta yuboradi.` }),
    ijro: async (p, ctx, operationId) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const r = await aosrRemarkYoz(ctx.kompaniyaId, { taqdimId: Number(p.taqdim), turi: p.turi === 'predpisaniya' ? 'predpisaniya' : 'remark', sarlavha: String(p.sarlavha).trim(), operationId });
      return natija(r, 'Remark yozildi.', '/admin/nazorat', 'Remark yozilmadi.');
    },
  },
  'aosr.qayta_yubor': {
    nomzod: {
      aosr: async (_p, ctx, s) => {
        if (ctx.kompaniyaId == null) return [];
        const r = await taqdimlarOl(ctx.kompaniyaId, { yonalish: 'yuborilgan', holat: 'tuzatish' });
        const rs = ((r.ok ? royxat<{ id: number; resurs: string; nom: string; qarshi_nom: string | null; obyekt_nom: string | null; manba_id?: number; holat: string }>(r.natija) : null) ?? [])
          .filter((t) => t.resurs === 'aosr' && typeof t.manba_id === 'number');
        return nomzodlar(rs, s.matn, (t) => `${t.nom}${t.obyekt_nom ? ` (${t.obyekt_nom})` : ''}${t.qarshi_nom ? ` — ${t.qarshi_nom}` : ''}`, (t) => t.manba_id as number);
      },
    },
    korinish: (p, _ctx, s) => ({ matn: `Tuzatilgan АОСР texnadzorga QAYTA YUBORILADI: ${nomi(s, 'aosr', `АОСР #${String(p.aosr)}`)}${p.izoh ? `\nIzoh: ${String(p.izoh)}` : ''}\nOchiq remarklar «bajarildi» deb tekshiruvga o‘tadi.` }),
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      return natija(await aosrQaytaYubor(ctx.kompaniyaId, Number(p.aosr), p.izoh ? String(p.izoh) : undefined), 'АОСР qayta yuborildi.', '/admin/aosr', 'АОСР qayta yuborilmadi.');
    },
  },
  'lab.protokol_qayta': {
    nomzod: {
      protokol: async (_p, ctx, s) => {
        if (ctx.kompaniyaId == null) return [];
        const r = await labStolOl(ctx.kompaniyaId, { filtr: 'tuzatish', obyektId: ctx.obyektId });
        const rs = (r.ok ? royxat<{ id: number; sinov_nom: string; protokol_raqam: string | null; obyekt_nom: string | null; pudratchi_nom: string | null }>((r.natija as { qatorlar?: unknown } | null)?.qatorlar) : null) ?? [];
        return nomzodlar(rs, s.matn, (x) => `${x.sinov_nom}${x.protokol_raqam ? ` № ${x.protokol_raqam}` : ''}${x.obyekt_nom ? ` (${x.obyekt_nom})` : ''}${x.pudratchi_nom ? ` — ${x.pudratchi_nom}` : ''}`, (x) => x.id);
      },
    },
    korinish: (p, _ctx, s) => ({ matn: `Tuzatilgan sinov protokoli QAYTA YUBORILADI: ${nomi(s, 'protokol', `protokol #${String(p.protokol)}`)}${p.izoh ? `\nIzoh: ${String(p.izoh)}` : ''}\nPudratchi va texnadzor yangi taqdimni ko‘radi.` }),
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      return natija(await protokolQaytaYubor(ctx.kompaniyaId, Number(p.protokol), p.izoh ? String(p.izoh) : undefined), 'Protokol qayta yuborildi.', '/admin/laboratoriya', 'Protokol qayta yuborilmadi.');
    },
  },
  /* ── Solishtiruv (qayerda farq bor): qayta tekshirish va farqni tushuntirish ──────────────────────────────────── */
  'solishtiruv.yangila': {
    korinish: (_p, ctx) => ({ matn: `Farqlar QAYTA TEKSHIRILADI — ${ctx.obyektId ? `obyekt: ${obyektNomi(ctx, ctx.obyektId)}` : 'butun kompaniya'}.\nOldingi natija yangisi bilan almashtiriladi (qo‘shilmaydi); tushuntirilgan farqlar saqlanadi.` }),
    ijro: async (_p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      return natija(await solishtiruvYangila({ kompaniyaId: ctx.kompaniyaId, obyektId: ctx.obyektId }), 'Solishtiruv yangilandi.', '/admin/solishtiruv', 'Solishtiruv yangilanmadi.');
    },
  },
  'solishtiruv.tushuntir': {
    nomzod: {
      istisno: async (_p, ctx, s) => {
        if (ctx.kompaniyaId == null) return [];
        const r = await solishtiruvOl({ kompaniyaId: ctx.kompaniyaId, obyektId: ctx.obyektId });
        const rs = ((r.ok ? royxat<{ id: number; nom: string; holat: string; obyekt_nom: string | null }>((r.natija as { royxat?: unknown } | null)?.royxat) : null) ?? []).filter((x) => x.holat === 'ochiq');
        return nomzodlar(rs, s.matn, (x) => `${x.nom}${x.obyekt_nom ? ` (${x.obyekt_nom})` : ''}`, (x) => x.id);
      },
    },
    tekshir: async (p) => (String(p.sabab ?? '').trim().length < 3 ? { param: 'sabab', tozala: ['sabab'], savol: 'Farq nima sababdan? Qisqa yozing (kamida 3 belgi).' } : null),
    korinish: (p, _ctx, s) => ({ matn: `Farq TUSHUNTIRILDI deb belgilanadi: ${nomi(s, 'istisno', `farq #${String(p.istisno)}`)}\nSabab: ${String(p.sabab)}\nMa’lumot o‘zgarsa farq qayta ochiladi.` }),
    ijro: async (p, ctx) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      return natija(await solishtiruvTushuntir({ kompaniyaId: ctx.kompaniyaId, id: Number(p.istisno), holat: 'tushuntirildi', sabab: String(p.sabab).trim() }), 'Farq tushuntirildi.', '/admin/solishtiruv', 'Farq tushuntirilmadi.');
    },
  },
  /* ── Yuk birjasi (yuk egasi): qoralamani e'lon qilish, bekor qilish, tashuvchini baholash ──────────────────────── */
  'yuk.elon': {
    nomzod: { yuk: async (_p, ctx, s) => nomzodlar(await yuklar(ctx, ['qoralama']), s.matn, yukNomi, (y) => y.id) },
    korinish: (p, _ctx, s) => ({ matn: `Yuk birjaga E‘LON QILINADI: ${nomi(s, 'yuk', `yuk #${String(p.yuk)}`)}.\nTashuvchilar ko‘radi va narx taklif qiladi; narxni siz tanlaysiz.` }),
    ijro: async (p, ctx, operationId) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const y = (await yuklar(ctx, ['qoralama'])).find((x) => x.id === Number(p.yuk));
      if (!y) return { ok: false, xabar: 'Yuk qoralamasi topilmadi yoki holati o‘zgargan — sahifani yangilang.' };
      const r = await ybYoz(ctx.kompaniyaId, 'elon', { id: y.id, versiya: y.versiya }, operationId);
      return okmi(r) ? { ok: true, xabar: 'Yuk e‘lon qilindi.', havola: '/admin/yuk-birjasi' } : { ok: false, xabar: ybXato(r) };
    },
  },
  'yuk.bekor': {
    nomzod: { yuk: async (_p, ctx, s) => nomzodlar(await yuklar(ctx, ['qoralama', 'elon', 'takliflar']), s.matn, yukNomi, (y) => y.id) },
    korinish: (p, _ctx, s) => ({ matn: `Yuk BEKOR QILINADI: ${nomi(s, 'yuk', `yuk #${String(p.yuk)}`)}\nSabab: ${String(p.sabab)}\nFaol takliflar yopiladi. Bekor qilingan yukni qayta ochib bo‘lmaydi — kerak bo‘lsa yangisini yaratasiz.` }),
    ijro: async (p, ctx, operationId) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const r = await ybYoz(ctx.kompaniyaId, 'bekor', { yuk_id: Number(p.yuk), sabab: String(p.sabab).trim() }, operationId);
      return okmi(r) ? { ok: true, xabar: 'Yuk bekor qilindi.', havola: '/admin/yuk-birjasi' } : { ok: false, xabar: ybXato(r) };
    },
  },
  'yuk.baho': {
    nomzod: { yuk: async (_p, ctx, s) => nomzodlar(await yuklar(ctx, ['yopildi']), s.matn, yukNomi, (y) => y.id) },
    tekshir: async (p) => {
      const b = Number(p.ball);
      return Number.isInteger(b) && b >= 1 && b <= 5 ? null : { param: 'ball', tozala: ['ball'], savol: 'Baho 1 dan 5 gacha butun son bo‘lishi kerak. Nechchi ball?' };
    },
    korinish: (p, _ctx, s) => ({ matn: `Tashuvchiga BAHO beriladi: ${String(p.ball)} / 5 — ${nomi(s, 'yuk', `yuk #${String(p.yuk)}`)}${p.izoh ? `\nIzoh: ${String(p.izoh)}` : ''}\nBaho bir marta beriladi va tashuvchi reytingiga qo‘shiladi.` }),
    ijro: async (p, ctx, operationId) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const t = await ybYuk(ctx.kompaniyaId, Number(p.yuk));
      const bron = t.ok ? (t.natija as { bron?: { id?: unknown } | null } | null)?.bron : null;
      if (!bron || typeof bron.id !== 'number') return { ok: false, xabar: t.ok ? 'Bu yukda tashuvchi broni yo‘q — baholab bo‘lmaydi.' : ybXato(t) };
      const r = await ybYoz(ctx.kompaniyaId, 'baho', { bron_id: bron.id, ball: Number(p.ball), ...(p.izoh ? { izoh: String(p.izoh) } : {}) }, operationId);
      return okmi(r) ? { ok: true, xabar: 'Baho saqlandi.', havola: '/admin/yuk-birjasi' } : { ok: false, xabar: ybXato(r) };
    },
  },
  /* ── Yetkazuvchi prays-listi: bitta mahsulot narxi (QQS foizi, zaxira va yetkazish sharti o'zgarmaydi) ─────────── */
  'prays.narx': {
    nomzod: {
      mahsulot: async (_p, ctx, s) => {
        const hammasi = await praysQatorlari(ctx);
        const mos = mosTanla(hammasi, nomKaliti(s.matn), (x) => nomKaliti(x.nom));
        /* Nomi aytilmagan va ro'yxat uzun bo'lsa tasodifiy uchtasi ko'rsatilmaydi. */
        return (mos.length === hammasi.length && hammasi.length > 3 ? [] : mos)
          .map((x) => ({ id: x.id, nom: `${x.nom} (${x.birlik}) — hozir ${x.narx == null ? 'narxi yozilmagan' : `${som(x.narx)}, QQS siz`}` }));
      },
    },
    korinish: (p, _ctx, s) => ({ matn: `Prays-listda NARX O‘ZGARADI: ${nomi(s, 'mahsulot', `mahsulot #${String(p.mahsulot)}`)}\nYangi narx: ${som(Number(p.narx))} (QQS siz).\nQQS foizi, zaxira va yetkazish sharti o‘zgarmaydi. Bozordagi e’lon va yuborilgan takliflar o‘z-o‘zidan yangilanmaydi.`, summa: Number(p.narx) }),
    ijro: async (p, ctx, operationId) => {
      if (ctx.kompaniyaId == null) return KOMPANIYA_YOQ;
      const x = (await praysQatorlari(ctx)).find((q) => q.id === Number(p.mahsulot));
      if (!x) return { ok: false, xabar: 'Mahsulot prays-listda topilmadi — sahifani yangilang.' };
      const r = await praysSaqla(ctx.kompaniyaId, [{ nom: x.nom, birlik: x.birlik, narx: Number(p.narx), qqs_foiz: x.qqs_foiz, zaxira: x.zaxira, yetkazish: x.yetkazish }], operationId);
      return natija(r, 'Prays-list narxi saqlandi.', '/admin/yetkazuvchi?qadam=prays', 'Narx saqlanmadi.');
    },
  },
};
