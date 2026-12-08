import { describe, expect, it } from 'vitest';
import { aralashRoyxat, boshChiplari, boshObyekti, kutilganObyektBoyicha, nisbiVaqt, obyektKaliti, chatKaliti, type BoshObyekt } from './bosh';

const ob = (id: number, nom: string, vaqt: number, o: Partial<BoshObyekt> = {}): BoshObyekt => ({ id, nom, loyihaId: null, vaqt, holat: { kod: 'qator', son: 3 }, kutilmoqda: 0, ...o });
const chat = (id: string, nom: string, vaqt: number) => ({ id, nom, vaqt });
const OPT = { chip: 'hammasi' as const, qidiruv: '', pinlar: [] as string[] };

describe('Bosh ro‘yxati: obyektlar va suhbatlar bitta ro‘yxatda, faollik bo‘yicha', () => {
  it('alifbo emas, oxirgi faollik bo‘yicha (yangisi tepada), obyekt va chat aralash', () => {
    const r = aralashRoyxat([chat('a', 'Elyor', 300), chat('b', 'Zafar', 100)], [ob(1, 'Anor residence', 200), ob(2, 'Aqua', 400)], OPT);
    expect(r.map((x) => x.kalit)).toEqual([obyektKaliti(2), chatKaliti('a'), obyektKaliti(1), chatKaliti('b')]);
  });

  it('qadalganlar tepada, ular orasida ham faollik bo‘yicha', () => {
    const r = aralashRoyxat([chat('a', 'Elyor', 300)], [ob(1, 'Anor', 200), ob(2, 'Aqua', 400)], { ...OPT, pinlar: [obyektKaliti(1), chatKaliti('a')] });
    expect(r.map((x) => x.kalit)).toEqual([chatKaliti('a'), obyektKaliti(1), obyektKaliti(2)]);
  });

  it('SINOV obyektlar yashirin (sinovFiltr qoidasi), superadmin tugmasi bilan ko‘rinadi', () => {
    const o = [ob(1, 'Anor', 1), ob(2, 'SINOV obyekt — test', 9), ob(3, 'Test bog‘', 5)];
    expect(aralashRoyxat([], o, OPT).map((x) => x.kalit)).toEqual([obyektKaliti(1)]);
    expect(aralashRoyxat([], o, { ...OPT, sinovKorsat: true })).toHaveLength(3);
  });

  it('vaqti noma‘lum obyekt oxirida, teng bo‘lsa nom bo‘yicha', () => {
    const r = aralashRoyxat([], [ob(1, 'B', 0), ob(2, 'A', 0), ob(3, 'C', 50)], OPT);
    expect(r.map((x) => x.kalit)).toEqual([obyektKaliti(3), obyektKaliti(2), obyektKaliti(1)]);
  });

  it('chip va qidiruv: Obyektlar faqat obyektlar, Odamlar faqat suhbatlar, qidiruv obyekt nomi bo‘yicha', () => {
    const c = [chat('a', 'Elyor', 5)]; const o = [ob(1, 'Anor', 1), ob(2, 'Aqua', 2)];
    expect(aralashRoyxat(c, o, { ...OPT, chip: 'obyektlar' }).every((x) => x.tur === 'obyekt')).toBe(true);
    expect(aralashRoyxat(c, o, { ...OPT, chip: 'odamlar' }).every((x) => x.tur === 'chat')).toBe(true);
    expect(aralashRoyxat([], o, { ...OPT, qidiruv: 'ano' }).map((x) => x.kalit)).toEqual([obyektKaliti(1)]);
  });

  it('chip faqat ichida narsa bo‘lsa chiqadi', () => {
    const chiplar = [{ kod: 'hammasi' as const, nom: 'Hammasi' }, { kod: 'obyektlar' as const, nom: 'Obyektlar' }, { kod: 'odamlar' as const, nom: 'Odamlar' }];
    expect(boshChiplari(chiplar, 2, 0).map((c) => c.kod)).toEqual(['hammasi', 'obyektlar']);
    expect(boshChiplari(chiplar, 0, 0)).toEqual([]);
  });
});

describe('Obyekt qatori holati', () => {
  it('narxsiz > qator soni > yuklanmagan; vaqt ISO dan; kutilmoqda soni', () => {
    const kut = kutilganObyektBoyicha([{ obyekt_id: 1 }, { obyekt_id: 1 }, { obyekt_id: null }]);
    const a = boshObyekti({ id: 1, nom: 'A', loyiha_id: 4, yangilandi: '2026-12-08T10:00:00Z', narxsiz: 9, qator_soni: 100 }, kut);
    expect(a.holat).toEqual({ kod: 'narxsiz', son: 9 });
    expect(a.kutilmoqda).toBe(2);
    expect(a.vaqt).toBe(Date.parse('2026-12-08T10:00:00Z'));
    expect(boshObyekti({ id: 2, nom: 'B', loyiha_id: null, yangilandi: null, narxsiz: 0, qator_soni: 5 }).holat).toEqual({ kod: 'qator', son: 5 });
    expect(boshObyekti({ id: 3, nom: 'C', loyiha_id: null, yangilandi: null, narxsiz: null, qator_soni: null })).toMatchObject({ holat: { kod: 'bosh' }, vaqt: 0 });
  });

  it('nisbiVaqt: bugun, kecha, N kun, noma‘lum', () => {
    const h = new Date(2026, 11, 8, 15).getTime();
    expect(nisbiVaqt(new Date(2026, 11, 8, 1).getTime(), h).kod).toBe('bugun');
    expect(nisbiVaqt(new Date(2026, 11, 7, 23).getTime(), h).kod).toBe('kecha');
    expect(nisbiVaqt(new Date(2026, 11, 3, 9).getTime(), h)).toEqual({ kod: 'kun', n: 5 });
    expect(nisbiVaqt(0, h).kod).toBe('bosh');
  });
});
