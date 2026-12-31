import { beforeEach, describe, expect, it, vi } from 'vitest';

/* Sintetik ma'lumot. Klientlar mock: tarmoq yo'q. */
const m = vi.hoisted(() => ({ kelgan: vi.fn(), storno: vi.fn(), bogla: vi.fn(), navbat: vi.fn(), qatorlar: vi.fn() }));
vi.mock('../../api/t2-xarid-storno', () => ({ kelganXaridlarOl: m.kelgan, xaridKirimStorno: m.storno, zayavkaQatorBogla: m.bogla }));
vi.mock('../../api/t2-xarid', () => ({ xaridNavbatOl: m.navbat }));
vi.mock('../../api/t2-toliq-oqish', () => ({ t2ToliqOqi: m.qatorlar }));

import { IJROCHILAR } from './amal-ijro';
import { AMAL_MAP } from './amal';
import { amalKeshTozala, amalTopish, bajar, holatAsync, javobQabul, korinish, sessiyaBosh, type AmalKontekst } from './amal-motor';

const ctx = (permissions: string[]): AmalKontekst => ({ kompaniyaId: 7, obyektId: 11, obyektlar: [{ id: 11, nom: 'Sinov obyekt' }], shartnomalar: [], permissions, superadmin: false, bugun: new Date(2026, 11, 22) });
const TASDIQ = { karta: true, ikkinchi: true };
const kel = (id: number, nomi: string) => ({ id, zayavka_id: id + 100, obyekt_id: 11, obyekt: 'Sinov obyekt', nomi, birligi: 't', miqdor: 5, keldi_miqdor: 5, yetkazuvchi: 'Alfa', keldi_vaqt: '2026-12-20T05:00:00Z' });

beforeEach(() => {
  amalKeshTozala(); Object.values(m).forEach((f) => f.mockReset());
  m.kelgan.mockResolvedValue({ ok: true, jami: 2, kirimlar: [kel(9, 'Sinov sement'), kel(8, 'Sinov qum')] });
  m.storno.mockResolvedValue({ ok: true }); m.bogla.mockResolvedValue({ ok: true, javob: {} });
  const z = { id: 4, obyekt_id: 11, obyekt: 'Sinov obyekt', nomi: 'Sinov sement', miqdor: 5, birligi: 't' };
  m.navbat.mockResolvedValue({ ok: true, natija: { sotib_olish: [z], tasdiqlash: [], meniki: [z] } });
  m.qatorlar.mockResolvedValue({ ok: true, qatorlar: [
    { qator_id: 301, kod: 'М-1', nom: 'Sinov sement M400', birlik: 'т', kat: 'МАТ', smeta_hajm: 12 },
    { qator_id: 302, kod: 'М-2', nom: 'Sinov g‘isht', birlik: 'шт', kat: 'МАТ', smeta_hajm: null },
    { qator_id: 303, kod: '1', nom: 'Sement tashuvchi mehnati', birlik: 'чел-ч', kat: 'ЧЕЛ', smeta_hajm: 3 },
  ] });
});

