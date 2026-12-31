import { afterEach, describe, expect, it, vi } from 'vitest';
import { darvozaTekshir, ishchiMenTekshir, kirganlarTekshir } from '../../api/t2-darvoza';
import { xotiraOmbor } from '../usta/navbat';
import { aylanmaDavomi, aylanmaJumlasi, aylanmaVaqtimi, birlashtir, ishchiEslatmalari, kunniYangila, kunXulosasi, obyektXulosasi, oyKunlari, raqamTozala, soat, SUKUT_AYLANMA, tasmaOrni, vazifalar } from './mantiq';
import { bittasiniYubor, darvozaYubor, MAX_URINISH, yangiNavbatYozuvi } from './navbat';
import { tezRaqamlar } from '../../admin/darvoza/raqamlar';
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

describe('aylanish sozlamasi', () => {
  const at = (hhmm: string, kun = '2026-12-23') => Date.parse(`${kun}T${hhmm}:00+05:00`);
  const s = (boshi: number, oxiri: number, oraliq = 120, faol = true) => ({ faol, boshi, oxiri, oraliq });
  const bor = (h: DarvozaHolat, ms: number) => vazifalar(h, ms, t).find((v) => v.kod === 'aylanma');
  it('sukut — avvalgi qoida 20:00-06:00; chegaralar aniq', () => {
    expect(['19:59', '20:00', '00:00', '05:59', '06:00', '12:00'].map((x) => aylanmaVaqtimi(at(x), SUKUT_AYLANMA))).toEqual([false, true, true, true, false, false]);
  });
  it('kunduzgi oyna, yarim tundan o‘tadigan oyna, sutka bo‘yi va o‘chirilgan', () => {
    expect(['07:59', '08:00', '17:59', '18:00', '23:00'].map((x) => aylanmaVaqtimi(at(x), s(480, 1080)))).toEqual([false, true, true, false, false]);
    expect(['22:29', '22:30', '00:10', '04:59', '05:00'].map((x) => aylanmaVaqtimi(at(x), s(1350, 300)))).toEqual([false, true, true, true, false]);
    expect(aylanmaVaqtimi(at('13:00'), s(600, 600))).toBe(true); expect(aylanmaVaqtimi(at('23:00'), s(1200, 360, 120, false))).toBe(false);
    expect([aylanmaDavomi(s(1200, 360)), aylanmaDavomi(s(480, 1080)), aylanmaDavomi(s(600, 600))]).toEqual([600, 600, 1440]);
  });
  it('server bergan sozlama bo‘yicha so‘raladi; buzuq yoki yo‘q sozlama — avvalgi qoida', () => {
    const kunduz = holat({ aylanma: s(480, 1080, 30), aylanmalar: [new Date(at('11:20')).toISOString()] });
    expect(bor(kunduz, at('11:40'))).toBeUndefined(); expect(bor(kunduz, at('11:50'))?.izoh).toBe('Oxirgi aylanish 30 daqiqa oldin'); expect(bor(kunduz, at('22:00'))).toBeUndefined();
    expect(bor(holat({ aylanma: s(480, 1080) }), at('09:00'))?.izoh).toBe('Hali aylanilmagan'); expect(bor(holat({ aylanma: s(1200, 360, 120, false) }), at('23:00'))).toBeUndefined();
    for (const a of [null, { faol: true, boshi: 'x' }, { faol: true, boshi: 1200, oxiri: 360, oraliq: 0 }]) { const h = holat({ aylanma: a }); expect(h.aylanma).toBeNull(); expect(bor(h, at('23:00'))).toBeTruthy(); expect(bor(h, at('12:00'))).toBeUndefined(); }
  });
  it('jumla', () => { expect(aylanmaJumlasi(SUKUT_AYLANMA, t)).toBe('20:00 dan 06:00 gacha, har 2 soatda'); expect(aylanmaJumlasi(s(0, 0, 90), t)).toBe('Sutka bo‘yi, har 90 daqiqada'); });
});

