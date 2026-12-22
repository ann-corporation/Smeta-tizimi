import { describe, expect, it, vi } from 'vitest';
import { fnv1a, haftalikHisobla, haftalikOl, keshKaliti, keshOqi } from './haftalik';
import type { ManbaToplam } from '../ish-jurnali/yigish';

const ok = <T,>(qatorlar: T[]) => ({ ok: true as const, qatorlar });
const manba = (): ManbaToplam => ({
  fakt: ok([
    { sana: '2026-12-14', qatorId: 1, kod: '01', nom: 'Бетон', birlik: 'м3', hajm: 2 },
    { sana: '2026-12-15', qatorId: 1, kod: '01', nom: 'Бетон', birlik: 'м3', hajm: 3 },
    { sana: '2026-12-15', qatorId: 2, kod: '02', nom: 'Кладка', birlik: 'м3', hajm: 1 },
  ]),
  odam: ok([{ sana: '2026-12-14', ism: 'Ali' }, { sana: '2026-12-14', ism: 'Vali' }, { sana: '2026-12-15', ism: 'Ali' }, { sana: '2026-12-16', ism: 'Ali' }, { sana: '2026-12-16', ism: 'Vali' }, { sana: '2026-12-16', ism: 'Soli' }]),
  naryad: ok([{ raqam: 'N-1', usta: 'Usta', brigada: 'B1', dan: '2026-12-14', gacha: '2026-12-20', yaratildi: null }]),
  texnika: ok([{ sana: '2026-12-14', nom: 'КамАЗ', raqam: '01A', haydovchi: null }, { sana: '2026-12-15', nom: 'КамАЗ', raqam: '01A', haydovchi: null }]),
  material: ok([{ sana: '2026-12-15', nomi: 'Цемент', birlik: 'т', hajm: 5, yetkazuvchi: null }]),
  aosr: ok([{ sana: '2026-12-16', raqam: 'A-1', nom: 'x', holat: 'yangi' }, { sana: '2026-12-17', raqam: 'A-2', nom: 'y', holat: 'tasdiqlangan' }]),
  lab: ok([{ sana: '2026-12-16', raqam: 'L-1', tur: 'Бетон', natija: 'Не соответствует', konstruksiya: null }]),
  murojaat: ok([
    { id: 1, turi: 'remark', sarlavha: 'a', holat: 'ochiq', berildi: '2026-12-15T10:00:00Z', yopildi: null, muddat: '2026-12-18' },
    { id: 2, turi: 'remark', sarlavha: 'b', holat: 'yopildi', berildi: '2026-12-01T10:00:00Z', yopildi: '2026-12-16T10:00:00Z', muddat: '2026-12-05' },
  ]),
  foto: { ok: false, sabab: 'foto yo‘q' },
});

describe('haftalik xulosa', () => {
  it('qo‘lda hisoblangan qiymatlar', () => {
    const h = haftalikHisobla(manba(), '2026-12-14', '2026-12-20', { ok: true, kechikmoqda: 2 });
    expect(h.ish).toEqual({ kunlar: 2, qatorlar: 2, jami: [{ birlik: 'м3', hajm: 6 }] });
    // odam-kun: 2 + 1 + 3 = 6; o'rtacha 6/3 = 2; eng ko'p 3
    expect(h.odam).toEqual({ odamKun: 6, ortacha: 2, eng: 3 });
    expect(h.brigada).toEqual({ soni: 1 });
    expect(h.texnika).toEqual({ reys: 2, mashina: 1 });
    expect(h.material).toEqual({ kirim: 1, turlar: 1 });
    expect(h.aosr).toEqual({ yangi: 1, tasdiqlangan: 1 });
    expect(h.lab).toEqual({ jami: 1, mosEmas: 1 });
    expect(h.remark).toEqual({ berildi: 1, yopildi: 1, ochiqMuddatiOtgan: 1 });
    expect(h.grafik).toEqual({ kechikmoqda: 2 });
    expect(h.yoq).toEqual([{ bolim: 'foto', sabab: 'foto yo‘q' }]);
  });
  it('o‘qilmagan manba — null (0 emas)', () => {
    const m = { ...manba(), odam: { ok: false as const, sabab: 'ruxsat' } };
    const h = haftalikHisobla(m, '2026-12-14', '2026-12-20', { ok: false, sabab: 'grafik yo‘q' });
    expect(h.odam).toBeNull();
    expect(h.grafik).toBeNull();
    expect(h.yoq.map((x) => x.bolim)).toEqual(['odam', 'foto', 'grafik']);
  });
  it('fnv1a barqaror', () => {
    expect(fnv1a('')).toBe('811c9dc5');
    expect(fnv1a('a')).toBe('e40c292c');
  });
});

