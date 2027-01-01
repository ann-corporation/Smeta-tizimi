/** Reestr to'liqligi: aktsiz ishlar, har aktda nima yetishmasligi, varaqlar soni, jurnallar. Sintetik ma'lumot. */
import { describe, expect, it, vi } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { reestrYig, bolimPapkasi, type Manbalar } from './toplam';
import { aktKamchiliklari } from './akt-kamchilik';
import { primechanie, reestrXlsx, toplamZip, varaqlarJami, AKTSIZ_SARLAVHA } from './hujjat';
import { jurnalOylari, jurnalYasovchilar, type JurnalToliq } from './jurnal';
import type { NazoratYozuv } from '../quruvchi/sifat';

const bosh = <T,>() => ({ ok: true as const, q: [] as T[] });
const akt = (id: number, q: Record<string, unknown> = {}) => ({ id, obyekt_id: 7, tur: 'aosr', raqam: String(id), sana: '2026-05-01', ish_nomi: 'Ish ' + id, holat: 'tasdiqlangan', skan_bor: true, qoralama_sabab: null, materiallar: null, versiya: 1, ...q });
const naz = (id: number, q: Partial<NazoratYozuv>): NazoratYozuv => ({ id, tartib: id, harakatId: id, kirimSana: '2026-05-10', nomi: 'Арматура', birligi: 'т', miqdor: 1, yetkazuvchi: null, qatorId: null, yetkazuvchiHujjat: null, yetkazuvchiHujjatSana: null,
  sertifikatTuri: 'sertifikat', sertifikatRaqam: 'S' + id, sertifikatSana: null, sertifikatBergan: null, sertifikatAmalGacha: null, documentId: null, fayl: null, natija: 'qabul', izoh: null, radMiqdor: null, tekshirdi: null, tekshiruvSana: '2026-05-10',
  labNamuna: false, labProtokolId: null, labRaqam: null, labNatija: null, holat: 'faol', yopishSabab: null, ...q });
const M = (q: Record<string, unknown> = {}) => ({ aosr: bosh(), aosrFayl: bosh(), aosrBog: new Map(), lab: bosh(), sxema: bosh(), geodez: bosh(), nazorat: bosh(), chizma: bosh(), remark: bosh(), f2: bosh(), f3: bosh(), foto: bosh(), ruxsat: bosh(), ...q }) as unknown as Manbalar;
const meta = [{ id: 10, ota_id: null, tur: 'bl', nom: 'Бетонирование' }, { id: 20, ota_id: 10, tur: 'mat', nom: 'Арматура' }, { id: 21, ota_id: 10, tur: 'mat', nom: 'Цемент' }];

