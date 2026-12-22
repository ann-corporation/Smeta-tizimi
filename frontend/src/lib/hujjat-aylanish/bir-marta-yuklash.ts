/**
 * hujjat-aylanish/bir-marta-yuklash.ts — «bir marta kiritish» qatlamining YAGONA yuklovchisi.
 * Manbalar (har biri bir marta o'qiladi, kesh: kompaniya darajasidagilar — kompaniya bo'yicha, obyekt darajasidagilar — obyekt bo'yicha):
 *   obyekt nomi va manzili · imzochilar reestri (`Hujjat imzolari`) · shartnoma liniyasi + shartnoma sanasi · kontragentlar (rahbarlar)
 *   · kompaniya profili va imzo sukuti · smeta bo'limlari (faqat taklif).
 * Qoida (CI 16): server javobi chegarada tekshiriladi — kutilgan ro'yxat massiv bo'lmasa oddiy xato; o'sha manba «yo'q» bo'ladi
 * (maydon bo'sh qoladi, o'ylab topilmaydi), qolgan manbalar ishlayveradi; xato matni `Kontekst.xatolar` da.
 */
import { obyektImzochilarOl, type ObyektImzochi, type ObyektImzochilar } from '../../api/obyekt-imzochi';
import { shartnomaLiniyaOl, type Liniya, type LiniyaTomon } from '../../api/t2-shartnoma-liniya';
import { sbT2ShartnomalarOl, type Shartnoma } from '../../api/t2-shartnoma';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import { sbObyektManzilOl } from '../../api/t2-aosr';
import { obyektBolimlariOl } from '../../api/t2-mindmap-pult';
import { kompaniyaSozlamaOl } from '../../api/kompaniya-sozlama';
import { imzoKontragentlarOl, imzoProfilOl } from '../../api/hujjat-imzo-manba';
import type { KompaniyaProfil } from '../../api/kompaniya-profil-yuklovchi';
import type { Kontragent } from '../../api/t2-kontragent';
import { imzochiMatni, obyektImzoHolati, profildanImzoOz, profildanImzoSukut, shartnomaImzoNomlari, shartnomaRahbarlari, type ImzoTomonKalit } from '../obyekt-imzochi';
import { komissiyaQatorlari, type Imzo, type Kontekst } from './bir-marta';

const MUDDAT_MS = 5 * 60_000;
type Yozuv<T> = { vaqt: number; qiymat: Promise<T> };

function kesh<T>(m: Map<string, Yozuv<T>>, kalit: string, ol: () => Promise<T>): Promise<T> {
  const bor = m.get(kalit);
  if (bor && Date.now() - bor.vaqt < MUDDAT_MS) return bor.qiymat;
  const p = ol();
  m.set(kalit, { vaqt: Date.now(), qiymat: p });
  p.catch(() => { if (m.get(kalit)?.qiymat === p) m.delete(kalit); });
  return p;
}

/** Server ro'yxati massiv bo'lishi shart; aks holda oddiy xato (sahifani yiqitmaydi — chaqiruvchi ushlaydi). */
export function massiv<T>(v: unknown, nom: string): T[] {
  if (!Array.isArray(v)) throw new Error(`${nom}: server javobida ro‘yxat yo‘q`);
  return v as T[];
}

type Natija<T> = { v: T | null; xato?: string };
async function oqi<T>(nom: string, f: () => Promise<T>): Promise<Natija<T>> {
  try { return { v: await f() }; } catch (e) { return { v: null, xato: `${nom}: ${e instanceof Error ? e.message : 'o‘qilmadi'}` }; }
}

/* ───────── Kompaniya darajasi (bir marta) ───────── */
type KompaniyaManba = {
  liniya: Liniya | null; shartnomalar: Shartnoma[] | null; profil: KompaniyaProfil | null; kontragentlar: Kontragent[] | null;
  imzoSukut: { tuzuvchi?: string; tekshiruvchi?: string } | null; xatolar: string[];
};
const kompaniyaKeshi = new Map<string, Yozuv<KompaniyaManba>>();
const obyektKeshi = new Map<string, Yozuv<Kontekst>>();
const royxatKeshi = new Map<string, Yozuv<Array<{ id: number; nom: string }>>>();

/** Yozish/o'zgartirishdan keyin chaqiriladi (yangi imzochi, shartnoma, profil) — keyingi ochilishda manbalar qayta o'qiladi. */
export function birMartaTozala(): void { kompaniyaKeshi.clear(); obyektKeshi.clear(); royxatKeshi.clear(); }

