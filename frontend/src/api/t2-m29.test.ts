import { afterEach, describe, expect, it, vi } from 'vitest';
import { m29Bajar, m29ChiqimTaklifi, m29ChiqimToza, m29ManbaOl } from './t2-m29';

/* Egasi 2026-10-21 (ADR-3): ombor M-29 orqali kamayadi; eski trigger chiqimlari va yetmaydigan qoldiq — aniq tasdiq bilan. */
afterEach(() => vi.unstubAllGlobals());
function server(javob: Record<string, unknown>) {
  const yuborilgan: Array<Record<string, unknown>> = [];
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => {
    yuborilgan.push(JSON.parse(String(init?.body ?? '{}')));
    return new Response(JSON.stringify(javob), { status: 200 });
  }));
  return yuborilgan;
}

describe('M-29 chiqim', () => {
  it('taklif — faqat davrda norma sarfi bor materiallar', () => {
    expect(m29ChiqimTaklifi([{ nom: 'Sement', birlik: 't', normaOy: 1.2345678 }, { nom: 'Qum', birlik: 'm3', normaOy: 0 }]))
      .toEqual([{ nomi: 'Sement', birligi: 't', miqdor: 1.234568 }]);
  });
  it('bayroqlar sukut bo‘yicha o‘chiq; yuborilgan so‘rovda aniq qiymat', async () => {
    const y = server({ ok: true, hujjat_id: 5, qator_soni: 1, trigger_bekor_soni: 0 });
    const r = await m29Bajar({ kompaniyaId: 17, obyektId: 80, davr: '2026-10', qatorlar: [{ nomi: 'Sement', birligi: 't', miqdor: 2 }] });
    expect(r).toMatchObject({ ok: true, hujjat_id: 5 });
    expect(y[0]).toMatchObject({ amal: 'm29_bajar_v2', obyekt_id: 80, davr: '2026-10', manfiyga_ruxsat: false, trigger_bekor: false });
  });
  it('eski trigger chiqimlari va yetmaydigan qoldiq ro‘yxati qaytariladi (UI tasdiq so‘raydi)', async () => {
    server({ ok: false, code: 'TRIGGER_CHIQIM_BOR', trigger: [{ nomi: 'Plyonka', birligi: 'm2', sof: 264.5 }] });
    const a = await m29Bajar({ kompaniyaId: 17, obyektId: 80, davr: '2026-10', qatorlar: [{ nomi: 'Plyonka', birligi: 'm2', miqdor: 100 }] });
    expect(a).toMatchObject({ ok: false, code: 'TRIGGER_CHIQIM_BOR', trigger: [{ sof: 264.5 }] });
    server({ ok: false, code: 'QOLDIQ_YETMAYDI', yetmaydi: [{ nomi: 'Plyonka', birligi: 'm2', kerak: 100, bor: 0 }] });
    const b = await m29Bajar({ kompaniyaId: 17, obyektId: 80, davr: '2026-10', qatorlar: [{ nomi: 'Plyonka', birligi: 'm2', miqdor: 100 }], triggerBekor: true });
    expect(b).toMatchObject({ ok: false, code: 'QOLDIQ_YETMAYDI', yetmaydi: [{ kerak: 100, bor: 0 }] });
  });
  it('material izi: taklif shu davrda norma bergan smeta qatorlarini miqdorsiz biriktiradi (taqsim o‘ylab topilmaydi)', () => {
    expect(m29ChiqimTaklifi([{ nom: 'Mix', birlik: 'kg', normaOy: 3, ishlar: [{ qatorId: 11, normaOy: 2 }, { qatorId: 12, normaOy: 1 }, { qatorId: 13, normaOy: 0 }, { qatorId: 11, normaOy: 0.5 }] }]))
      .toEqual([{ nomi: 'Mix', birligi: 'kg', miqdor: 3, qatorlar: [{ qator_id: 11 }, { qator_id: 12 }] }]);
    expect(m29ChiqimTaklifi([{ nom: 'Sement', birlik: 't', normaOy: 1, ishlar: [{ qatorId: null, normaOy: 1 }] }])).toEqual([{ nomi: 'Sement', birligi: 't', miqdor: 1 }]);
  });
  it('material izi: bog‘lanish soni qaytadi; migratsiya yo‘q bo‘lsa — null (0 emas)', async () => {
    server({ ok: true, hujjat_id: 7, qator_soni: 1, trigger_bekor_soni: 0, bog_soni: 2, taqsimlanmagan_soni: 2 });
    const a = await m29Bajar({ kompaniyaId: 17, obyektId: 80, davr: '2026-12', qatorlar: [{ nomi: 'Mix', birligi: 'kg', miqdor: 3, qatorlar: [{ qator_id: 11 }, { qator_id: 12 }] }] });
    expect(a).toMatchObject({ ok: true, bog_soni: 2, taqsimlanmagan_soni: 2, izi_yoqilmagan: false });
    server({ ok: true, hujjat_id: 8, qator_soni: 1, trigger_bekor_soni: 0, izi_yoqilmagan: true });
    const b = await m29Bajar({ kompaniyaId: 17, obyektId: 80, davr: '2026-12', qatorlar: [{ nomi: 'Mix', birligi: 'kg', miqdor: 3 }] });
    expect(b).toMatchObject({ ok: true, bog_soni: null, taqsimlanmagan_soni: null, izi_yoqilmagan: true });
  });
  it('material izi: bog‘lanish xatosi — ombor o‘zgarmagani aytiladi', async () => {
    server({ ok: false, code: 'QATOR_BOG_XATO', xatolar: [{ code: 'TAQSIM_MOS_EMAS' }] });
    const r = await m29Bajar({ kompaniyaId: 17, obyektId: 80, davr: '2026-12', qatorlar: [{ nomi: 'Mix', birligi: 'kg', miqdor: 3, qatorlar: [{ qator_id: 11, miqdor: 1 }] }] });
    expect(r).toMatchObject({ ok: false, code: 'QATOR_BOG_XATO' });
    if (!r.ok) expect(r.xato).toMatch(/Ombor o‘zgarmadi/);
  });
  it('davr allaqachon bajarilgan — tushunarli xabar', async () => {
    server({ ok: false, code: 'DAVR_BAJARILGAN', hujjat_id: 1 });
    const r = await m29Bajar({ kompaniyaId: 17, obyektId: 80, davr: '2026-10', qatorlar: [{ nomi: 'x', birligi: null, miqdor: 1 }] });
    expect(r).toMatchObject({ ok: false, code: 'DAVR_BAJARILGAN', hujjat_id: 1, xato: 'Bu davr uchun M-29 allaqachon bajarilgan.' });
  });
});