describe('aktKamchiliklari', () => {
  it('beton akti: sxema, sertifikat, protokol, imzo va hajm; to‘liq akt — bo‘sh; bekor va sinov akti — kamchiliksiz', () => {
    const m = M({
      aosr: { ok: true, q: [akt(1, { ish_nomi: 'Бетонирование фундамента', holat: 'yangi', skan_bor: false }), akt(2, { ish_nomi: 'Гидроизоляция' }), akt(3, { holat: 'bekor' }), akt(4, { tur: 'sinov', ish_nomi: 'Бетонирование' })] },
      aosrBog: new Map([[1, [10, 20, 21]], [2, [30]]]), sxema: { ok: true, q: [{ aosrId: 2, qatorId: null }] }, nazorat: { ok: true, q: [naz(1, { qatorId: 20 })] },
    });
    const r = aktKamchiliklari(m, meta, { qator: new Map(), akt: new Map([[1, { kam: [10], ortiq: [], nomalum: [] }]]) });
    expect(r.get(1)).toEqual([{ kod: 'imzo' }, { kod: 'sxema' }, { kod: 'sertifikat', soni: 1 }, { kod: 'protokol', matn: expect.any(String) }, { kod: 'hajm_kam', soni: 1 }]);
    expect([r.has(2), r.has(3), r.has(4)]).toEqual([false, false, false]);
  });
  it('faqat ish bog‘langan akt: hujjat material qatorida bo‘lsa yo‘q deyilmaydi, hujjatsiz material sanaladi', () => {
    const m = M({ aosr: { ok: true, q: [akt(1, { ish_nomi: 'Гидроизоляция', materiallar: 'Арматура — 1 т; Цемент — 2 т; Битум — 1 т (Паспорт № 3)' })] }, aosrBog: new Map([[1, [10]]]), sxema: { ok: false, sabab: 'x' }, nazorat: { ok: true, q: [naz(1, { qatorId: 20, nomi: 'Boshqa yozilgan nom' })] } });
    expect(aktKamchiliklari(m, meta, null).get(1)).toEqual([{ kod: 'sertifikat', soni: 1 }]);
  });
  it('protokol va sxema bor bo‘lsa aytilmaydi; o‘qilmagan manba haqida «yo‘q» deyilmaydi', () => {
    const a = akt(1, { ish_nomi: 'Бетонирование' });
    const lab = { ok: true, q: [{ id: 5, holat: 'faol', natija: 'mos', sinov_turi: 'beton', aosr_ids: [1] }] };
    const asos = { aosr: { ok: true, q: [a] }, aosrBog: new Map([[1, [10]]]) };
    expect(aktKamchiliklari(M({ ...asos, lab, sxema: { ok: true, q: [{ aosrId: null, qatorId: 10 }] } }), meta, null).size).toBe(0);
    const yopiq = { ok: false, sabab: 'x' };
    expect(aktKamchiliklari(M({ ...asos, lab: yopiq, sxema: yopiq, nazorat: yopiq }), meta, null).size).toBe(0);
  });
});

const matn = (bytes: Uint8Array) => Object.entries(unzipSync(bytes)).filter(([n]) => n.endsWith('.xml')).map(([, b]) => strFromU8(b)).join('\n');
describe('reestr', () => {
  const m = M({ aosr: { ok: true, q: [akt(1)] }, aosrFayl: { ok: true, q: [{ aosr_id: 1, document_id: 501, tur: 'skan', imzolangan: true, fayl: 'a.pdf' }, { aosr_id: 1, document_id: 502, tur: 'skan', imzolangan: false, fayl: 'b.pdf' }] }, nazorat: { ok: true, q: [naz(1, {}), naz(2, {})] } });
  const y = reestrYig(m, new Map([[1, [{ kod: 'sxema' }, { kod: 'sertifikat', soni: 2 }, { kod: 'hajm_ortiq', soni: 1 }]]]));
  it('Примечание har akt uchun nima yetishmasligini aytadi; kirish nazorati jurnali reestrda', () => {
    expect(primechanie(y[0])).toBe('нет исполнительной схемы; нет документа о качестве материала (2); объём по акту больше фактического');
    expect(y.find((x) => x.kalit === 'jurnal:kirish')).toMatchObject({ bolim: 'jurnal', holat: 'bor', nom: 'Журнал входного контроля материалов (записей: 2)' });
    expect(primechanie({ belgilar: ['qoralama'], yetishmaydi: [{ kod: 'imzo' }] })).not.toMatch(/нет подписи/);
  });
  it('akti yo‘q yashirin ishlar rasmiy varaqda hajmi bilan; bo‘lmasa bo‘lim chiqmaydi', () => {
    const s = matn(reestrXlsx(y, { obyekt: 'O', sana: '2026-07-01', aktsizIshlar: [{ kod: '08-01', nom: 'Гидроизоляция стен', birlik: 'м2', faktHajm: 12.5 }] }).bytes);
    for (const t of [AKTSIZ_SARLAVHA, '08-01 Гидроизоляция стен', 'выполнено 12,5 м2; акт не составлен']) expect(s).toContain(t);
    expect(matn(reestrXlsx(y, { obyekt: 'O', sana: '2026-07-01' }).bytes)).not.toContain(AKTSIZ_SARLAVHA);
  });
  it('varaqlarJami: hammasi o‘qilsa yig‘indi, biri noma’lum bo‘lsa bo‘sh', () => {
    expect([varaqlarJami([2, 3]), varaqlarJami([2, null]), varaqlarJami([])]).toEqual([5, null, null]);
  });
  it('ZIP: jurnal o‘z papkasida, yasalmagani natijada va reestrda; «Листов» o‘qilgan PDF lardan', async () => {
    const jurnallar = [{ kalit: 'jurnal:kirish', yasa: async () => [{ bytes: new Uint8Array([1]), faylNomi: 'Kirish.xlsx' }] }, { kalit: 'jurnal:yoq', yasa: vi.fn() }];
    const z = await toplamZip(y, { obyekt: 'O', sana: '2026-07-01' }, async () => new Uint8Array([9]), undefined, { jurnallar, varaqSoni: async () => 137 });
    const f = unzipSync(z.zip); const nomlar = Object.keys(f);
    expect(nomlar).toContain(`${bolimPapkasi('jurnal')}/001_Kirish.xlsx`);
    expect(jurnallar[1].yasa).not.toHaveBeenCalled();
    expect([z.qoshildi, z.qoshilmadi]).toEqual([3, []]);
    expect(matn(f[nomlar.find((n) => n.startsWith('00_') && n.endsWith('.xlsx'))!])).toContain('274'); // 137 + 137
    const z2 = await toplamZip(y, { obyekt: 'O', sana: '2026-07-01' }, async () => new Uint8Array([9]), undefined, { jurnallar: [{ kalit: 'jurnal:kirish', yasa: async () => { throw new Error('xato'); } }], varaqSoni: async () => null });
    expect(z2.qoshilmadi).toEqual([{ yol: `${bolimPapkasi('jurnal')}/001_журнал.xlsx`, sabab: 'xato' }]);
  }, 60_000);
});