function kompaniyaManbasi(kompaniyaId: number): Promise<KompaniyaManba> {
  return kesh(kompaniyaKeshi, String(kompaniyaId), async () => {
    const [l, sh, pr, kg, sz] = await Promise.all([
      oqi('shartnoma liniyasi', async () => { const r = await shartnomaLiniyaOl(kompaniyaId); if (!r.ok) throw new Error(r.error); const n = r.natija;
        massiv(n?.shartnomalar, 'shartnomalar'); massiv(n?.obyektlar, 'liniya obyektlari'); return n; }),
      oqi('shartnomalar', async () => { const r = await sbT2ShartnomalarOl(kompaniyaId, false); if (!r.ok) throw new Error(r.error || 'o‘qilmadi'); return massiv<Shartnoma>(r.qatorlar, 'shartnomalar'); }),
      oqi('kompaniya profili', async () => { const p = await imzoProfilOl(kompaniyaId); if (!p) throw new Error('profil yo‘q'); return p; }),
      oqi('kontragentlar', async () => { const k = await imzoKontragentlarOl(kompaniyaId); return k == null ? null : massiv<Kontragent>(k, 'kontragentlar'); }),
      oqi('imzo sukuti', async () => {
        const s = await kompaniyaSozlamaOl(kompaniyaId);
        const q = s?.sozlamalar?.['hujjat.imzo_tomonlari']?.qiymat as Record<string, unknown> | null | undefined;
        const str = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : undefined);
        return q && typeof q === 'object' ? { tuzuvchi: str(q.tuzuvchi), tekshiruvchi: str(q.tekshiruvchi) } : null;
      }),
    ]);
    // Profil xatosi «yo'q»dan farqli: profil yo'q — jim (o'qilmadi deb ko'rsatiladi).
    const xatolar = [l, sh, pr, kg, sz].map((x) => x.xato).filter((x): x is string => !!x);
    return { liniya: l.v, shartnomalar: sh.v, profil: pr.v, kontragentlar: kg.v, imzoSukut: sz.v, xatolar };
  });
}

/* ───────── Obyektlar ro'yxati ───────── */
export function birMartaObyektlar(kompaniyaId: number): Promise<Array<{ id: number; nom: string }>> {
  return kesh(royxatKeshi, String(kompaniyaId), async () => {
    const r = await sbT2ObyektlarOlKomp(kompaniyaId);
    if (!r.ok) throw new Error(r.error || 'Obyektlar o‘qilmadi');
    return massiv<{ id: number; nom: string }>(r.qatorlar, 'obyektlar').map((o) => ({ id: o.id, nom: o.nom }));
  });
}

