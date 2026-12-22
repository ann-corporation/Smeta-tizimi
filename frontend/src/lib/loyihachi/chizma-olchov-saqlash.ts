/**
 * Chizma o'lchovlarini saqlash va smeta qoralamasiga yuborish.
 *
 * Saqlash: har revizyaga BITTA to'plam (`OlchovTolami`). Birlamchi — brauzer qoralamasi (IndexedDB), shuning uchun asbob migratsiyasiz ham to'liq ishlaydi.
 * Server (`/api/loyihachi` amal `olchov_saqla`, migratsiya 20270212010900_t2_chizma_olchov_v1) bor bo'lsa — u ham yoziladi va
 * qurilmalar orasida ko'rinadi. Server yo'q/javobsiz — xato emas, «faqat shu brauzerda» holati.
 *
 * Smetaga yuborish: mavjud smeta qoralamasiga (studio kutubxonasi, `SET_VOLUMES` buyrug'i) manbasi bilan nomli hajm qo'shiladi.
 * Tasdiqlangan/imzolangan hujjatga hech narsa yozilmaydi: faqat qoralama kutubxonasi, shu obyektniki.
 */
import { get, set } from 'idb-keyval';
import { loyihaOqi, loyihaYoz } from '../../api/t2-loyihachi';
import { applyCommand } from '../smeta-studio/commands';
import { listLibraryDrafts, readLibraryDraft, writeLibraryDraft } from '../smeta-studio/draft-library';
import type { NamedVolume } from '../smeta-studio/model';
import { olchovTolamiMi, smetagaHajmlar, type OlchovTolami, type YuborishNatijasi } from './chizma-olchov';

const kalit = (kompaniyaId: number, revizyaId: number) => `chizma-olchov:v1:${kompaniyaId}:${revizyaId}`;
type Mahalliy = { tolam: OlchovTolami; serverVersiya: number | null };
export type SaqlashHolati = 'server' | 'brauzer' | 'ziddiyat';

const mahalliyMi = (v: unknown): v is Mahalliy => !!v && typeof v === 'object' && olchovTolamiMi((v as Mahalliy).tolam);

/** Server javobi: `{ ok:true }` (hujjatsiz) ham xato bermaydi — null. */
export function serverHujjati(natija: unknown): { tolam: OlchovTolami; versiya: number } | null {
  const h = (natija as { hujjat?: unknown } | null)?.hujjat;
  if (!olchovTolamiMi(h)) return null;
  const v = Number((natija as { versiya?: unknown }).versiya);
  return { tolam: h, versiya: Number.isInteger(v) && v > 0 ? v : 1 };
}

export async function olchovYukla(kompaniyaId: number, revizyaId: number): Promise<{ tolam: OlchovTolami | null; holat: SaqlashHolati }> {
  const raw: unknown = await get(kalit(kompaniyaId, revizyaId));
  const mahalliy = mahalliyMi(raw) ? raw : null;
  const r = await loyihaOqi<Record<string, unknown>>('olchov', kompaniyaId, { revizya_id: revizyaId });
  const s = r.ok ? serverHujjati(r.natija) : null;
  if (s && (!mahalliy || s.tolam.yangilandi >= mahalliy.tolam.yangilandi)) {
    await set(kalit(kompaniyaId, revizyaId), { tolam: s.tolam, serverVersiya: s.versiya } satisfies Mahalliy);
    return { tolam: s.tolam, holat: 'server' };
  }
  if (s && mahalliy) await set(kalit(kompaniyaId, revizyaId), { tolam: mahalliy.tolam, serverVersiya: s.versiya } satisfies Mahalliy);
  return { tolam: mahalliy?.tolam ?? null, holat: s ? 'server' : 'brauzer' };
}

