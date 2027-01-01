/**
 * Summani yashirish (/api/sb javobi): qator odamga kerak, summa esa uning huquqida emas.
 * Qoida: qiymat null, qatorda `pul_yashirin: true`, javobda `yashirin: [ustunlar]` - ekran «yopiq» deydi, 0 yoki «smeta yo'q» emas.
 * Yashirin ustun bo'yicha filtr/tartib rad etiladi (summani filtr bilan topib bo'lmaydi). Bir nechta kompaniyada - har qator O'Z kompaniyasi huquqi bilan.
 */
import type { Sess } from './auth';
import { PUL_USTUNLARI } from './oqish-darajasi';
import { ruxsatBormi } from './role-authority';

type Soro = { filtr?: string; ustunlar?: string; tartib?: string };
export type YashirishReja =
  | { ok: true; ustunlar?: string; qolla: (qatorlar: unknown[]) => { qatorlar: unknown[]; yashirin: string[] } }
  | { ok: false; status: number; code: string; error: string };

const OZGARISHSIZ: YashirishReja = { ok: true, qolla: (qatorlar) => ({ qatorlar, yashirin: [] }) };
const royxat = (s?: string) => String(s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

/** `sess.kompaniyalar` - shu o'qishga huquqi bor kompaniyalar (sb.ts allaqachon saralagan). `ota` - jadvalda kompaniya_id yo'q bo'lsa, ota yozuv kompaniyasi. */
export function pulYashirish(jadval: string, so: Soro, sess: Pick<Sess, 'rol' | 'kompaniyalar' | 'permissionsByCompany'>, ota: number | null = null): YashirishReja {
  const qoida = PUL_USTUNLARI[jadval];
  if (!qoida || sess.rol === 'superadmin' || !sess.permissionsByCompany) return OZGARISHSIZ;
  const aniq = /(?:^|&)kompaniya_id=eq\.(\d+)(?=&|$)/.exec(so.filtr ?? '')?.[1];
  const doira = ota != null ? [ota] : (sess.kompaniyalar ?? []).map((k) => Number(k.kompaniya_id)).filter((k) => !aniq || k === Number(aniq));
  const yopiq = new Map(doira.map((k) => [k, qoida.filter((q) => (!q.faqat || ruxsatBormi(sess.permissionsByCompany![k], q.faqat)) && !ruxsatBormi(sess.permissionsByCompany![k], q.ruxsat)).flatMap((q) => q.ustunlar)] as const));
  const hamma = new Set([...yopiq.values()].flat());
  if (!hamma.size) return OZGARISHSIZ;
  const ishlatilgan = [...(so.filtr ?? '').split('&').map((q) => q.split('=')[0].split('->')[0]), ...royxat(so.tartib).map((q) => q.split('.')[0])];
  if (ishlatilgan.some((u) => hamma.has(u))) return { ok: false, status: 403, code: 'USTUN_YOPIQ', error: 'Bu summa bo‘yicha saralash yoki filtr sizga ochiq emas' };
  const soralgan = royxat(so.ustunlar);
  const hammasi = !soralgan.length || soralgan.includes('*');
  if (!hammasi && !soralgan.some((u) => hamma.has(u))) return OZGARISHSIZ;
  const kompaniyaQoshildi = ota == null && !hammasi && !soralgan.includes('kompaniya_id');
  return {
    ok: true, ...(kompaniyaQoshildi ? { ustunlar: [...soralgan, 'kompaniya_id'].join(',') } : {}),
    qolla: (qatorlar) => {
      const yashirin = new Set<string>();
      return {
        qatorlar: qatorlar.map((x) => {
          const q = { ...(x as Record<string, unknown>) };
          // Kompaniyasi noma'lum qator - yopiq deb olinadi.
          const y = (yopiq.get(ota ?? Number(q.kompaniya_id)) ?? [...hamma]).filter((u) => u in q);
          for (const u of y) { q[u] = null; yashirin.add(u); }
          if (y.length) q.pul_yashirin = true;
          if (kompaniyaQoshildi) delete q.kompaniya_id;
          return q;
        }),
        yashirin: [...yashirin],
      };
    },
  };
}

/* ───── O'qish-RPC lar: bazadagi funksiya aktorni bilmaydi, shuning uchun summa shu yerda olib tashlanadi ───── */
type Yozuv = Record<string, unknown>;
const yozuvmi = (x: unknown): x is Yozuv => !!x && typeof x === 'object' && !Array.isArray(x);
/** t2_mindmap_grafi_v4 (20261111700000) bilan bir xil kalitlar va huquq. */
const XARITA_PUL: Readonly<Record<string, readonly string[]>> = {
  obyekt: ['smeta', 'fakt', 'f2', 'f2_qoralama', 'fakt_foiz', 'f2_foiz'], shartnoma: ['summa', 'summa_bez_nds'], loyiha: ['byudjet', 'smeta_jami'],
};
const XARITA_JAMLANMA = ['smeta_jami', 'fakt_jami', 'f2_jami', 'f2_qoralama_jami'];
const siz = (o: Yozuv, kalitlar: readonly string[]): Yozuv => Object.fromEntries(Object.entries(o).filter(([k]) => !kalitlar.includes(k)));

function xaritaTozala(g: unknown): unknown {
  if (!yozuvmi(g)) return g;
  const tugunlar = Array.isArray(g.tugunlar) ? g.tugunlar.map((n) => (yozuvmi(n) && yozuvmi(n.meta) ? { ...n, meta: siz(n.meta, XARITA_PUL[String(n.tur)] ?? []) } : n)) : g.tugunlar;
  return { ...g, tugunlar, ...(yozuvmi(g.jamlanma) ? { jamlanma: siz(g.jamlanma, XARITA_JAMLANMA) } : {}), korinish: { ...(yozuvmi(g.korinish) ? g.korinish : {}), pul: false } };
}

/** Hodisa matni (t2_audit_toliq_trigger): «F2 12 · 1,234,567 so'm», «700,000 so'm · tolov», «... summa=5000 ...». */
export function hodisaMatniTozala(s: string): string {
  return s.replace(/-?\d[\d\s.,]*\s*so['‘’ʻʼ`]m/gi, '').replace(/((?:summa|narx|maosh|jami)\s*[=:]\s*)-?\d[\d.,]*/gi, '$1—').replace(/·\s*(?=·|$)/g, '').replace(/^\s*·\s*/, '').trim();
}
const hodisaTozala = (r: unknown): unknown => (Array.isArray(r) ? r.map((x) => {
  if (!yozuvmi(x)) return x;
  const q = { ...x }; let ozgardi = false;
  for (const k of ['tafsilot', 'satr']) if (typeof q[k] === 'string') { const y = hodisaMatniTozala(q[k]); if (y !== (q[k] as string).trim()) { q[k] = y; ozgardi = true; } }
  return ozgardi ? { ...q, pul_yashirin: true } : q;
}) : r);

/** AI konteksti: F-2 sahifalari yopiq odamga F-2 kalitlari null (0 emas), F-2 haqidagi ogohlantirish matni ham ketmaydi. */
const AI_F2 = ['f2_summa', 'f2_mumkin_summa', 'f2_foiz'];
const nullga = (o: Yozuv, kalitlar: readonly string[]): Yozuv => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, kalitlar.includes(k) ? null : v]));
function aiKontekstTozala(n: unknown): unknown {
  if (!yozuvmi(n)) return n;
  const ogoh = Array.isArray(n.ogohlantirish) ? { ogohlantirish: n.ogohlantirish.filter((o) => !yozuvmi(o) || !/f2/i.test(String(o.tur ?? ''))) } : {};
  return { ...n, ...(yozuvmi(n.bajarish) ? { bajarish: nullga(n.bajarish, AI_F2) } : {}), ...ogoh, f2_yopiq: true };
}
const aiUmumiyTozala = (n: unknown): unknown => (yozuvmi(n) && Array.isArray(n.obyektlar)
  ? { ...n, obyektlar: n.obyektlar.map((o) => (yozuvmi(o) ? nullga(o, ['f2']) : o)), f2_yopiq: true } : n);

const SORO_TOZALASH: Readonly<Record<string, { ruxsat: string; tozala: (n: unknown) => unknown }>> = {
  mindmap_grafi: { ruxsat: 'financial.read', tozala: xaritaTozala }, mindmap_grafi_v2: { ruxsat: 'financial.read', tozala: xaritaTozala },
  ai_kontekst: { ruxsat: 'f2.read', tozala: aiKontekstTozala }, ai_umumiy: { ruxsat: 'f2.read', tozala: aiUmumiyTozala },
  hodisa_obyekt_lenta: { ruxsat: 'narx.read|financial.read', tozala: hodisaTozala },
};
/** `kompaniyaId` - RPC ga ketgan (a'zoligi tekshirilgan) kompaniya. */
export function soroPulTozala(soro: string, natija: unknown, kompaniyaId: number, sess: Pick<Sess, 'rol' | 'permissionsByCompany'>): unknown {
  const q = SORO_TOZALASH[soro];
  if (!q || sess.rol === 'superadmin' || !sess.permissionsByCompany || ruxsatBormi(sess.permissionsByCompany[kompaniyaId], q.ruxsat)) return natija;
  return q.tozala(natija);
}