const tomonRol = (t: Pick<LiniyaTomon, 'rol'>) => (t.rol || '').toLocaleLowerCase('ru').replace(/[ʻ'’‘]/g, '');
const noyob = (a: readonly (string | null | undefined)[]) => [...new Set(a.map((x) => (x ?? '').trim()).filter(Boolean))];

/** Obyektning shartnomalari (asosiy + qo'shimcha) tomonlari. */
function obyektTomonlari(l: Liniya, obyektId: number): LiniyaTomon[] {
  const ob = l.obyektlar.find((o) => o.id === obyektId);
  const asosiy = l.shartnomalar.find((s) => s.id === ob?.asosiy_shartnoma_id);
  const qosh = l.shartnomalar.filter((s) => !s.asosiy && s.obyektlar.includes(obyektId));
  return [...(asosiy?.tomonlar ?? []), ...qosh.flatMap((s) => s.tomonlar)];
}

/**
 * Hujjat shablonlari uchun barcha manbalarni bir marta o'qiydi (obyekt bo'yicha keshlanadi). Hech narsa o'ylab topilmaydi:
 * o'qilmagan yoki bo'sh manba — maydon yo'q. `bugun` kesh tashqarisida (sana o'zgarishi mumkin).
 */
export async function birMartaYukla(kompaniyaId: number, obyektId: number | null, kompaniyaNom: string | null, bugun: string): Promise<Kontekst> {
  const asos = await kesh(obyektKeshi, `${kompaniyaId}:${obyektId ?? '-'}`, async () => {
    const km = await kompaniyaManbasi(kompaniyaId);
    const xatolar = [...km.xatolar];
    const sozlamaImzo = km.imzoSukut;
    const profilOz = profildanImzoOz(km.profil);
    const sukut = profildanImzoSukut(profilOz);
    const tuzuvchi = sozlamaImzo?.tuzuvchi ? { matn: sozlamaImzo.tuzuvchi, manba: 'kompaniya' as const } : sukut?.tuzuvchi ? { matn: sukut.tuzuvchi, manba: 'profil' as const } : null;
    const tekshiruvchi = sozlamaImzo?.tekshiruvchi ? { matn: sozlamaImzo.tekshiruvchi, manba: 'kompaniya' as const } : sukut?.tekshiruvchi ? { matn: sukut.tekshiruvchi, manba: 'profil' as const } : null;
    const c: Kontekst = { obyektId, kompaniyaNom, tuzuvchi, tekshiruvchi, xatolar };
    if (obyektId == null) return c;

    const [royxat, imz, manzil, bolim] = await Promise.all([
      oqi('obyektlar', () => birMartaObyektlar(kompaniyaId)),
      oqi('imzochilar reestri', async () => {
        const r = await obyektImzochilarOl(kompaniyaId, obyektId);
        if (!r.ok) throw new Error(r.error);
        const n = r.natija as Partial<ObyektImzochilar> | undefined;
        massiv<ObyektImzochi>(n?.imzochilar, 'imzochilar');
        return n as ObyektImzochilar;
      }),
      oqi('manzil', () => sbObyektManzilOl(obyektId)),
      oqi('smeta bo‘limlari', async () => { const r = await obyektBolimlariOl(obyektId); if (!r.ok) throw new Error(r.error); return massiv<{ nom: string }>(r.bolimlar, 'bolimlar'); }),
    ]);
    xatolar.push(...[royxat, imz, manzil, bolim].map((x) => x.xato).filter((x): x is string => !!x));
    c.obyektNom = royxat.v?.find((o) => o.id === obyektId)?.nom ?? null;
    c.manzil = manzil.v ?? null;
    c.bolimlar = noyob((bolim.v ?? []).map((b) => b.nom).filter((n) => n !== '—'));

    const l = km.liniya;
    const tomonlar = l ? obyektTomonlari(l, obyektId) : [];
    const ozTomon = (imz.v?.mening_tomonim ?? null) as ImzoTomonKalit | 'loyihachi' | null;
    const holat = obyektImzoHolati({
      imzochilar: imz.v?.imzochilar, shartnoma: l ? shartnomaImzoNomlari(l, obyektId) : null,
      rahbarlar: l ? shartnomaRahbarlari(l, obyektId, km.kontragentlar) : null, oz: profilOz, ozTomon,
    });
    const imzo: NonNullable<Kontekst['imzo']> = {};
    for (const k of ['zakazchik', 'pudratchi', 'texnadzor'] as const) { const h = holat[k]; if (h) imzo[k] = { matn: h.matn, manba: h.manba } as Imzo; }
    const loy = imzochiMatni(imz.v?.imzochilar.find((x) => x.rol === 'loyihachi')?.effektiv);
    const loyShartnoma = noyob(tomonlar.filter((t) => /loyihachi|проектир|loyiha/.test(tomonRol(t))).map((t) => t.nom));
    if (loy) imzo.loyihachi = { matn: loy, manba: 'registr' }; else if (loyShartnoma.length === 1) imzo.loyihachi = { matn: loyShartnoma[0], manba: 'shartnoma' };
    c.imzo = imzo;
    c.komissiya = komissiyaQatorlari(imz.v?.imzochilar);

    c.laboratoriyalar = noyob(tomonlar.filter((t) => /laborator|лаборатор/.test(tomonRol(t))).map((t) => t.nom));
    c.yetkazuvchilar = noyob(tomonlar.filter((t) => /yetkaz|поставщик/.test(tomonRol(t))).map((t) => t.nom));
    c.tomonlar = noyob(tomonlar.map((t) => t.nom));

    const ob = l?.obyektlar.find((o) => o.id === obyektId);
    const asosiy = l?.shartnomalar.find((s) => s.id === ob?.asosiy_shartnoma_id);
    if (asosiy) {
      const rek = km.shartnomalar?.find((s) => s.id === asosiy.id) ?? km.shartnomalar?.find((s) => s.raqam === asosiy.raqam);
      c.shartnoma = { raqam: asosiy.raqam, sana: rek?.sana ?? null };
    }
    return c;
  });
  return { ...asos, kompaniyaNom, bugun };
}
