import { describe, expect, it, vi, afterEach } from 'vitest';
import { amaldagiFayllar, amaldagiSoni, amaldagiVersiya, arxivFayllar, bandHolati, bandlar, bandlarniYoz, bittaAmaldagi, faylQosh, faylsizHisobot, jamiHisob, masulBoyicha, paketMi, versiyaniAmaldagiQil, yangiBand, yangiPaket, yangiVersiyaChiqar, zanjirKaliti } from './yadro';
import { eksportMatn, eksportTayyor, eksportTuz, eksportXlsx } from './eksport';
import { boshRaqam, joylashniTasdiqla, taklifQil, tokenlar, type KelganFayl } from './qabul';
import { TOMONLAR, type SorovBand, type SorovPaket, type Tomon } from './tur';
import { mahalliyOqi, saqla, yukla, type Server } from './saqlash';
import { paketlarTozala, sorovOl, versiyalarTozala } from '../../api/t2-sorov';

const BUGUN = '2026-12-22';
const SIR = 'SIRLI-ICHKI-9X7Q';
const SIR2 = 'PAKET-ICHKI-4M2K';

const BANDLAR: Array<[string, string, Tomon, string | null]> = [
  ['Shartnoma va qo‘shimcha kelishuvlar', 'shartnoma', 'biz', '2026-12-30'],
  ['Bajarilgan ishlar akti F-2', 'akt f2', 'biz', '2026-12-20'],
  ['Hisob-faktura', 'faktura', 'buxgalteriya', '2026-12-30'],
  ['Ishchi chizmalar', 'chizma', 'loyihachi', null],
  ['Yashirin ishlar dalolatnomasi AOSR', 'aosr', 'biz', null],
  ['Laboratoriya protokollari', 'laboratoriya', 'biz', null],
  ['Ruxsatnoma va litsenziya', 'ruxsat', 'buyurtmachi', null],
  ['To‘lov topshiriqnomalari', 'tolov', 'buxgalteriya', null],
  ['Ish jurnali', 'jurnal', 'biz', null],
];
function paket(): SorovPaket {
  const b = BANDLAR.map(([nom, tur, masul, muddat], i) => ({ ...yangiBand({ id: `b${i + 1}`, tartib: i + 1, nom, tur, masul, muddat }), ichkiIzoh: `${SIR} band ${i + 1}`, tashqiIzoh: i === 0 ? 'Asl nusxa topshiriladi' : '' }));
  return { ...yangiPaket({ id: 'p1', nom: 'Tekshiruv so‘rovi', soragan: 'Nazorat organi', sana: '2026-12-01', muddat: '2026-12-31', bandlar: b }), ichkiIzoh: SIR2 };
}