describe('xarid.kirim_storno', () => {
  it('sabab so‘raladi, ko‘rinish oqibatni aytadi, ikki tasdiqsiz yozilmaydi, takror ikkinchi marta yozmaydi', async () => {
    const c = ctx(['warehouse.receive']); const matn = 'sement xarid kirimini bekor qil';
    const amal = AMAL_MAP.get('xarid.kirim_storno')!; expect(amal.tasdiq).toBe('ikkiTasdiq');
    expect(amalTopish(matn)).toMatchObject({ tur: 'aniq', amal: { kalit: 'xarid.kirim_storno' } });
    const s = sessiyaBosh(amal, matn, c, 'op-s'); const ij = IJROCHILAR['xarid.kirim_storno'];
    let h = await holatAsync(amal, s, c, ij);
    expect(h.tur).toBe('savol'); expect(m.kelgan).toHaveBeenCalledWith(7, 11);
    expect(javobQabul(amal, s, 'yo‘q', c).ok).toBe(true); h = await holatAsync(amal, s, c, ij); expect(h.tur).toBe('savol'); // 5 belgidan kam
    expect(javobQabul(amal, s, 'boshqa mol kelgan', c).ok).toBe(true); h = await holatAsync(amal, s, c, ij); expect(h).toEqual({ tur: 'tayyor' });
    const k = korinish(amal, s, c, ij).matn;
    expect(k).toContain('Sinov sement, 5 t'); expect(k).toContain('boshqa mol kelgan'); expect(k).toContain('qoldig‘idan chiqadi'); expect(k).not.toMatch(/undefined|\[object/);
    await expect(bajar(amal, s, { karta: true, ikkinchi: false }, c, ij)).rejects.toMatchObject({ kod: 'IKKI_TASDIQ_KERAK' });
    expect(m.storno).not.toHaveBeenCalled();
    expect((await bajar(amal, s, TASDIQ, c, ij)).ok).toBe(true); expect((await bajar(amal, s, TASDIQ, c, ij)).takror).toBe(true);
    expect(m.storno).toHaveBeenCalledTimes(1);
    expect(m.storno).toHaveBeenCalledWith({ kompaniyaId: 7, xaridId: 9, sabab: 'boshqa mol kelgan', operationId: 'op-s' });
  });
  it('server radi oddiy gap bo‘lib chiqadi; ruxsatsiz hech narsa o‘qilmaydi', async () => {
    const ij = IJROCHILAR['xarid.kirim_storno'];
    m.storno.mockResolvedValue({ ok: false, code: 'DAVR_YOPIQ', javob: { oy: '2026-11' } });
    const n = await ij.ijro({ xarid: 9, sabab: 'boshqa mol kelgan' }, ctx(['warehouse.receive']), 'op-1');
    expect(n.ok).toBe(false); expect(n.xabar).toContain('2026-11');
    m.kelgan.mockClear(); const c = ctx(['company.read']); const amal = AMAL_MAP.get('xarid.kirim_storno')!;
    expect((await holatAsync(amal, sessiyaBosh(amal, 'xarid kirimini bekor qil', c), c, ij)).tur).toBe('ruxsatYoq'); expect(m.kelgan).not.toHaveBeenCalled();
  });
});

describe('xarid.smeta_bogla', () => {
  it('nomzodlar faqat shu obyekt materiallari, yozilgan so‘z bo‘yicha; tasdiqdan keyin bog‘lanadi', async () => {
    const c = ctx(['procurement.write']); const amal = AMAL_MAP.get('xarid.smeta_bogla')!; const ij = IJROCHILAR['xarid.smeta_bogla'];
    const s = sessiyaBosh(amal, 'sement so‘rovni smetaga bog‘la', c, 'op-b');
    expect(await holatAsync(amal, s, c, ij)).toEqual({ tur: 'tayyor' });
    expect(m.qatorlar.mock.calls[0][1]).toMatchObject({ jadval: 't2_qator_holat', filtr: 'obyekt_id=eq.11&tur=in.(mat,rs)' });
    const k = korinish(amal, s, c, ij).matn; expect(k).toContain('Sinov sement M400'); expect(k).toContain('№4'); expect(m.bogla).not.toHaveBeenCalled();
    expect((await bajar(amal, s, TASDIQ, c, ij)).ok).toBe(true);
    expect(m.bogla).toHaveBeenCalledWith({ kompaniyaId: 7, zayavkaId: 4, qatorId: 301, operationId: 'op-b' });
  });
  it('material nomi yozilmagan bo‘lsa smeta qatori taxmin qilinmaydi', async () => {
    const c = ctx(['procurement.write']); const amal = AMAL_MAP.get('xarid.smeta_bogla')!;
    const h = await holatAsync(amal, sessiyaBosh(amal, 'so‘rovni smetaga bog‘la', c), c, IJROCHILAR['xarid.smeta_bogla']);
    expect(h.tur).not.toBe('tayyor'); expect(m.bogla).not.toHaveBeenCalled();
  });
});