describe('jurnallar', () => {
  it('oylar: filtr davri chekka oylarni kesadi; bo‘sh — oy yo‘q', () => {
    expect(jurnalOylari(['2026-03-05', '2026-01-20'])).toEqual([{ dan: '2026-01-01', gacha: '2026-01-31' }, { dan: '2026-02-01', gacha: '2026-02-28' }, { dan: '2026-03-01', gacha: '2026-03-31' }]);
    expect(jurnalOylari(['2026-01-02', '2026-01-20', '2026-02-10'], { dan: '2026-01-10', gacha: '2026-02-15' })).toEqual([{ dan: '2026-01-10', gacha: '2026-01-31' }, { dan: '2026-02-01', gacha: '2026-02-15' }]);
    expect(jurnalOylari([])).toEqual([]);
  });
  const titul = { obyekt: 'Sintetik', manzil: null, shartnoma: null, raqam: null, tomonlar: {}, masullar: [{ rol: 'Подрядчик', nom: null }] };
  it('kirish nazorati jurnali haqiqiy yozuvchidan chiqadi; razdel tanlansa faqat shu qatorlar, umumiy jurnal qo‘shilmaydi', async () => {
    const n = [naz(1, { qatorId: 10 }), naz(2, { qatorId: 99, nomi: 'Begona material' })];
    const j = { kunlar: [{ sana: '2026-05-10' }], yozuvlar: [] } as unknown as JurnalToliq;
    expect(jurnalYasovchilar({ jurnal: j, nazorat: n, titul, umumiy: vi.fn() }).map((x) => x.kalit)).toEqual(['jurnal:umumiy', 'jurnal:kirish']);
    const r = jurnalYasovchilar({ jurnal: j, nazorat: n, titul, umumiy: vi.fn(), suzgich: { qatorlar: new Set([10]) } });
    expect(r.map((x) => x.kalit)).toEqual(['jurnal:kirish']);
    const [f] = await r[0].yasa();
    expect(f.faylNomi).toMatch(/\.xlsx$/);
    const s = matn(f.bytes); expect(s).toContain('Арматура'); expect(s).not.toContain('Begona material');
  }, 60_000);
  it('ishlar o‘qilmasa umumiy jurnal chala yasalmaydi', async () => {
    const [u] = jurnalYasovchilar({ jurnal: { kunlar: [{ sana: '2026-05-10' }], yozuvlar: [] } as unknown as JurnalToliq, nazorat: [], titul, umumiy: async () => ({ fakt: { ok: false, sabab: 'x' } }) as never });
    await expect(u.yasa()).rejects.toThrow('не прочитаны');
  });
});
