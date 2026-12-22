import { describe, expect, it } from 'vitest';
import { tarmoqHisobla, tsiklTop, type Boglanish, type BogTuri, type TarmoqIsh } from './tarmoq';
import { Kalendar, doimiyBayramlar, haftaKuni, kunRaqami, sanami } from './kalendar';

const fs = (oldingi: string, keyingi: string, lag = 0): Boglanish => ({ oldingi, keyingi, tur: 'FS', lag });
const ok = (r: ReturnType<typeof tarmoqHisobla>) => { if (!r.ok) throw new Error(JSON.stringify(r)); return r; };

describe('ish kalendari (faqat kalendar sanasi, Asia/Tashkent sanasi chaqiruvchidan)', () => {
  it('hafta kuni: 2026-12-20 yakshanba, 2026-12-19 shanba', () => {
    expect(haftaKuni(kunRaqami('2026-12-20'))).toBe(0);
    expect(haftaKuni(kunRaqami('2026-12-19'))).toBe(6);
  });
  it('6 kunlik hafta: yakshanba o\'tkaziladi', () => {
    const k = new Kalendar('2026-12-14', { hafta: 6, bayramlar: [] });
    expect([0, 5, 6].map((i) => k.kun(i))).toEqual(['2026-12-14', '2026-12-19', '2026-12-21']);
    expect(k.otganIshKunlari('2026-12-22')).toBe(8);
    expect(k.otganIshKunlari('2026-12-13')).toBe(0);
    expect(k.farq('2026-12-19', '2026-12-22')).toBe(2);
    expect(k.farq('2026-12-22', '2026-12-19')).toBe(-2);
  });
  it('5 kunlik hafta: shanba ham dam', () => {
    const k = new Kalendar('2026-12-14', { hafta: 5, bayramlar: [] });
    expect(k.kun(5)).toBe('2026-12-21');
  });
  it('bayram o\'tkaziladi; boshlanish dam kuniga tushsa keyingi ish kuni', () => {
    const k = new Kalendar('2026-12-28', { hafta: 6, bayramlar: ['2027-01-01'] });
    expect(k.kun(3)).toBe('2026-12-31');
    expect(k.kun(4)).toBe('2027-01-02');
    expect(k.kun(5)).toBe('2027-01-04');
    expect(new Kalendar('2026-12-20').kun(0)).toBe('2026-12-21');
  });
  it('sana tekshiruvi: mavjud bo\'lmagan sana rad', () => {
    expect(sanami('2026-02-30')).toBe(false);
    expect(sanami('2026-12-22')).toBe(true);
    expect(sanami('2026-12-22T00:00')).toBe(false);
    expect(doimiyBayramlar(2027)).toContain('2027-03-21');
  });
  it('indeks ↔ sana o\'zaro teskari (har ish kuni uchun)', () => {
    const k = new Kalendar('2026-12-01', { hafta: 6, bayramlar: doimiyBayramlar(2027) });
    for (let i = 0; i < 400; i += 1) expect(k.indeksGacha(k.kunN(i))).toBe(i);
  });
});

describe('CPM: darslikdagi tarmoq (qo\'lda hisoblangan javob)', () => {
  // A2; B3; C4 (A dan keyin); D2 (A, B dan keyin); E3 (C, D dan keyin); F1 (B dan keyin).
  // Qo'lda: ES/EF — A 0/2, B 0/3, C 2/6, D 3/5, E 6/9, F 3/4; T=9. LS — A0 B1 C2 D4 E6 F8. Zaxira A0 B1 C0 D1 E0 F5. Kritik: A–C–E.
  const ishlar: TarmoqIsh[] = [{ id: 'A', d: 2 }, { id: 'B', d: 3 }, { id: 'C', d: 4 }, { id: 'D', d: 2 }, { id: 'E', d: 3 }, { id: 'F', d: 1 }];
  const bog = [fs('A', 'C'), fs('A', 'D'), fs('B', 'D'), fs('C', 'E'), fs('D', 'E'), fs('B', 'F')];
  const r = ok(tarmoqHisobla(ishlar, bog));
  it('erta/kech sanalar, zaxira, davomiylik', () => {
    const jad = Object.fromEntries([...r.vaqt].map(([id, v]) => [id, [v.es, v.ef, v.ls, v.lf, v.zaxira]]));
    expect(jad).toEqual({ A: [0, 2, 0, 2, 0], B: [0, 3, 1, 4, 1], C: [2, 6, 2, 6, 0], D: [3, 5, 4, 6, 1], E: [6, 9, 6, 9, 0], F: [3, 4, 8, 9, 5] });
    expect(r.davomiylik).toBe(9);
  });
  it('kritik yo\'l A–C–E, uzunligi = davomiylik', () => {
    expect(r.kritikZanjir).toEqual(['A', 'C', 'E']);
    expect([...r.vaqt].filter(([, v]) => v.kritik).map(([id]) => id)).toEqual(['A', 'C', 'E']);
    expect(r.vaqt.get('D')!.haydovchi).toBe('B');
  });
});

