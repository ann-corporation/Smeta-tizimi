import { afterEach, describe, expect, it, vi } from 'vitest';
import { darvozaTekshir, ishchiMenTekshir } from '../../api/t2-darvoza';
import { xotiraOmbor } from '../usta/navbat';
import { birlashtir, ishchiEslatmalari, kunXulosasi, obyektXulosasi, oyKunlari, soat, tasmaOrni, vazifalar } from './mantiq';
import { bittasiniYubor, darvozaYubor, MAX_URINISH, yangiNavbatYozuvi } from './navbat';
import type { DarvozaHolat } from './tur';

const t = (k: string, p?: Record<string, string | number>) => k.replace(/\{(\w+)\}/g, (_, n) => String(p?.[n] ?? ''));
const yuk = { manba_tur: 'yuk', manba_id: 5, tur: 'mashina', nom: 'Sement', qayerdan: 'Zavod', raqam: '85000AAA', yolda: true, sana: null, keldi_soni: 0 };
const xom = (ust: object = {}) => ({
  ok: true, huquq: { yoz: true, ruxsat: false, biriktir: false, kor: true }, kun: '2026-12-23', bugun: '2026-12-23', obyekt: { id: 7, nom: 'Sinov bino', loyiha: 'Sinov', shartnoma: null },
  kutilayotgan: [yuk], chiqish: [{ manba_tur: 'ruxsat', manba_id: 3, nom: '20 qop', kim: null, raqam: null, amal_gacha: null, bergan: 'A' }], ichkarida: [], sanoq: { tabel: null, soni: null, vaqt: null }, aylanmalar: [], yozuvlar: [], qorovullar: null, ...ust,
});
const holat = (ust: object = {}): DarvozaHolat => { const r = darvozaTekshir(xom(ust)); if (r?.t !== 'obyekt') throw new Error('shakl'); return r.holat; };
const KUNDUZ = Date.parse('2026-12-23T07:00:00Z'); /* 12:00 Toshkent */ const TUN = Date.parse('2026-12-23T19:00:00Z'); /* 00:00 */
const navbat = (yozuv: Parameters<typeof yangiNavbatYozuvi>[0]['yozuv'], n = 0) => yangiNavbatYozuvi({ kompaniyaId: 1, obyektId: 7, aktorId: 9, yozuv, hozir: KUNDUZ + n });

describe('server javobi tekshiruvi', () => {
  it('ro‘yxat o‘rnida boshqa narsa — null (oq ekran emas)', () => {
    expect(darvozaTekshir({ ok: true })).toBeNull();
    expect(darvozaTekshir(xom({ yozuvlar: null }))).toBeNull();
    expect(darvozaTekshir({ ok: true, huquq: {}, obyektlar: {} })).toBeNull();
    expect(ishchiMenTekshir({ ok: true })).toBeNull();
  });
  it('noma‘lum son null bo‘lib qoladi, 0 emas', () => expect(holat().sanoq).toEqual({ tabel: null, soni: null, vaqt: null }));
});

describe('telefondagi yozuvlar server holatiga qo‘shiladi', () => {
  it('kirgan mashina darhol ichkarida, chiqsa yo‘qoladi; kutilgan yuk «keldi» bo‘ladi', () => {
    const k = navbat({ tur: 'mashina_kirdi', raqam: '85000AAA', manba_tur: 'yuk', manba_id: 5 });
    const h = birlashtir(holat(), [k]);
    expect(h.ichkarida.map((i) => i.raqam)).toEqual(['85000AAA']);
    expect(h.kutilayotgan[0].keldiSoni).toBe(1);
    expect(h.yozuvlar[0].telefonda).toBe(true);
    expect(birlashtir(holat(), [k, navbat({ tur: 'mashina_chiqdi', bog_operation_id: k.id }, 1)]).ichkarida).toEqual([]);
  });
  it('boshqa obyekt, rad etilgan va serverda bor yozuv qo‘shilmaydi', () => {
    const a = { ...navbat({ tur: 'aylanma' }), obyektId: 8 }; const b = { ...navbat({ tur: 'aylanma' }), xato: 'X' };
    expect(birlashtir(holat(), [a, b]).yozuvlar).toEqual([]);
  });
  it('ishlatilgan propusk ro‘yxatdan chiqadi, tuzatilgan yozuv sababini ko‘rsatadi', () => {
    expect(birlashtir(holat(), [navbat({ tur: 'material_chiqdi', manba_tur: 'ruxsat', manba_id: 3 })]).chiqish).toEqual([]);
    const k = navbat({ tur: 'mehmon_kirdi', ism: 'Sinov' });
    const h = birlashtir(holat(), [k, navbat({ tur: 'tuzatish', bog_operation_id: k.id, matn: 'adashdim' }, 1)]);
    expect(h.ichkarida).toEqual([]); expect(h.yozuvlar.find((y) => y.operationId === k.id)?.tuzatildi).toBe('adashdim');
  });
});