describe('band holati va faylsiz hisobot', () => {
  it('9 band: hammasi yo‘q -> 9 qator, kechikkani belgilanadi', () => {
    const p = paket();
    const h = faylsizHisobot(p, BUGUN);
    expect(h).toHaveLength(9);
    expect(h.map((x) => x.tartib)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(h.filter((x) => x.kechikkan).map((x) => x.tartib)).toEqual([2]);
    expect(jamiHisob(p, BUGUN)).toEqual({ jami: 9, bor: 0, yoq: 9, masulsiz: 0, kechikkan: 1 });
  });
  it('fayl yoki reestr havolasi bor = «bor»; faqat arxiv (amaldagi yo‘q) = yo‘q emas qolmaydi', () => {
    const p = paket();
    const b1 = faylQosh(bandlar(p)[0], { id: 'f1', nom: 'a.pdf', xesh: 'h1', sana: BUGUN }).band;
    const b2: SorovBand = { ...bandlar(p)[1], bogliq: [{ kalit: 'f2:1', nom: 'F-2', hujjatId: null }] };
    const q = bandlarniYoz(p, [b1, b2, ...bandlar(p).slice(2)], BUGUN);
    expect(bandHolati(bandlar(q)[0])).toBe('bor');
    expect(bandHolati(bandlar(q)[1])).toBe('bor');
    expect(faylsizHisobot(q, BUGUN).map((x) => x.tartib)).toEqual([3, 4, 5, 6, 7, 8, 9]);
  });
  it('kim qarz: mas‘ul bo‘yicha guruhlar (biz 1,2,5,6,9; buxgalteriya 3,8; loyihachi 4; buyurtmachi 7)', () => {
    const g = masulBoyicha(paket());
    expect(g.map((x) => [x.masul, x.bandlar.map((b) => b.tartib)])).toEqual([
      ['biz', [1, 2, 5, 6, 9]], ['buyurtmachi', [7]], ['buxgalteriya', [3, 8]], ['loyihachi', [4]],
    ]);
  });
  it('mas‘ulsiz band alohida guruhda va eksportni to‘xtatadi (mas‘ul majburiy)', () => {
    const p = paket();
    const bs = bandlar(p).map((b, i) => (i === 3 ? { ...b, masul: null } : b));
    const q = bandlarniYoz(p, bs, BUGUN);
    expect(masulBoyicha(q).at(-1)).toMatchObject({ masul: null });
    expect(eksportTayyor(q, BUGUN)).toEqual({ ok: false, sabab: '1 ta bandda mas’ul tomon belgilanmagan' });
    expect(eksportTayyor(p, BUGUN)).toEqual({ ok: true });
  });
});

describe('versiya zanjiri (H-06)', () => {
  it('paket: yangi versiya = bitta amaldagi, eskisi arxivda, hech narsa o‘chmaydi', () => {
    const p = paket();
    const q = yangiVersiyaChiqar(p, '2026-12-10', 'Nazorat organi band qo‘shdi');
    expect(q.versiyalar.map((v) => [v.raqam, v.amaldagi])).toEqual([[1, false], [2, true]]);
    expect(amaldagiSoni(q)).toBe(1);
    expect(amaldagiVersiya(q).raqam).toBe(2);
    expect(q.versiyalar[0].bandlar).toHaveLength(9);
    expect(() => yangiVersiyaChiqar(p, '2026-12-10', '  ')).toThrow('SABAB_KERAK');
  });
  it('buzuq holat (2 ta amaldagi yoki 0 ta) tuzatiladi: aynan bitta', () => {
    const q = yangiVersiyaChiqar(paket(), '2026-12-10', 'x');
    const ikki: SorovPaket = { ...q, versiyalar: q.versiyalar.map((v) => ({ ...v, amaldagi: true })) };
    expect(amaldagiVersiya(ikki).raqam).toBe(2);
    expect(amaldagiSoni(bittaAmaldagi(ikki))).toBe(1);
    const nol: SorovPaket = { ...q, versiyalar: q.versiyalar.map((v) => ({ ...v, amaldagi: false })) };
    expect(amaldagiVersiya(nol).raqam).toBe(2);
    expect(amaldagiSoni(bittaAmaldagi(nol))).toBe(1);
    expect(bittaAmaldagi(nol).versiyalar).toHaveLength(2);
  });
  it('fayl: bir zanjirda faqat bitta amaldagi; takror xesh qo‘shilmaydi; eskisini qaytarish mumkin', () => {
    let b = bandlar(paket())[0];
    const r1 = faylQosh(b, { id: 'f1', nom: 'Shartnoma.pdf', xesh: 'h1', sana: '2026-12-01' });
    expect(r1.holat).toBe('yangi');
    const r2 = faylQosh(r1.band, { id: 'f2', nom: 'Shartnoma_v2.pdf', xesh: 'h2', sana: '2026-12-02' });
    expect(r2.holat).toBe('yangi-versiya');
    const r3 = faylQosh(r2.band, { id: 'f3', nom: 'Shartnoma (3).pdf', xesh: 'h3', sana: '2026-12-03' });
    b = r3.band;
    expect(b.fayllar.map((f) => [f.id, f.versiya, f.amaldagi])).toEqual([['f1', 1, false], ['f2', 2, false], ['f3', 3, true]]);
    expect(faylQosh(b, { id: 'f9', nom: 'boshqa nom.pdf', xesh: 'h2', sana: BUGUN }).holat).toBe('takror');
    expect(arxivFayllar(b)).toHaveLength(2);
    const orqaga = versiyaniAmaldagiQil(b, 'f1');
    expect(amaldagiFayllar(orqaga).map((f) => f.id)).toEqual(['f1']);
    expect(orqaga.fayllar).toHaveLength(3);
  });
  it('zanjir kaliti', () => {
    expect(zanjirKaliti('Shartnoma_v2.PDF')).toBe('shartnoma');
    expect(zanjirKaliti('Shartnoma (3).pdf')).toBe('shartnoma');
    expect(zanjirKaliti('Akt-final-nusxa.xlsx')).toBe('akt');
    expect(zanjirKaliti('1_shartnoma.pdf')).toBe('1 shartnoma');
  });
});

describe('tashqi eksport: ichki izoh 0 (H-05)', () => {
  const tomonlar = [{ tur: 'soragan' as const }, ...TOMONLAR.map((tomon) => ({ tur: 'masul' as const, tomon }))];
  it('hech bir eksportda (so‘ragan tomon va har mas‘ul tomon) ichki izoh matni yo‘q', () => {
    let p = paket();
    // fayl va arxiv bilan: ichki izoh fayl nomiga tushmasligi ham tekshiriladi
    const b0 = faylQosh(faylQosh(bandlar(p)[0], { id: 'f1', nom: 'Shartnoma.pdf', xesh: 'h1', sana: BUGUN }).band, { id: 'f2', nom: 'Shartnoma_v2.pdf', xesh: 'h2', sana: BUGUN }).band;
    p = bandlarniYoz(p, [b0, ...bandlar(p).slice(1)], BUGUN);
    p = yangiVersiyaChiqar(p, '2026-12-12', 'qayta tahrir');
    let korildi = 0;
    for (const k of tomonlar) {
      const e = eksportTuz(p, k);
      const matn = JSON.stringify(e) + eksportMatn(e);
      expect(matn).not.toContain(SIR);
      expect(matn).not.toContain(SIR2);
      expect(matn).not.toMatch(/ichki/i);
      korildi += e.qatorlar.length;
    }
    // nazorat: eksport bo‘sh emas va tashqi izoh chiqadi (aks holda test bo‘sh o‘tardi)
    expect(korildi).toBe(9 + 9);
    expect(eksportMatn(eksportTuz(p, { tur: 'soragan' }))).toContain('Asl nusxa topshiriladi');
  });
  it('qator maydonlari qat‘iy ro‘yxat: yangi ichki maydon avtomatik chiqmaydi', () => {
    const e = eksportTuz(paket(), { tur: 'soragan' });
    expect(Object.keys(e.qatorlar[0]).sort()).toEqual(['fayllar', 'holat', 'izoh', 'masul', 'muddat', 'nom', 'tartib']);
    expect(Object.keys(e).sort()).toEqual(['kimga', 'muddat', 'nom', 'qatorlar', 'sana', 'soragan', 'versiya']);
  });
  it('xlsx bayti hosil bo‘ladi (zip imzosi) va fayl nomi bor', () => {
    const { bytes, faylNomi } = eksportXlsx(eksportTuz(paket(), { tur: 'soragan' }));
    expect(Array.from(bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
    expect(faylNomi.endsWith('.xlsx')).toBe(true);
  });
  it('mas‘ul tomon ro‘yxati: faqat shu tomonning bandlari, arxiv fayl chiqmaydi', () => {
    let p = paket();
    const b0 = faylQosh(faylQosh(bandlar(p)[0], { id: 'f1', nom: 'Eski.pdf', xesh: 'h1', sana: BUGUN }).band, { id: 'f2', nom: 'Eski_v2.pdf', xesh: 'h2', sana: BUGUN }).band;
    p = bandlarniYoz(p, [b0, ...bandlar(p).slice(1)], BUGUN);
    const e = eksportTuz(p, { tur: 'masul', tomon: 'biz' });
    expect(e.qatorlar.map((q) => q.tartib)).toEqual([1, 2, 5, 6, 9]);
    expect(e.qatorlar[0]).toMatchObject({ holat: 'есть', fayllar: ['Eski_v2.pdf'] });
    expect(e.qatorlar[1].holat).toBe('нет');
    expect(eksportTuz(p, { tur: 'masul', tomon: 'boshqa' }).qatorlar).toEqual([]);
  });
});

describe('ommaviy joylash (H-08): 20 fayl bittada', () => {
  const nomlar: Array<[string, string]> = [
    ['1_shartnoma.pdf', 'x01'], ['03 - faktura.pdf', 'x02'], ['akt_f2_noyabr.pdf', 'x03'], ['chizma_arxitektura.pdf', 'x04'], ['AOSR_1-qavat.pdf', 'x05'],
    ['laboratoriya_beton.pdf', 'x06'], ['ruxsatnoma.pdf', 'x07'], ['tolov_topshiriqnomasi.pdf', 'x08'], ['ish_jurnali.pdf', 'x09'], ['random_rasm.jpg', 'x10'],
    ['1_shartnoma_v2.pdf', 'x11'], ['nusxa fayl.pdf', 'x02'], ['Шартнома.pdf', 'x13'], ['xat_akt_chizma.pdf', 'x14'], ['7-ruxsat_yangi.pdf', 'x15'],
    ['99_nimadir.pdf', 'x16'], ['Hisob-faktura_dekabr.pdf', 'x17'], ['fayl_ish_jurnali_2.pdf', 'x18'], ['AOSR_2-qavat.xlsx', 'x19'], ['asl_nom.pdf', 'x20'],
  ];
  const fayllar: KelganFayl[] = nomlar.map(([nom, xesh]) => ({ nom, xesh, hajm: 1000 }));
  const asosBandlar = () => {
    const b = [...bandlar(paket())];
    b[0] = faylQosh(b[0], { id: 'eski', nom: 'shartnoma_asl.pdf', xesh: 'x20', sana: '2026-12-01' }).band;
    return b;
  };
  it('taklif: har fayl uchun hand-computed natija', () => {
    const t = taklifQil(fayllar, asosBandlar());
    expect(t).toHaveLength(20);
    expect(t.map((x) => [x.bandId, x.sabab])).toEqual([
      ['b1', 'raqam'], ['b3', 'raqam'], ['b2', 'nom'], ['b4', 'nom'], ['b5', 'nom'],
      ['b6', 'nom'], ['b7', 'nom'], ['b8', 'nom'], ['b9', 'nom'], [null, 'yoq'],
      ['b1', 'raqam'], [null, 'takror'], ['b1', 'nom'], [null, 'noaniq'], ['b7', 'raqam'],
      [null, 'yoq'], ['b3', 'nom'], ['b9', 'nom'], ['b5', 'nom'], [null, 'takror'],
    ]);
    expect(t[11].takrorJoyi).toBe('#partiya');
    expect(t[19].takrorJoyi).toBe('b1');
  });
  it('foydalanuvchi taklifni tasdiqlaydi: 15 joylandi, 1 yangi versiya, 5 o‘tkazildi; arxiv saqlanadi', () => {
    const bs = asosBandlar();
    const t = taklifQil(fayllar, bs);
    const tanlov = new Map(t.map((x) => [x.indeks, x.bandId] as const));
    const n = joylashniTasdiqla(bs, fayllar, tanlov, BUGUN, (i) => `n${i}`);
    expect(n).toMatchObject({ joylandi: 15, yangiVersiya: 1, takror: 0, otkazildi: 5 });
    const b1 = n.bandlar[0];
    expect(b1.fayllar).toHaveLength(4);
    expect(amaldagiFayllar(b1).map((f) => f.id).sort()).toEqual(['eski', 'n10', 'n12']);
    expect(arxivFayllar(b1).map((f) => f.id)).toEqual(['n0']);
    expect(n.bandlar.filter((b) => bandHolati(b) === 'bor').map((b) => b.tartib)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // asl bandlar o‘zgarmadi (taklif jim qo‘llanmaydi)
    expect(bs[0].fayllar).toHaveLength(1);
  });
  it('tanlovsiz hech narsa yozilmaydi', () => {
    const bs = asosBandlar();
    const n = joylashniTasdiqla(bs, fayllar, new Map(), BUGUN, (i) => `n${i}`);
    expect(n).toMatchObject({ joylandi: 0, otkazildi: 20 });
    expect(n.bandlar).toEqual(bs);
  });
  it('yordamchilar', () => {
    expect(boshRaqam('03 - faktura.pdf')).toBe(3);
    expect(boshRaqam('Band 5 akt.pdf')).toBe(5);
    expect(boshRaqam('AOSR_1.pdf')).toBeNull();
    expect(tokenlar('To‘lov_topshiriqnomasi.pdf')).toEqual(['tolov', 'topsh']);
  });
});

describe('saqlash va server chegarasi', () => {
  afterEach(() => vi.unstubAllGlobals());
  const xotira = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
  const yoq: Server = { ol: async () => ({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }), saqla: async () => ({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }) };

  it('{ ok: true } javobi sahifani yiqitmaydi (paketlar yo‘q = xato, bo‘sh ro‘yxat emas)', async () => {
    expect(() => paketlarTozala({ ok: true })).toThrow('SOROV_JAVOB_BUZUQ');
    expect(() => paketlarTozala(undefined)).toThrow();
    expect(versiyalarTozala({ ok: true })).toEqual({});
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })));
    const r = await sorovOl(1);
    expect(r.ok).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, natija: { ok: true } }), { status: 200 })));
    expect((await sorovOl(1)).ok).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, error: 'Could not find the function public.sorov' }), { status: 200 })));
    expect(await sorovOl(1)).toMatchObject({ ok: false, code: 'FUNKSIYA_YOQ' });
  });
  it('buzuq paketlar filtrlanadi', () => {
    expect(paketlarTozala({ paketlar: [paket(), { id: 1 }, null] })).toHaveLength(1);
    expect(paketMi({ sxema: 'sorov-v1' })).toBe(false);
  });
  it('server yo‘q: brauzer qoralamasi saqlanadi va qayta o‘qiladi', async () => {
    const x = xotira();
    expect(await saqla(7, paket(), { xotira: x, server: yoq })).toBe('brauzer');
    expect(mahalliyOqi(7, x).paketlar).toHaveLength(1);
    const y = await yukla(7, { xotira: x, server: yoq });
    expect(y).toMatchObject({ holat: 'brauzer', sabab: 'FUNKSIYA_YOQ' });
    expect(y.paketlar.map((p) => p.id)).toEqual(['p1']);
  });
  it('server bor: yangiroq server yozuvi ustun, versiya saqlanadi', async () => {
    const x = xotira();
    await saqla(7, paket(), { xotira: x, server: yoq });
    const yangi = { ...paket(), nom: 'Serverdan', yangilandi: '2026-12-15' };
    const srv: Server = { ol: async () => ({ ok: true, natija: { paketlar: [yangi], versiyalar: { p1: 3 } } }), saqla: async (_k, _p, kv) => ({ ok: true, natija: { versiya: kv + 1 } }) };
    const y = await yukla(7, { xotira: x, server: srv });
    expect(y.holat).toBe('server');
    expect(y.paketlar[0].nom).toBe('Serverdan');
    expect(await saqla(7, yangi, { xotira: x, server: srv })).toBe('server');
    expect(mahalliyOqi(7, x).serverVersiya).toEqual({ p1: 4 });
  });
  it('versiya ziddiyati', async () => {
    const srv: Server = { ol: yoq.ol, saqla: async () => ({ ok: false, code: 'VERSIYA', error: 'v' }) };
    expect(await saqla(7, paket(), { xotira: xotira(), server: srv })).toBe('ziddiyat');
  });
});