describe('CPM: SS / FF va manfiy lag (qo\'lda hisoblangan)', () => {
  // A4; B6 SS(A)+2; C3 FF(B)+1; D2 FS(A)−1.
  // Qo'lda: A 0/4, B 2/8, C 6/9 (EF ≥ 8+1), D 3/5; T=9. LF: C9 D9, B=min(9, 9−1)=8, A=min(9, LS_B−2+4=4, LS_D+1=8)=4.
  const r = ok(tarmoqHisobla([{ id: 'A', d: 4 }, { id: 'B', d: 6 }, { id: 'C', d: 3 }, { id: 'D', d: 2 }],
    [{ oldingi: 'A', keyingi: 'B', tur: 'SS', lag: 2 }, { oldingi: 'B', keyingi: 'C', tur: 'FF', lag: 1 }, { oldingi: 'A', keyingi: 'D', tur: 'FS', lag: -1 }]));
  it('sanalar va zaxira', () => {
    const jad = Object.fromEntries([...r.vaqt].map(([id, v]) => [id, [v.es, v.ef, v.ls, v.lf, v.zaxira]]));
    expect(jad).toEqual({ A: [0, 4, 0, 4, 0], B: [2, 8, 2, 8, 0], C: [6, 9, 6, 9, 0], D: [3, 5, 7, 9, 4] });
    expect(r.kritikZanjir).toEqual(['A', 'B', 'C']);
  });
  it('FF da ES manfiy bo\'lmaydi (loyiha boshi), «shu kundan oldin emas» sanasi hurmat qilinadi', () => {
    const x = ok(tarmoqHisobla([{ id: 'A', d: 2 }, { id: 'B', d: 10 }, { id: 'C', d: 1, engErta: 5 }], [{ oldingi: 'A', keyingi: 'B', tur: 'FF', lag: 0 }]));
    expect(x.vaqt.get('B')!.es).toBe(0);
    expect(x.vaqt.get('C')!.es).toBe(5);
    expect(x.vaqt.get('A')!.zaxira).toBe(8);
  });
  it('nol davomiylik (bosqich nuqtasi)', () => {
    const x = ok(tarmoqHisobla([{ id: 'A', d: 3 }, { id: 'M', d: 0 }], [fs('A', 'M')]));
    expect([x.vaqt.get('M')!.es, x.vaqt.get('M')!.ef, x.davomiylik]).toEqual([3, 3, 3]);
  });
});

describe('xatolar va noma\'lum', () => {
  it('tsikl aniq ko\'rsatiladi', () => {
    const r = tarmoqHisobla([{ id: 'A', d: 1 }, { id: 'B', d: 1 }, { id: 'C', d: 1 }, { id: 'D', d: 1 }], [fs('D', 'A'), fs('A', 'B'), fs('B', 'C'), fs('C', 'A')]);
    expect(r.ok).toBe(false);
    if (!r.ok && r.xato === 'TSIKL') {
      expect(r.tsikl[0]).toBe(r.tsikl[r.tsikl.length - 1]);
      expect(new Set(r.tsikl)).toEqual(new Set(['A', 'B', 'C']));
    } else throw new Error('tsikl kutilgan');
    expect(tsiklTop(['A', 'B'], [fs('A', 'B')])).toBeNull();
  });
  it('o\'ziga bog\'liqlik, yo\'q ish, butun bo\'lmagan davomiylik rad', () => {
    expect(tarmoqHisobla([{ id: 'A', d: 1 }], [fs('A', 'A')])).toMatchObject({ ok: false, xato: 'NOTOGRI_BOG', sabab: 'ozi_ozi' });
    expect(tarmoqHisobla([{ id: 'A', d: 1 }], [fs('A', 'Z')])).toMatchObject({ ok: false, xato: 'NOTOGRI_BOG', sabab: 'ish_yoq' });
    expect(tarmoqHisobla([{ id: 'A', d: 1.5 }], [])).toMatchObject({ ok: false, xato: 'NOTOGRI_ISH' });
    expect(tarmoqHisobla([{ id: 'A', d: 1 }, { id: 'A', d: 2 }], [])).toMatchObject({ ok: false, xato: 'NOTOGRI_ISH' });
  });
  it('noma\'lum davomiylik 0 deb olinmaydi: keyingilari ham noma\'lum, loyiha tugashi null', () => {
    const r = ok(tarmoqHisobla([{ id: 'A', d: 2 }, { id: 'B', d: null }, { id: 'C', d: 1 }, { id: 'D', d: 3 }], [fs('A', 'B'), fs('B', 'C')]));
    expect(r.vaqt.get('B')!.nomalumSabab).toEqual({ tur: 'davomiylik' });
    expect(r.vaqt.get('C')!.nomalumSabab).toEqual({ tur: 'oldingi', id: 'B' });
    expect(r.vaqt.get('C')!.es).toBeNull();
    expect([r.davomiylik, r.malumTugash, r.nomalumSoni, r.kritikZanjir]).toEqual([null, 3, 2, null]);
    expect(r.vaqt.get('A')!.zaxira).toBeNull();
  });
  it('bo\'sh tarmoq', () => {
    expect(ok(tarmoqHisobla([], [])).davomiylik).toBeNull();
  });
});