describe('chiqim taklifi — ombor nomi bilan', () => {
  const omb = (nomi: string, birligi: string | null, koef: number, qoldiq: number) => ({ nomi, birligi, koef, qoldiq });
  it('smetadagi yozilish emas, ombordagi nom yuboriladi (server nomni aynan solishtiradi)', () => {
    const r = m29ChiqimTaklifi([{ nom: 'БЕТОН В15 /М-200/', birlik: 'М3', normaOy: 5, omborNomlari: [omb('Бетон В15 /м-200/', 'м3', 1, 17)] }]);
    expect(r).toEqual([{ nomi: 'Бетон В15 /м-200/', birligi: 'м3', miqdor: 5, smetaNomi: 'БЕТОН В15 /М-200/', smetaBirligi: 'М3' }]);
    expect(m29ChiqimToza(r[0])).toEqual({ nomi: 'Бетон В15 /м-200/', birligi: 'м3', miqdor: 5 });
  });
  it('ombor birligi kg — miqdor kg da (9,5 t = 9 500 kg)', () => {
    expect(m29ChiqimTaklifi([{ nom: 'Sement', birlik: 't', normaOy: 9.5, omborNomlari: [omb('Sement', 'kg', 0.001, 12000)] }])[0]).toMatchObject({ birligi: 'kg', miqdor: 9500 });
  });
  it('bir material ombor da ikki yozilishda — qoldig‘i boridan olinadi; yetmagani birinchisida', () => {
    const ombor = [omb('Sement M400', 't', 1, 6), omb('sement m-400', 't', 1, 3), omb('SEMENT', 't', 1, -2)];
    const m = (normaOy: number) => m29ChiqimTaklifi([{ nom: 'Sement M400', birlik: 't', normaOy, omborNomlari: ombor }]).map((q) => [q.nomi, q.miqdor]);
    expect(m(5)).toEqual([['Sement M400', 5]]);
    expect(m(8)).toEqual([['Sement M400', 6], ['sement m-400', 2]]);
    expect(m(10)).toEqual([['Sement M400', 7], ['sement m-400', 3]]);
  });
  it('shu oyda chiqim yozilgan bo‘lsa — ko‘rsatiladi (ikki marta yechilmasin)', () => {
    expect(m29ChiqimTaklifi([{ nom: 'Sement', birlik: 't', normaOy: 5, faktOy: 4 }])[0]).toMatchObject({ miqdor: 5, oyChiqimi: 4 });
  });
});

describe('m29ManbaOl', () => {
  it('server yangilanmagan — yoqilmagan; ro‘yxat o‘rniga boshqa narsa kelsa — bo‘sh emas, xato', async () => {
    server({ ok: false, code: 'FUNKSIYA_YOQ' });
    expect(await m29ManbaOl({ kompaniyaId: 1, obyektId: 2 })).toEqual({ ok: false, yoqilmagan: true });
    server({ ok: true, natija: { ok: true, sabablar: null, kochirish: [], nomlar: [], davrlar: [] } });
    expect(await m29ManbaOl({ kompaniyaId: 1, obyektId: 2 })).toEqual({ ok: false, yoqilmagan: false });
  });
  it('to‘g‘ridan chiqimlar: miqdorsiz — null; javobda ro‘yxat yo‘q — null (o‘qilmagan), bo‘sh emas', async () => {
    const asos = { ok: true, sabablar: [], kochirish: [], nomlar: [], davrlar: [] };
    server({ ok: true, natija: { ...asos, togridan: [{ davr: '2026-08', nomi: 'Sement', birligi: 'т', berildi: 8.5, qaytdi: 0, soni: 2 }, { davr: '2026-09', nomi: 'Qum', birligi: null, berildi: null, qaytdi: 0, soni: 1 }] } });
    expect((await m29ManbaOl({ kompaniyaId: 1, obyektId: 2 }) as { natija: { togridan: unknown } }).natija.togridan).toEqual([
      { davr: '2026-08', nomi: 'Sement', birligi: 'т', berildi: 8.5, qaytdi: 0, soni: 2 }, { davr: '2026-09', nomi: 'Qum', birligi: null, berildi: null, qaytdi: 0, soni: 1 }]);
    server({ ok: true, natija: asos });
    expect((await m29ManbaOl({ kompaniyaId: 1, obyektId: 2 }) as { natija: { togridan: unknown } }).natija.togridan).toBeNull();
  });
});