describe('haftalik kesh: bir marta hisobla', () => {
  const xotira = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  const toliq = () => ({ ...manba(), foto: ok([{ sana: '2026-12-14', soni: 1 }]) });
  it('yopilgan hafta: ikkinchi ochilishda manba O‘QILMAYDI', async () => {
    const o = xotira(); const kalit = keshKaliti(1, 5, '2026-12-14');
    const oqi = vi.fn(async () => ({ manba: toliq(), grafik: { ok: true as const, kechikmoqda: 0 } }));
    const a = await haftalikOl({ ombor: o, kalit, dan: '2026-12-14', gacha: '2026-12-20', bugun: '2026-12-22', oqi, hozir: () => '2026-12-22T05:00:00Z' });
    expect(a.manba).toBe('hisoblandi');
    const b = await haftalikOl({ ombor: o, kalit, dan: '2026-12-14', gacha: '2026-12-20', bugun: '2026-12-22', oqi });
    expect(b.manba).toBe('kesh_yopiq_hafta');
    expect(b.hisoblandi).toBe('2026-12-22T05:00:00Z');
    expect(oqi).toHaveBeenCalledTimes(1);
    // majburiy — qayta o'qiydi, iz o'zgarmagani uchun qayta hisoblamaydi
    const c = await haftalikOl({ ombor: o, kalit, dan: '2026-12-14', gacha: '2026-12-20', bugun: '2026-12-22', oqi, majburiy: true });
    expect(c.manba).toBe('kesh_iz_mos');
    expect(oqi).toHaveBeenCalledTimes(2);
  });
  it('joriy hafta: iz o‘zgarsa qayta hisoblanadi; to‘liq bo‘lmagan yopiq hafta keshdan berilmaydi', async () => {
    const o = xotira(); const kalit = keshKaliti(1, 5, '2026-12-21');
    let m = toliq();
    const oqi = vi.fn(async () => ({ manba: m, grafik: { ok: true as const, kechikmoqda: 0 } }));
    const p = { ombor: o, kalit, dan: '2026-12-21', gacha: '2026-12-27', bugun: '2026-12-22', oqi };
    expect((await haftalikOl(p)).manba).toBe('hisoblandi');
    expect((await haftalikOl(p)).manba).toBe('kesh_iz_mos');
    m = { ...m, material: ok([]) };
    expect((await haftalikOl(p)).manba).toBe('hisoblandi');
    // yopiq, lekin natija to'liq emas (foto o'qilmagan) — manba qayta o'qiladi
    const o2 = xotira(); const k2 = keshKaliti(1, 5, '2026-12-07');
    const oqi2 = vi.fn(async () => ({ manba: manba(), grafik: { ok: true as const, kechikmoqda: 0 } }));
    await haftalikOl({ ombor: o2, kalit: k2, dan: '2026-12-07', gacha: '2026-12-13', bugun: '2026-12-22', oqi: oqi2 });
    await haftalikOl({ ombor: o2, kalit: k2, dan: '2026-12-07', gacha: '2026-12-13', bugun: '2026-12-22', oqi: oqi2 });
    expect(oqi2).toHaveBeenCalledTimes(2);
  });
  it('buzilgan kesh yozuvi e’tiborsiz', () => {
    expect(keshOqi({ getItem: () => '{bad', setItem: () => undefined }, 'x')).toBeNull();
    expect(keshOqi({ getItem: () => JSON.stringify({ v: 2 }), setItem: () => undefined }, 'x')).toBeNull();
  });
});
