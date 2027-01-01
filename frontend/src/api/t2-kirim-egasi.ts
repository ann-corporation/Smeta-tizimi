/**
 * Kirim egasi: buyurtmachi bergan (davalcheskiy) material belgisi (20270303212000). O'qish /api/sb, yozish - kirimEgasiYoz (t2-ombor.ts).
 * Belgi kirim yozuviga qo'yiladi, bazada turadi: M-29, qabul akti va sarf hisoboti bir manbadan o'qiydi. Pul yo'q.
 */
import { vaqtliOqish } from './vaqtli-fetch';

/** obyekt - obyektning o'z kirimi; berilgan - markaziy ombordan obyektga berilgan; markaz - hali markaziy omborda. */
export type KirimJoyi = 'obyekt' | 'berilgan' | 'markaz';
export type EgasiKirim = { harakat_id: number; sana: string; nomi: string; birligi: string | null; miqdor: number | null; joy: KirimJoyi; postavshik: string | null;
  /** Kirimga narx yozilgan: belgi narxni o'zgartirmaydi, tannarxda qoladi. */ narxli: boolean; kim: string | null;
  /** Markaziy omborda shu materialdan belgisiz kirim ham bor. */ aralash?: boolean };
export type KirimEgasi = { belgilangan: EgasiKirim[]; /** Belgilangan kirimi bekor qilingan: hisobga kirmaydi. */ bekor: EgasiKirim[]; tanlov: EgasiKirim[]; tanlovKesildi: boolean; yozadi: boolean };
export type KirimEgasiNatija = { ok: true; natija: KirimEgasi } | { ok: false; yoqilmagan: boolean };

const qatorlar = (x: unknown): EgasiKirim[] => (x as Array<Record<string, unknown>>).map((r) => ({
  harakat_id: Number(r.harakat_id), sana: String(r.sana ?? ''), nomi: String(r.nomi ?? ''), birligi: r.birligi == null ? null : String(r.birligi), miqdor: r.miqdor == null ? null : Number(r.miqdor),
  joy: r.joy === 'markaz' || r.joy === 'berilgan' ? r.joy : 'obyekt', postavshik: r.postavshik == null ? null : String(r.postavshik), narxli: r.narxli === true, kim: r.kim == null ? null : String(r.kim), ...(r.aralash === true ? { aralash: true } : {}),
}));

export async function kirimEgasiOl(p: { kompaniyaId: number; obyektId: number; qidir?: string }): Promise<KirimEgasiNatija> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'ombor_kirim_egasi_royxat_v1', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, ...(p.qidir?.trim() ? { qidir: p.qidir.trim() } : {}) }) });
    const j = await r.json() as { ok?: boolean; code?: string; natija?: Record<string, unknown> };
    const n = j?.natija;
    // Ro'yxat bo'lmasa - «o'qilmadi» (bo'sh ro'yxat emas).
    if (!j?.ok || !n || n.ok !== true || ![n.belgilangan, n.bekor, n.tanlov].every(Array.isArray)) return { ok: false, yoqilmagan: j?.code === 'FUNKSIYA_YOQ' };
    return { ok: true, natija: { belgilangan: qatorlar(n.belgilangan), bekor: qatorlar(n.bekor), tanlov: qatorlar(n.tanlov), tanlovKesildi: n.tanlov_kesildi === true, yozadi: n.yozadi === true } };
  } catch { return { ok: false, yoqilmagan: false }; }
}