export async function olchovSaqla(kompaniyaId: number, tolam: OlchovTolami): Promise<SaqlashHolati> {
  const raw: unknown = await get(kalit(kompaniyaId, tolam.revizyaId));
  const eski = mahalliyMi(raw) ? raw : null;
  const yangi: OlchovTolami = { ...tolam, yangilandi: new Date().toISOString() };
  await set(kalit(kompaniyaId, tolam.revizyaId), { tolam: yangi, serverVersiya: eski?.serverVersiya ?? null } satisfies Mahalliy);
  const r = await loyihaYoz<Record<string, unknown>>('olchov_saqla', kompaniyaId, { revizya_id: tolam.revizyaId, hujjat: yangi, kutilgan_versiya: eski?.serverVersiya ?? 0 });
  if (!r.ok) return r.code === 'VERSIYA' ? 'ziddiyat' : 'brauzer';
  const v = Number((r.natija as { versiya?: unknown }).versiya);
  if (Number.isInteger(v) && v > 0) await set(kalit(kompaniyaId, tolam.revizyaId), { tolam: yangi, serverVersiya: v } satisfies Mahalliy);
  return 'server';
}

/* ───────────── Smeta qoralamasiga yuborish ───────────── */

export type SmetaQoralama = { draftId: string; title: string; objectLabel: string; works: number };

/** Shu obyektning smeta qoralamalari (faqat qoralama kutubxonasi — tasdiqlangan hujjatlar bu yerda yo'q). */
export async function obyektQoralamalari(kompaniyaId: number, obyektId: number): Promise<SmetaQoralama[]> {
  const royxat = await listLibraryDrafts(kompaniyaId);
  const out: SmetaQoralama[] = [];
  for (const d of royxat) {
    const x = await readLibraryDraft(kompaniyaId, d.draftId);
    if (x && x.doc.context.objectId === obyektId) out.push({ draftId: d.draftId, title: d.title, objectLabel: d.objectLabel, works: d.works });
  }
  return out;
}

export type YuborishHisoboti = YuborishNatijasi & { qoshildi: number; allaqachon: string[]; xato: string | null };

/**
 * Tanlangan o'lchovlarni qoralamaga nomli hajm qilib qo'shadi. Bir xil o'lchov (revizya + id) ikkinchi marta qo'shilmaydi.
 * Xato (masalan, 100 ta chegarasi) — qoralama o'zgarmaydi.
 */
export async function smetagaYubor(p: { kompaniyaId: number; obyektId: number; draftId: string; tolam: OlchovTolami; tanlangan: ReadonlySet<string>;
  joriyRevizya: number | null; chizma?: { marka?: string; varaq?: string } }): Promise<YuborishHisoboti> {
  const bosh: YuborishHisoboti = { hajmlar: [], otkazildi: [], qoshildi: 0, allaqachon: [], xato: null };
  const x = await readLibraryDraft(p.kompaniyaId, p.draftId);
  if (!x) return { ...bosh, xato: 'QORALAMA_YOQ' };
  if (x.doc.context.objectId !== p.obyektId) return { ...bosh, xato: 'OBYEKT_BOSHQA' };
  const bor = x.doc.volumes ?? [];
  const olingan = new Set(bor.filter(v => v.source?.olchovId).map(v => `${v.source!.revizyaId}:${v.source!.olchovId}`));
  const yangiTanlov = new Set([...p.tanlangan].filter(id => !olingan.has(`${p.tolam.revizyaId}:${id}`)));
  const allaqachon = [...p.tanlangan].filter(id => !yangiTanlov.has(id));
  const r = smetagaHajmlar(p.tolam, yangiTanlov, p.joriyRevizya, new Set(bor.map(v => v.name.toLowerCase())), p.chizma);
  if (!r.hajmlar.length) return { ...r, qoshildi: 0, allaqachon, xato: null };
  const qosh: NamedVolume[] = r.hajmlar.map(h => ({ name: h.name, formula: h.formula, source: h.source }));
  try {
    const doc = applyCommand(x.doc, { type: 'SET_VOLUMES', volumes: [...bor, ...qosh] });
    await writeLibraryDraft(p.kompaniyaId, doc, x.serverVersion, x.revision);
  } catch (e) {
    return { ...r, qoshildi: 0, allaqachon, xato: e instanceof Error ? e.message : String(e) };
  }
  return { ...r, qoshildi: qosh.length, allaqachon, xato: null };
}
