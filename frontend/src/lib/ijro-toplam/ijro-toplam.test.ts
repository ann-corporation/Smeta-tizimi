/** Ijro reestri: guruhlash, qoplanish, rasmiy varaq va ZIP rejasi. Faqat sintetik ma'lumot. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { reestrSuz, reestrYig, oqilmaganlar, bolimPapkasi, type Manbalar, type Yozuv } from './toplam';
import { qamrovHisobi, boglanmaganlar } from './qamrov';
import { reestrXlsx, toplamZip, zipReja } from './hujjat';
import { taqdimReestri } from './taqdim';
import { aosrFayllarOl } from '../../api/t2-ijro-toplam';
import { razdelXaritasi } from '../razdel-xaritasi';
import type { TaqdimQisqa } from '../../api/t2-tomon';

const bosh = <T,>() => ({ ok: true as const, q: [] as T[] });
const aosr = (id: number, q: Record<string, unknown> = {}) => ({
  id, obyekt_id: 7, tur: 'aosr', raqam: String(id), sana: '2026-05-0' + id, ish_nomi: 'Sintetik ish ' + id, holat: 'tasdiqlangan',
  skan_bor: true, qoralama_sabab: null, avto: false, versiya: 1, ...q,
});
const manbalar = (q: Partial<Manbalar> = {}): Manbalar => ({
  aosr: { ok: true, q: [aosr(1), aosr(2, { holat: 'yangi' }), aosr(3, { holat: 'bekor' })] as never },
  aosrFayl: { ok: true, q: [{ aosr_id: 1, document_id: 501, tur: 'skan', imzolangan: true, fayl: 'akt-1.pdf' }] },
  aosrBog: new Map([[1, [11]]]),
  lab: { ok: true, q: [{ id: 4, raqam: 'P-4', sana: '2026-06-01', natija: 'mos_emas', holat: 'faol', konstruksiya: 'Plita', marka: null, laboratoriya: null, fayl_document_id: '502', aosr_ids: [], qator_ids: [] }] as never },
  sxema: bosh(), geodez: bosh(), nazorat: bosh(), chizma: bosh(), remark: bosh(), f2: bosh(), f3: bosh(), foto: bosh(), ruxsat: bosh(), ...q,
});
const meta = [
  { id: 100, ota_id: null, tartib: 1, tur: 'rz', nom: 'Razdel A' },
  { id: 11, ota_id: 100, tartib: 1, tur: 'bl', nom: 'Ish A1' },
  { id: 12, ota_id: 100, tartib: 2, tur: 'bl', nom: 'Ish A2' },
];

describe('reestrYig', () => {
  const y = reestrYig(manbalar());
  it('laboratoriya protokolining hamma varag‘i to‘plamga tartibi bilan kiradi; eski serverda bitta fayl', () => {
    const lab = (q: object) => reestrYig(manbalar({ aosr: { ok: true, q: [] }, lab: { ok: true, q: [{ id: 4, raqam: 'P-4', sana: null, natija: 'mos', holat: 'faol', konstruksiya: null, marka: null, laboratoriya: null, fayl_document_id: '502', aosr_ids: [], qator_ids: [], ...q }] as never } }))[0].fayllar;
    expect(lab({ varaqlar: [502, 500, 501] })).toEqual([{ documentId: 502, nom: 'Протокол-P-4.pdf' }, { documentId: 500, nom: 'Протокол-P-4_лист-2.pdf' }, { documentId: 501, nom: 'Протокол-P-4_лист-3.pdf' }]);
    expect(lab({})).toEqual([{ documentId: 502, nom: 'Протокол-P-4.pdf' }]); expect(lab({ fayl_document_id: null, varaqlar: [] })).toEqual([]);
  });
  it('bekor akt kirmaydi, bo‘lim tartibi va holatlar', () => {
    expect(y.map((x) => [x.kalit, x.holat])).toEqual([['aosr:1', 'bor'], ['aosr:2', 'imzolanmagan'], ['lab:4', 'bor']]);
    expect(y[0].fayllar).toEqual([{ documentId: 501, nom: 'akt-1.pdf' }]);
    expect(y[1].belgilar).toEqual(['qoralama', 'fayl_yoq']);
    expect(y[2].belgilar).toEqual(['mos_emas']);
    expect(y[0].qatorIds).toEqual([11]);
  });
  it('o‘qilmagan manba alohida ko‘rinadi, bo‘sh deb hisoblanmaydi', () => {
    const m = manbalar({ chizma: { ok: false, sabab: 'x' } });
    expect(oqilmaganlar(m)).toEqual([{ manba: 'chizma', bolimlar: ['chizma'], sabab: 'x' }]);
  });
  it('PPR va ruxsatnoma: reviziya, tasdiq va ariza bosqichi ko‘rinadi; PPR manbasi berilmasa bo‘lim bo‘sh, xato emas', () => {
    const p = { id: 1, tur: 'texkarta', nom: 'Armatura', raqam: 'TK-1', reviziya: '2', holat: 'tasdiqlangan', tasdiqladi: 'X', tasdiqSana: '2026-04-01', amalBoshi: '2026-04-01', amalTugash: null, oldingiId: null, documentId: 700, fayl: 'tk.pdf', izoh: null, versiya: 1, ishlar: [11], eskiIshlar: 0 };
    const rx = { id: 9, obyekt_id: 7, tur: 'qurilish_ruxsat', beruvchi_nom: 'Organ', raqam: null, sana: null, holat: 'tayyorlanmoqda', holat_hosila: 'tayyorlanmoqda', fayl_id: null, fayl_nom: null };
    const r = reestrYig(manbalar({ ppr: { ok: true, q: [p, { ...p, id: 2, holat: 'qoralama', tasdiqSana: null, documentId: null, fayl: null }, { ...p, id: 3, holat: 'almashtirilgan', amalTugash: '2026-05-01' }] as never }, ruxsat: { ok: true, q: [rx] as never } }));
    expect(r.filter((x) => x.bolim === 'ppr').map((x) => [x.kalit, x.nom, x.raqam, x.holat, x.belgilar, x.qatorIds])).toEqual([
      ['ppr:1', 'Технологическая карта: Armatura', 'TK-1, рев. 2', 'bor', [], [11]], ['ppr:3', 'Технологическая карта: Armatura', 'TK-1, рев. 2', 'bor', ['almashtirilgan'], [11]],
      ['ppr:2', 'Технологическая карта: Armatura', 'TK-1, рев. 2', 'imzolanmagan', ['qoralama', 'fayl_yoq'], [11]]]);
    expect(r.filter((x) => x.bolim === 'ruxsat').map((x) => [x.nom, x.holat, x.belgilar])).toEqual([['Разрешение на строительство — Organ', 'yoq', ['tayyorlanmoqda', 'fayl_yoq']]]);
    expect(oqilmaganlar(manbalar())).toEqual([]);
    expect(oqilmaganlar(manbalar({ ppr: { ok: false, sabab: 'x' } }))).toEqual([{ manba: 'ppr', bolimlar: ['ppr'], sabab: 'x' }]);
  });
  it('razdel va davr filtri: bog‘lanmagan va sanasizlar sanaladi', () => {
    const x = razdelXaritasi(meta);
    const r = reestrSuz(y, { razdelId: 100, dan: null, gacha: null }, x);
    expect(r.yozuvlar.map((i) => i.kalit)).toEqual(['aosr:1']);
    expect(r.razdelsiz).toBe(2);
    expect(reestrSuz(y, { razdelId: null, dan: '2026-05-02', gacha: '2026-05-31' }, x).yozuvlar.map((i) => i.kalit)).toEqual(['aosr:2']);
  });
  it('papka raqami bo‘lim tartibidan', () => {
    expect(bolimPapkasi('aosr')).toMatch(/^01_/);
    expect(bolimPapkasi('lab')).toMatch(/^06_/);
    expect(bolimPapkasi('ruxsat')).toMatch(/^13_/);
    expect(bolimPapkasi('ppr')).toMatch(/^14_/); // oxirida: oldingi papka raqamlari o'zgarmagan
  });
  it('bog‘lanmagan — faqat akt va protokollar', () => {
    expect(boglanmaganlar(y).map((i) => i.kalit)).toEqual(['aosr:2', 'lab:4']);
  });
});

describe('qamrovHisobi', () => {
  const q = (id: number, p: Record<string, unknown> = {}) => ({ qator_id: id, kod: 'K' + id, nom: 'Ish ' + id, birlik: 'm', fakt_hajm: 5, yashirin: true, akt_bor: false, akt_holat: null, ...p });
  const r = qamrovHisobi({
    qamrov: [q(11, { akt_bor: true, akt_holat: 'tasdiqlangan' }), q(12), q(13, { yashirin: false })] as never,
    aosrlar: [{ id: 1, raqam: '1', holat: 'tasdiqlangan', materiallar_soni: null }],
    aosrBog: new Map([[1, [11]]]), lab: [], razdel: razdelXaritasi(meta),
  });
  it('talabsiz ish hisobga kirmaydi; yashirin ish aktsiz — qoplanmagan', () => {
    expect([r.jami, r.qoplangan]).toEqual([2, 1]);
    expect(r.ishlar[0].qatorId).toBe(12);
    expect(r.ishlar[0].yetishmaydi[0].sabab).toBe('AOSR yo‘q (yashirin ish)');
    expect(r.razdellar).toEqual([{ razdel: expect.objectContaining({ id: 100 }), jami: 2, qoplangan: 1 }]);
  });
});

describe('rasmiy reestr va to‘plam', () => {
  const y = reestrYig(manbalar());
  const yoq: Yozuv = { kalit: 'chizma:9', bolim: 'chizma', nom: 'KJ sintetik', raqam: '1', sana: null, holat: 'yoq', belgilar: ['ruxsatsiz'], qatorIds: [], fayllar: [], havola: '/admin/loyihachi' };
  const matn = (bytes: Uint8Array) => Object.entries(unzipSync(bytes)).filter(([n]) => n.endsWith('.xml')).map(([, b]) => strFromU8(b)).join('\n');

  it('ustunlar, bo‘limlar, yetishmayotganlar va QURAI belgisi', () => {
    const x = reestrXlsx([...y, yoq], { obyekt: 'Sintetik obyekt', sana: '2026-07-01' });
    const s = matn(x.bytes);
    for (const t of ['РЕЕСТР ИСПОЛНИТЕЛЬНОЙ ДОКУМЕНТАЦИИ', 'Наименование документа', 'Номер и дата', 'Листов', 'Примечание', 'ОТСУТСТВУЮЩИЕ ДОКУМЕНТЫ', 'KJ sintetik', 'Всего документов: 3.', 'QURAI']) expect(s).toContain(t);
    expect(x.faylNomi).toMatch(/\.xlsx$/);
  });
  it('ZIP rejasi: faqat fayli bor mavjud yozuvlar, raqamlangan papkalarda', () => {
    const r = zipReja([...y, yoq]);
    expect(r.map((i) => i.documentId)).toEqual([501, 502]);
    expect(r[0].yol).toBe(`${bolimPapkasi('aosr')}/001_№1 Sintetik ish 1.pdf`);
    expect(r[1].yol.startsWith(bolimPapkasi('lab') + '/001_')).toBe(true);
  });
  it('o‘qilmagan fayl jim tushmaydi', async () => {
    const z = await toplamZip(y, { obyekt: 'Sintetik', sana: '2026-07-01' }, async (id) => { if (id === 502) throw new Error('Fayl ochilmadi'); return new Uint8Array([1, 2]); });
    expect(z.qoshildi).toBe(1);
    expect(z.qoshilmadi).toHaveLength(1);
    const nomlar = Object.keys(unzipSync(z.zip));
    expect(nomlar.filter((n) => n.startsWith('00_'))).toHaveLength(2);
    expect(z.faylNomi).toMatch(/\.zip$/);
  }, 60_000);
});

describe('taqdimReestri', () => {
  const t = (id: number, p: Partial<TaqdimQisqa>) => ({ id, aloqa_id: 1, resurs: 'aosr', nom: 'H' + id, oy: null, summa: null, holat: 'qabul', kelgan: true, qarshi_nom: 'K', obyekt_nom: 'O', taqdim_vaqti: '2026-07-0' + id, qaror_vaqti: null, qaror_izoh: null, oldingi_taqdim_id: null, ...p }) as TaqdimQisqa;
  it('faqat kelgan va qaytarib olinmagan hujjatlar', () => {
    const r = taqdimReestri([t(1, {}), t(2, { holat: 'yuborilgan', resurs: 'nimadir' }), t(3, { kelgan: false }), t(4, { holat: 'qaytarilgan' })]);
    expect([r[0].soni, r[0].qabul]).toEqual([2, 1]);
    expect(r[0].bolimlar.map((b) => b.kod)).toEqual(['aosr', 'hujjat']);
  });
});

describe('server javobi chegarada tekshiriladi', () => {
  afterEach(() => vi.unstubAllGlobals());
  const javob = (j: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(j))));
  it.each([[{ ok: true }], [{ ok: true, natija: {} }], [{ ok: true, natija: { ok: true } }], [{ ok: false, code: 'FUNKSIYA_YOQ' }]])('%j — o‘qilmadi', async (j) => {
    javob(j);
    expect((await aosrFayllarOl(1, 7)).ok).toBe(false);
  });
  it('to‘g‘ri javob', async () => {
    javob({ ok: true, natija: { ok: true, fayllar: [] } });
    expect(await aosrFayllarOl(1, 7)).toEqual({ ok: true, q: [] });
  });
});