describe('kun almashishi va raqam', () => {
  it('internetsiz yarim tundan o‘tilsa: sanoq qayta so‘raladi, kechagi lenta bugunniki emas, ichkaridagi qoladi', () => {
    const h = holat({ sanoq: { soni: 12, tabel: 14, vaqt: null }, ichkarida: [{ operation_id: 'a', tur: 'mashina_kirdi', raqam: '85A', vaqt: '2026-12-23T18:50:00Z' }], yozuvlar: [{ id: 1, operation_id: 'a', tur: 'mashina_kirdi', vaqt: '2026-12-23T18:50:00Z', meniki: true, foto: false }] });
    expect(kunniYangila(h, Date.parse('2026-12-23T18:59:00Z'))).toBe(h);
    const y = kunniYangila(h, Date.parse('2026-12-24T04:00:00Z')); expect([y.kun, y.sanoq.soni, y.yozuvlar.length, y.ichkarida.length]).toEqual(['2026-12-24', null, 0, 1]);
    expect(vazifalar(y, Date.parse('2026-12-24T04:00:00Z'), t).some((v) => v.kod === 'sanoq')).toBe(true);
    expect(kunniYangila({ ...h, kun: '2026-12-20' }, Date.parse('2026-12-24T04:00:00Z')).kun).toBe('2026-12-20');
  });
  it('kecha yozilib hali ketmagan sanoq bugungi sanoq bo‘lib ko‘rinmaydi', () => {
    const kecha = { ...navbat({ tur: 'ishchi_sanoq', soni: 9 }), payload: { tur: 'ishchi_sanoq', soni: 9, aktorId: 9, vaqt: '2026-12-22T18:59:00Z' } };
    expect(birlashtir(holat(), [kecha]).sanoq.soni).toBeNull(); expect(birlashtir(holat(), [navbat({ tur: 'ishchi_sanoq', soni: 9 })]).sanoq.soni).toBe(9);
  });
  it('kirgani telefonga yozilgan reys qayta so‘ralmaydi', () => expect(vazifalar(birlashtir(holat(), [navbat({ tur: 'mashina_kirdi', manba_tur: 'yuk', manba_id: 5 })]), KUNDUZ, t).some((v) => v.kod === 'yuk')).toBe(false));
  it('tez tugmalar: bir mashinaning ikki xil yozuvi bitta tugma', () => {
    const y = (raqam: string) => ({ id: 1, operationId: raqam, tur: 'mashina_kirdi' as const, vaqt: '', yaratildi: null, raqam, ism: null, soni: null, matn: null, manbaTur: null, foto: false, kim: null, meniki: true, bogOperationId: null, tuzatildi: null });
    expect(tezRaqamlar(987654, [y('85A1'), y('85 А 1'), y('90B2')])).toHaveLength(2);
  });
  it('kirill va lotin raqam bitta; navbatga lotinda yoziladi', () => {
    expect(['01 А 123 ВС', '01a123bc', '01-A-123-BC'].map(raqamTozala)).toEqual(['01A123BC', '01A123BC', '01A123BC']); expect(raqamTozala('85Ж77')).toBe('85Ж77'); expect(raqamTozala(null)).toBe('');
    expect(navbat({ tur: 'mashina_kirdi', raqam: '01 а 123 вс' }).payload.raqam).toBe('01A123BC');
  });
});

describe('darvozadan kirganlar javobi', () => {
  const k = { id: 1, operation_id: 'a', obyekt_id: 7, obyekt: 'M', vaqt: '2026-12-23T03:00:00Z', raqam: null, holat: 'kutmoqda', chiqdi: null, qabul_soni: 0, keyingi_op: 'x', qatorlar: [{ nom: 'Qum', birlik: null, miqdor: null }] };
  it('noma‘lum miqdor null; tushunarsiz holat yoki shakl — null (xato), bo‘sh ro‘yxat emas', () => {
    expect(kirganlarTekshir({ kirganlar: [k] })?.[0].qatorlar[0].miqdor).toBeNull();
    expect(kirganlarTekshir({ kirganlar: [{ ...k, holat: 'boshqa' }] })).toBeNull(); expect(kirganlarTekshir({})).toBeNull();
  });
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
  it('internet uzilib tursa yozuv hech qachon «qabul qilinmadi» bo‘lmaydi; server xatosida chegara ishlaydi', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('x'); }));
    const o = xotiraOmbor(); await o.qosh(navbat({ tur: 'aylanma' }));
    for (let i = 0; i < 40; i++) await darvozaYubor(o, 9);
    expect((await o.hammasi())[0]).toMatchObject({ xato: null, urinish: 0 });
    vi.stubGlobal('fetch', javob({ ok: false, code: 'HTTP_503' }, 503)); for (let i = 0; i < 40; i++) await darvozaYubor(o, 9);
    expect((await o.hammasi())[0].xato).toBe('HTTP_503');
  });
  it('xavf navbatda birinchi ketadi; telefon vaqti har so‘rov bilan boradi', async () => {
    const f = javob({ ok: true, natija: { ok: true, id: 1 } }); vi.stubGlobal('fetch', f);
    const o = xotiraOmbor(); await o.qosh(navbat({ tur: 'mashina_kirdi', raqam: '85A1' })); await o.qosh(navbat({ tur: 'hodisa', matn: 'Yong‘in' }, 5)); await darvozaYubor(o, 9);
    const tana = f.mock.calls.map((c) => JSON.parse((c as unknown as [string, { body: string }])[1].body)); expect(tana.map((x) => x.data.tur)).toEqual(['hodisa', 'mashina_kirdi']);
    expect(Math.abs(Date.parse(tana[0].telefon_vaqt) - Date.now())).toBeLessThan(5000);
  });
});
