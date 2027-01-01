/** M-29 yuklagichi: kesilgan sklad, almashtirilgan versiya, qo'shimcha manbalar (sabab, ko'chirish, nomlar). Sintetik. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const D = vi.hoisted(() => ({ sklad: { ok: true, toliq: true, qatorlar: [] as unknown[] } as Record<string, unknown>, tarix: [] as unknown[], tarixOk: true, f2: [] as unknown[], manba: vi.fn(), egasi: vi.fn(), sorovlar: [] as Array<Record<string, unknown>> }));
vi.mock('../../api/supabase', async (orig) => ({
  ...(await orig<typeof import('../../api/supabase')>()),
  sbT2DaraxtOl: vi.fn(async () => ({ ok: true, qatorlar: [
    { id: 1, ota_id: null, tur: 'bl', kod: 'E1', nom: 'ИШ', birlik: 'М3', hajm: 10, narx: null, kat: null },
    { id: 2, ota_id: 1, tur: 'mat', kod: null, nom: 'ЦЕМЕНТ', birlik: 'Т', hajm: 20, narx: 100, norma: 2, kat: 'МАТ' }] })),
  sbOqi: vi.fn(async (s: { jadval: string; filtr?: string; versiya?: string }) => {
    D.sorovlar.push(s);
    if (s.jadval === 't2_sklad_harakat') return D.sklad;
    if (!D.tarixOk) return { ok: false };
    const m = /(id|ota_id)=in\.\(([\d,]+)\)/.exec(s.filtr ?? '')!; const ids = m[2].split(',').map(Number);
    return { ok: true, toliq: true, qatorlar: (D.tarix as Array<Record<string, number>>).filter((q) => ids.includes(q[m[1]])) };
  }),
}));
vi.mock('../../api/t2-narx', () => ({ sbT2F2TafsilotOl: vi.fn(async () => ({ ok: true, toliq: true, qatorlar: D.f2 })) }));
vi.mock('../../api/t2-m29', async (orig) => ({ ...(await orig<typeof import('../../api/t2-m29')>()), m29ManbaOl: D.manba }));
vi.mock('../../api/t2-kirim-egasi', () => ({ kirimEgasiOl: D.egasi }));

import { m29Hisobla } from '../m29';
import { m29KirishOl } from './m29';

const f2 = (qator_id: number, hajm: number) => ({ qator_id, oy: '2026-09-01', hajm, certified_quantity: null, akt_holat: 'tasdiqlangan', akt_id: 5, raqam: '1' });
const mat = (k: Awaited<ReturnType<typeof m29KirishOl>>['kirish']) => m29Hisobla(k, '2026-09').guruhlar[0].materiallar[0];

beforeEach(() => {
  D.sklad = { ok: true, toliq: true, qatorlar: [{ id: 1, operatsiya: 'rasxod', sana: '2026-09-10', nomi: 'ЦЕМЕНТ', birligi: 'Т', obyomi: 11 }] };
  D.f2 = [f2(1, 5)]; D.tarix = []; D.tarixOk = true; D.sorovlar = [];
  D.manba.mockReset().mockResolvedValue({ ok: false, yoqilmagan: true }); D.egasi.mockReset().mockResolvedValue({ ok: false, yoqilmagan: true });
});

describe('m29KirishOl', () => {
  it('buyurtmachi bergan kirimlar belgidan olinadi; o‘qilmasa aytiladi, yoqilmagan serverda jim', async () => {
    D.egasi.mockResolvedValue({ ok: true, natija: { belgilangan: [{ harakat_id: 1, sana: '2026-09-03', nomi: 'ЦЕМЕНТ', birligi: 'Т', miqdor: 15, joy: 'obyekt' }], bekor: [], tanlov: [] } });
    const y = await m29KirishOl(7, { kompaniyaId: 3 }); expect(D.egasi).toHaveBeenCalledWith({ kompaniyaId: 3, obyektId: 7 }); expect(mat(y.kirish).buyurtmachi).toMatchObject({ oy: 15, jami: 15 });
    D.egasi.mockResolvedValue({ ok: false, yoqilmagan: false }); const x = await m29KirishOl(7, { kompaniyaId: 3 });
    expect(x.ogoh).toMatch(/belgilari o‘qilmadi/); expect(x.chala).toBe(true); expect(x.kirish.buyurtmachi).toBeNull();
    D.egasi.mockResolvedValue({ ok: false, yoqilmagan: true }); const z = await m29KirishOl(7, { kompaniyaId: 3 }); expect(z.ogoh).not.toMatch(/Buyurtmachi/); expect(z.kirish).not.toHaveProperty('buyurtmachi');
  });
  it('6. sklad kesilgan (toliq=false) — yarim chiqimdan tejash chiqmaydi: fakt noma’lum va ogohlantirish', async () => {
    D.sklad = { ...D.sklad, toliq: false };
    const y = await m29KirishOl(7);
    expect(y.kirish.sklad).toEqual([]); expect(y.ogoh).toMatch(/to‘liq o‘qilmadi/); expect(mat(y.kirish).faktJami).toBeNull();
  });
  it('2. F-2 almashtirilgan qatorda: qator, ishi va ish resurslari versiya tarixidan o‘qiladi; joriy smetaga aralashmaydi', async () => {
    D.f2 = [f2(1, 5), f2(101, 4)];
    D.tarix = [{ id: 101, ota_id: 100, tur: 'bl', nom: 'ЭСКИ', birlik: 'М3', hajm: 10 }, { id: 100, ota_id: null, tur: 'rz', nom: 'Р' }, { id: 102, ota_id: 101, tur: 'mat', nom: 'ЦЕМЕНТ', birlik: 'Т', hajm: 30, norma: 3, narx: 900, kat: 'МАТ' }] as never;
    const y = await m29KirishOl(7);
    expect(y.kirish.smeta).toHaveLength(2); expect(y.kirish.tarix?.map((q) => q.id).sort()).toEqual([100, 101, 102]);
    expect(D.sorovlar.filter((s) => s.jadval === 't2_qator').every((s) => s.versiya === 'tarix')).toBe(true);
    expect(mat(y.kirish)).toMatchObject({ normaJami: 22, smetaHajm: 20, narx: 100 }); // 5×2 + 4×3
    expect(y.ogoh).toBe('');
  });
  it('2. tarix o‘qilmasa — ogohlantirish va diqqat, M-29 baribir tuziladi', async () => {
    D.f2 = [f2(1, 5), f2(101, 4)]; D.tarixOk = false;
    const y = await m29KirishOl(7);
    expect(y.ogoh).toMatch(/almashtirilgan smeta versiyasi/);
    expect(m29Hisobla(y.kirish, '2026-09').diqqat.some((d) => d.tur === 'F2_QATOR_YOQ')).toBe(true);
  });
  it('eski versiya qatori kerak bo‘lmasa — ortiqcha o‘qish yo‘q', async () => {
    await m29KirishOl(7); expect(D.sorovlar).toHaveLength(1); expect(D.manba).not.toHaveBeenCalled();
  });
  it('qo‘shimcha manbalar: kompaniya berilsa o‘qiladi; yoqilmagan bo‘lsa aytiladi, sabablar noma’lum qoladi', async () => {
    const y = await m29KirishOl(7, { kompaniyaId: 1 });
    expect(D.manba).toHaveBeenCalledWith({ kompaniyaId: 1, obyektId: 7 });
    expect(y.ogoh).toMatch(/hali yoqilmagan/); expect(y.davrlar).toBeNull(); expect(mat(y.kirish).sabab).toBeUndefined();
  });
  it('sabab va ko‘chirish hisobga tushadi; ko‘chirish oyi ham hisobot oyi', async () => {
    D.manba.mockResolvedValue({ ok: true, natija: { sinonimlar: [], sinonimKesildi: false, davrlar: [{ davr: '2026-09', spisaniya: 'qabul_qilindi', bajarildi: true }],
      sabablar: [{ manba: 'pto', davr: '2026-09', sana: '2026-09-30', nomi: 'Цемент', birligi: 'т', sabab: 'chiqindi' }],
      kochirish: [{ sana: '2026-10-03', tomon: 'kirim', nomi: 'ЦЕМЕНТ', birligi: 'Т', miqdor: 2 }] } });
    const y = await m29KirishOl(7, { kompaniyaId: 1 });
    expect(y.oylar).toEqual(['2026-09', '2026-10']); expect(y.ogoh).toBe(''); expect(y.davrlar).toHaveLength(1);
    expect(mat(y.kirish)).toMatchObject({ farqOy: 1, sabab: { matn: 'chiqindi', manba: 'pto', sana: '2026-09-30' } });
  });
  it('markaziy ombordan to‘g‘ridan chiqim: alohida miqdor, oyi ham hisobot oyi; server yoqilmagan bo‘lsa — «o‘qilmagan»', async () => {
    const natija = { sinonimlar: [], sinonimKesildi: false, davrlar: [], sabablar: [], kochirish: [], togridan: [{ davr: '2026-07', nomi: 'ЦЕМЕНТ', birligi: 'Т', berildi: 6, qaytdi: 0, soni: 1 }] };
    D.manba.mockResolvedValueOnce({ ok: true, natija });
    const y = await m29KirishOl(7, { kompaniyaId: 1 });
    expect(y.oylar).toEqual(['2026-07', '2026-09']); expect(y.chala).toBeUndefined();
    expect(mat(y.kirish)).toMatchObject({ faktJami: 11, togridan: { oy: 0, jami: 6, soniOy: 0, soniJami: 1 } });
    const z = await m29KirishOl(7, { kompaniyaId: 1 });
    expect(z.kirish.togridan).toBeNull(); expect(z.chala).toBeUndefined(); // migratsiya yo'q — doimiy holat, qayta o'qish yordam bermaydi
    expect((await m29KirishOl(7)).kirish.togridan).toBeUndefined();
  });
  it('sklad hujjat belgisi bilan so‘raladi; eski Fakt-trigger teskarisi kirim bo‘lib chiqmaydi', async () => {
    const q = (id: number, operatsiya: string, obyomi: number, manba: string | null, m29_hujjat_id: number | null) => ({ id, operatsiya, sana: '2026-09-10', nomi: 'ЦЕМЕНТ', birligi: 'Т', obyomi, manba, m29_hujjat_id });
    D.sklad = { ok: true, toliq: true, qatorlar: [q(1, 'prixod', 20, null, null), q(2, 'rasxod', 10, 'trigger', null), q(3, 'prixod', 6, 'trigger', null), q(4, 'rasxod', 5, 'm29', 9)] };
    const m = mat((await m29KirishOl(7)).kirish);
    expect(D.sorovlar[0].ustunlar).toMatch(/manba,m29_hujjat_id/);
    expect(m).toMatchObject({ kirimJami: 20, faktJami: 9, skladQoldiq: 11, hujjatsiz: { jami: 4, soniJami: 1 } }); // (10 − 6) + 5; 20 − 9
  });
  it('uzilish (sklad yoki manba o‘qilmadi) — natija «chala»: saqlab qo‘yilmaydi', async () => {
    D.manba.mockResolvedValueOnce({ ok: false, yoqilmagan: false }); expect((await m29KirishOl(7, { kompaniyaId: 1 })).chala).toBe(true);
    D.sklad = { ok: false }; expect((await m29KirishOl(7)).chala).toBe(true);
  });
});