describe('xossalar (tasodifiy izchil tarmoqlar, urug\' bilan)', () => {
  function prng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }; }
  function tarmoq(seed: number, faqatFS: boolean) {
    const r = prng(seed); const n = 2 + Math.floor(r() * 25);
    const ishlar: TarmoqIsh[] = Array.from({ length: n }, (_, i) => ({ id: 'T' + i, d: Math.floor(r() * 11), engErta: r() < 0.1 ? Math.floor(r() * 8) : null }));
    const bog: Boglanish[] = [];
    for (let j = 1; j < n; j += 1) for (let i = 0; i < j; i += 1) if (r() < 0.2) {
      const tur: BogTuri = faqatFS ? 'FS' : (['FS', 'SS', 'FF'] as const)[Math.floor(r() * 3)];
      bog.push({ oldingi: 'T' + i, keyingi: 'T' + j, tur, lag: faqatFS ? Math.floor(r() * 3) : Math.floor(r() * 6) - 2 });
    }
    return { ishlar, bog };
  }
  const tekshirChegaralar = (ishlar: TarmoqIsh[], bog: Boglanish[], s: (id: string) => number) => {
    const d = new Map(ishlar.map((i) => [i.id, i.d!]));
    for (const b of bog) {
      const o = b.oldingi; const k = b.keyingi;
      if (b.tur === 'FS') expect(s(k)).toBeGreaterThanOrEqual(s(o) + d.get(o)! + b.lag);
      if (b.tur === 'SS') expect(s(k)).toBeGreaterThanOrEqual(s(o) + b.lag);
      if (b.tur === 'FF') expect(s(k) + d.get(k)!).toBeGreaterThanOrEqual(s(o) + d.get(o)! + b.lag);
    }
  };
  it('zaxira ≥ 0; erta va kech jadval ikkalasi ham hamma bog\'liqlikni bajaradi; LF ≤ T', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const { ishlar, bog } = tarmoq(seed, false);
      const r = ok(tarmoqHisobla(ishlar, bog));
      for (const v of r.vaqt.values()) { expect(v.zaxira!).toBeGreaterThanOrEqual(0); expect(v.lf!).toBeLessThanOrEqual(r.davomiylik!); }
      tekshirChegaralar(ishlar, bog, (id) => r.vaqt.get(id)!.es!);
      tekshirChegaralar(ishlar, bog, (id) => r.vaqt.get(id)!.ls!);
      expect(Math.max(...[...r.vaqt.values()].map((v) => v.ef!))).toBe(r.davomiylik);
    }
  });
  it('FS tarmog\'ida kritik zanjir uzunligi (d + lag + boshlanish) = loyiha davomiyligi', () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const { ishlar, bog } = tarmoq(seed, true);
      const r = ok(tarmoqHisobla(ishlar, bog));
      const z = r.kritikZanjir!;
      const d = new Map(ishlar.map((i) => [i.id, i.d!]));
      let uz = r.vaqt.get(z[0])!.es!; // birinchi ish boshi (0 yoki «shu kundan oldin emas»)
      z.forEach((id, k) => { uz += d.get(id)!; if (k > 0) uz += bog.find((b) => b.oldingi === z[k - 1] && b.keyingi === id)!.lag; });
      expect(uz).toBe(r.davomiylik);
      for (const id of z) expect(r.vaqt.get(id)!.zaxira).toBe(0);
    }
  });
});