describe('Sizdan kutilmoqda', () => {
  it('kunduzi: yo‘ldagi yuk birinchi, keyin propusk va odam sanog‘i; aylanish so‘ralmaydi', () => {
    expect(vazifalar(holat(), KUNDUZ, t).map((v) => v.kod)).toEqual(['yuk', 'material', 'sanoq']);
  });
  it('tunda: 2 soatdan beri aylanilmagan bo‘lsa birinchi vazifa — aylanish; endigina aylanilgan bo‘lsa yo‘q', () => {
    expect(vazifalar(holat(), TUN, t)[0].kod).toBe('aylanma');
    expect(vazifalar(holat({ aylanmalar: ['2026-12-23T18:30:00Z'] }), TUN, t).some((v) => v.kod === 'aylanma')).toBe(false);
  });
  it('sanoq kiritilgan bo‘lsa qayta so‘ralmaydi', () => expect(vazifalar(holat({ sanoq: { soni: 0, tabel: 4, vaqt: null } }), KUNDUZ, t).some((v) => v.kod === 'sanoq')).toBe(false));
});

describe('rahbar xulosasi', () => {
  const y = (tur: string, u: object = {}) => ({ id: 1, operation_id: 'a', tur, vaqt: '2026-12-23T03:00:00Z', matn: 'armatura', meniki: false, foto: false, ...u });
  it('xavf birinchi aytiladi, tuzatilgani esa hisobga kirmaydi', () => {
    expect(kunXulosasi(holat({ yozuvlar: [y('material_toxtatildi')] }), t)).toEqual({ ogir: true, matn: 'Propusksiz material to‘xtatildi: armatura' });
    expect(kunXulosasi(holat({ yozuvlar: [y('hodisa', { tuzatildi: 'xato' })] }), t).ogir).toBe(false);
  });
  it('sanoq tabeldan kam bo‘lsa ogohlantiradi; tabel noma‘lum bo‘lsa — yo‘q', () => {
    expect(kunXulosasi(holat({ sanoq: { soni: 10, tabel: 12 } }), t).ogir).toBe(true);
    expect(kunXulosasi(holat({ sanoq: { soni: 10, tabel: null }, yozuvlar: [y('aylanma')] }), t).ogir).toBe(false);
  });
  it('obyekt qatori', () => expect(obyektXulosasi({ id: 1, nom: 'A', loyiha: null, xavf: 2, ichkarida: 0, oxirgi: null, qorovulSoni: 0 }, t).ogir).toBe(true));
  it('vaqt — Toshkent', () => { expect(soat('2026-12-23T19:05:00Z')).toBe('00:05'); expect(tasmaOrni('2026-12-23T07:00:00Z')).toBe(50); });
});

describe('ishchi', () => {
  const m = ishchiMenTekshir({ ok: true, bugun: '2026-12-05', ism: 'Sinov Ishchi', obyektlar: [], tabel: { '1': 'K', '2': 'N' }, davomat: [{ kun: 3, soat: 8, sabab: null }], instruktaj: { sana: '2026-06-01', tur: 'takroriy', keyingi: '2026-12-01' }, siz: [{ kod: 'kaska', nom: 'Kaska', berildi: null, keyingi: '2026-12-20' }], guvohnomalar: [] })!;
  it('tabel ustun, keyin dala hisoboti; bo‘sh kun — noma‘lum', () => { const k = oyKunlari(m); expect(k).toHaveLength(31); expect(k.slice(0, 6).map((x) => x.holat)).toEqual(['keldi', 'kelmadi', 'keldi', 'nomalum', 'nomalum', 'kelajak']); });
  it('muddati o‘tgani birinchi', () => expect(ishchiEslatmalari(m, (x) => x, t).map((e) => e.ogir)).toEqual([true, false]));
});

describe('yuborish', () => {
  afterEach(() => vi.unstubAllGlobals());
  const javob = (b: object, status = 200) => vi.fn(async () => Response.json(b, { status }));
  it('faqat o‘zining yozuvini yuboradi, boshqaniki telefonda qoladi', async () => {
    const f = javob({ ok: true, natija: { ok: true, id: 1 } }); vi.stubGlobal('fetch', f);
    const o = xotiraOmbor(); await o.qosh(navbat({ tur: 'aylanma' })); await o.qosh({ ...navbat({ tur: 'aylanma' }, 1), payload: { tur: 'aylanma', aktorId: 10 } });
    expect((await darvozaYubor(o, 9)).yuborildi).toBe(1);
    expect(f).toHaveBeenCalledTimes(1); expect(await o.hammasi()).toHaveLength(1);
    const tana = JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(tana.data.aktorId).toBeUndefined(); expect(tana.obyekt_id).toBe(7);
  });
  it('server yangilanmagan va aloqa yo‘q — navbatda qoladi; propusk rad — odamga ko‘rsatiladi; doimiy server xatosi navbatni ushlab turmaydi', async () => {
    const y = navbat({ tur: 'material_chiqdi' });
    vi.stubGlobal('fetch', javob({ ok: false, code: 'SERVER_YANGILANMAGAN' }, 503)); expect(await bittasiniYubor(y)).toMatchObject({ ok: false, qayta: true });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('x'); })); expect(await bittasiniYubor(y)).toMatchObject({ qayta: true });
    vi.stubGlobal('fetch', javob({ ok: true, natija: { ok: false, code: 'PROPUSK_BEKOR' } })); expect(await bittasiniYubor(y)).toMatchObject({ qayta: false, xato: 'PROPUSK_BEKOR' });
    vi.stubGlobal('fetch', javob({ ok: false, code: 'SERVER_XATO' }, 500)); expect(await bittasiniYubor(y)).toMatchObject({ qayta: true });
    expect(await bittasiniYubor({ ...y, urinish: MAX_URINISH })).toMatchObject({ qayta: false });
  });
});
