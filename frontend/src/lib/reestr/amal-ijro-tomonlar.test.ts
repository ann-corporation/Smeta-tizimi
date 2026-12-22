import { beforeEach, describe, expect, it, vi } from 'vitest';

/* Sintetik ma'lumot (haqiqiy obyekt/kompaniya/summa emas). Klientlar mock: tarmoq yo'q. */
const m = vi.hoisted(() => ({
  aloqalar: vi.fn(), taqdimlar: vi.fn(),
  kiruvchi: vi.fn(), xatlar: vi.fn(), xatQabul: vi.fn(), xatYubor: vi.fn(), zanjirlar: vi.fn(), zanjirQaror: vi.fn(), zanjirQayta: vi.fn(),
  subAktlar: vi.fn(), subYubor: vi.fn(), subQaytar: vi.fn(), subQaror: vi.fn(),
  aosrStol: vi.fn(), aosrRemark: vi.fn(), aosrQayta: vi.fn(),
  labStol: vi.fn(), labQayta: vi.fn(),
  solOl: vi.fn(), solYangila: vi.fn(), solTushuntir: vi.fn(),
  yuklarim: vi.fn(), yuk: vi.fn(), ybYoz: vi.fn(),
}));
vi.mock('../../api/t2-tomon', () => ({ aloqalarOl: m.aloqalar, taqdimlarOl: m.taqdimlar, taqdimYubor: vi.fn(), taqdimQarori: vi.fn(), murojaatTurlariOl: vi.fn(), murojaatYarat: vi.fn(), kodBilanQabul: vi.fn() }));
vi.mock('../../api/t2-hujjat-aylanish', () => ({ kiruvchiOl: m.kiruvchi, xatlarOl: m.xatlar, xatQabul: m.xatQabul, xatYubor: m.xatYubor, zanjirlarOl: m.zanjirlar, zanjirQarori: m.zanjirQaror, zanjirQayta: m.zanjirQayta }));
vi.mock('../../api/t2-sub', () => ({ subAktlarOl: m.subAktlar, subAktYubor: m.subYubor, subAktQaytar: m.subQaytar, subAktQarori: m.subQaror }));
vi.mock('../../api/t2-nazorat', () => ({ aosrStolOl: m.aosrStol, aosrRemarkYoz: m.aosrRemark, aosrQaytaYubor: m.aosrQayta }));
vi.mock('../../api/t2-lab-sorov', () => ({ labStolOl: m.labStol, protokolQaytaYubor: m.labQayta, sorovYubor: vi.fn() }));
vi.mock('../../api/t2-solishtiruv', () => ({ solishtiruvOl: m.solOl, solishtiruvYangila: m.solYangila, solishtiruvTushuntir: m.solTushuntir }));
vi.mock('../../api/t2-yuk-birjasi', () => ({ ybYuklarim: m.yuklarim, ybYuk: m.yuk, ybYoz: m.ybYoz, ybXato: (r: { code?: string; error?: string }) => r.code ?? r.error ?? 'Amalni bajarib bo‘lmadi.' }));
vi.mock('../../api/t2-fakt', () => ({ sbFaktYoz: vi.fn() }));
vi.mock('../oylik-hujjat/ostatka-slichitelniy', () => ({ daraxtVaHolatOl: vi.fn() }));
vi.mock('../../api/t2-hujjat-canonical', () => ({ hujjatRoyxatOl: vi.fn() }));
vi.mock('../../api/t2-bux-hisob', () => ({ buxDavr: vi.fn() }));
vi.mock('../../api/t2-zayavka', () => ({ sbZayavkaYoz: vi.fn() }));
vi.mock('../../api/t2-nakopitelniy', () => ({ tolovYoz: vi.fn() }));
vi.mock('../../api/t2-arxiv', () => ({ sbArxivla: vi.fn() }));

import { IJROCHILAR } from './amal-ijro';
import { mosTanla, xatTuri } from './amal-ijro-tomonlar';
import { AMAL_MAP, type Amal } from './amal';
import { amalKeshTozala, amalTopish, bajar, holatAsync, javobQabul, korinish, sessiyaBosh, type AmalKontekst, type AmalSessiya } from './amal-motor';

const ctx = (permissions: string[], o: Partial<AmalKontekst> = {}): AmalKontekst => ({
  kompaniyaId: 7, obyektId: 11, obyektlar: [{ id: 11, nom: 'Amfiteatr' }], shartnomalar: [], permissions, superadmin: false, bugun: new Date(2026, 11, 22), ...o,
});
const TOMON_OK = { ok: true, natija: { ok: true } };   // tomon/hujjat-aylanish/laboratoriya klienti `{ ok: true }` javobidan shuni yasaydi
const SB_OK = { ok: true };                            // /api/sb-yoz (yozAmali) `{ ok: true }` javobi

function standart() {
  m.aloqalar.mockResolvedValue({ ok: true, natija: [
    { id: 5, holat: 'faol', qarshi_nom: 'Buyurtmachi A', qarshi_rol: 'zakazchik', qarshi_kompaniya_id: 70 },
    { id: 6, holat: 'faol', qarshi_nom: 'Lab B', qarshi_rol: 'laboratoriya', qarshi_kompaniya_id: 71 },
  ] });
  m.xatlar.mockResolvedValue({ ok: true, natija: [{ id: 31, mavzu: 'Ish grafigi', chiquvchi_raqam: 'CH-12', qarshi_nom: 'Buyurtmachi A', holat: 'yuborilgan' }] });
  m.kiruvchi.mockResolvedValue({ ok: true, natija: { zanjirlar: [{ id: 41, sarlavha: 'АОСР №3', hujjat_turi: 'aosr', egasi_nom: 'Pudratchi C' }], xatlar: [], murojaatlar: [], sanoq: { zanjir: 1, xat: 0, murojaat: 0 } } });
  m.zanjirlar.mockResolvedValue({ ok: true, natija: [{ id: 42, sarlavha: 'Yakuniy qabul', hujjat_turi: 'yakuniy_qabul', holat: 'qaytarildi', meniki: true, raund: 1 }] });
  m.subAktlar.mockImplementation(async (_k: number, y: string) => (y === 'kelgan'
    ? { ok: true, natija: { aktlar: [{ id: 61, obyekt_nom: 'Amfiteatr', oy: '2026-11-01', raqam: '4', holat: 'yuborilgan', taqdim_id: 91, sub_nom: 'Sub D', gc_nom: 'Bosh E', qator_soni: 3, jami_qqs_siz: 2_500_000 }] } }
    : { ok: true, natija: { aktlar: [
      { id: 51, obyekt_nom: 'Amfiteatr', oy: '2026-11-01', raqam: null, holat: 'qoralama', taqdim_id: null, sub_nom: 'Sub D', gc_nom: 'Bosh E', qator_soni: 2, jami_qqs_siz: null },
      { id: 52, obyekt_nom: 'Amfiteatr', oy: '2026-10-01', raqam: '3', holat: 'yuborilgan', taqdim_id: 90, sub_nom: 'Sub D', gc_nom: 'Bosh E', qator_soni: 2, jami_qqs_siz: 1_000_000 },
    ] } }));
  m.aosrStol.mockResolvedValue({ ok: true, natija: { filtr: 'kutayotgan', jami: {}, qatorlar: [{ taqdim_id: 81, aloqa_id: 5, aosr_id: 501, nom: 'АОСР №5', obyekt_nom: 'Amfiteatr' }] } });
  m.taqdimlar.mockResolvedValue({ ok: true, natija: [
    { id: 71, resurs: 'aosr', nom: 'АОСР №5', qarshi_nom: 'Texnadzor F', obyekt_nom: 'Amfiteatr', manba_id: 501, holat: 'tuzatish' },
    { id: 72, resurs: 'f2', nom: 'F2 noyabr', qarshi_nom: 'Buyurtmachi A', obyekt_nom: 'Amfiteatr', manba_id: 9, holat: 'tuzatish' },
  ] });
  m.labStol.mockResolvedValue({ ok: true, natija: { filtr: 'tuzatish', jami: {}, qatorlar: [{ id: 301, sinov_nom: 'Beton kub', protokol_raqam: 'P-7', obyekt_nom: 'Amfiteatr', pudratchi_nom: 'Pudratchi C' }] } });
  m.solOl.mockResolvedValue({ ok: true, natija: { ok: true, royxat: [{ id: 91, nom: 'F2 va fakt farqi', holat: 'ochiq', obyekt_nom: 'Amfiteatr' }, { id: 92, nom: 'Eski farq', holat: 'tushuntirildi', obyekt_nom: null }] } });
  m.yuklarim.mockResolvedValue({ ok: true, natija: { yuklar: [
    { id: 201, nom: 'Shag‘al', holat: 'qoralama', versiya: 3, a_nom: 'Karyer', b_nom: 'Amfiteatr', tonna: 20 },
    { id: 202, nom: 'Qum', holat: 'elon', versiya: 1, a_nom: 'Karyer', b_nom: 'Amfiteatr', tonna: 10 },
    { id: 203, nom: 'Sement', holat: 'yopildi', versiya: 5, a_nom: 'Zavod', b_nom: 'Amfiteatr', tonna: 5 },
  ] } });
  m.yuk.mockResolvedValue({ ok: true, natija: { yuk: { id: 203 }, bron: { id: 701 } } });
  for (const f of [m.xatYubor, m.xatQabul, m.zanjirQaror, m.zanjirQayta, m.subYubor, m.subQaytar, m.subQaror, m.aosrRemark, m.aosrQayta, m.labQayta]) f.mockResolvedValue({ ok: true, natija: { id: 1, raqam: 'CH-13', kiruvchi_raqam: 'K-4', holat: 'ok' } });
  for (const f of [m.solYangila, m.solTushuntir, m.ybYoz]) f.mockResolvedValue({ ok: true, id: 1 });
}

type Spec = {
  kalit: string; matn: string; cap: string; javoblar: string[]; ikki: boolean;
  yoz: keyof typeof m; args: (op: string) => unknown[]; okFaqat: unknown; korinishda: string;
  /** O'qish javobi `{ ok: true }` bo'lsa (ro'yxat yo'q) — qaysi o'qish mocklari bo'sh qilinadi. */
  oqish?: Array<keyof typeof m>;
};
const SPEC: Spec[] = [
  { kalit: 'xat.yubor', matn: 'buyurtmachiga xat yubor', cap: 'project.read', javoblar: ['Ish grafigi kechikmoqda'], ikki: false, yoz: 'xatYubor',
    args: () => [7, { qabulKompaniyaId: 70, turi: 'xat', mavzu: 'Ish grafigi kechikmoqda', obyektId: 11 }], okFaqat: TOMON_OK, korinishda: 'Buyurtmachi A', oqish: ['aloqalar'] },
  { kalit: 'xat.qabul', matn: 'kiruvchi xatni qabul qil', cap: 'project.read', javoblar: [], ikki: false, yoz: 'xatQabul', args: () => [7, 31], okFaqat: TOMON_OK, korinishda: 'CH-12', oqish: ['xatlar'] },
  { kalit: 'zanjir.qaror', matn: 'zanjirni qaytar', cap: 'project.read', javoblar: ['imzo yetishmaydi'], ikki: true, yoz: 'zanjirQaror',
    args: () => [7, 41, 'qaytarish', 'imzo yetishmaydi'], okFaqat: TOMON_OK, korinishda: 'АОСР №3', oqish: ['kiruvchi'] },
  { kalit: 'zanjir.qayta', matn: 'zanjirni qayta yubor', cap: 'project.read', javoblar: [], ikki: false, yoz: 'zanjirQayta', args: () => [7, 42, undefined], okFaqat: TOMON_OK, korinishda: 'Yakuniy qabul', oqish: ['zanjirlar'] },
  { kalit: 'sub.akt_yubor', matn: 'aktni bosh pudratchiga yubor', cap: 'f2.prepare', javoblar: [], ikki: false, yoz: 'subYubor', args: () => [7, 51], okFaqat: TOMON_OK, korinishda: 'Bosh E', oqish: ['subAktlar'] },
  { kalit: 'sub.akt_qaytar', matn: 'yuborilgan aktni qaytarib ol', cap: 'f2.prepare', javoblar: [], ikki: false, yoz: 'subQaytar', args: () => [7, 52], okFaqat: TOMON_OK, korinishda: '2026-10', oqish: ['subAktlar'] },
  { kalit: 'sub.qaror', matn: 'subpudratchi aktini qabul qil', cap: 'f2.prepare', javoblar: [], ikki: true, yoz: 'subQaror', args: () => [7, 91, 'qabul', undefined], okFaqat: TOMON_OK, korinishda: 'BIR MARTA', oqish: ['subAktlar'] },
  { kalit: 'aosr.remark', matn: 'aosrga remark yoz', cap: 'quality.inspect', javoblar: ['Armatura sertifikati yo‘q'], ikki: false, yoz: 'aosrRemark',
    args: (op) => [7, { taqdimId: 81, turi: 'remark', sarlavha: 'Armatura sertifikati yo‘q', operationId: op }], okFaqat: TOMON_OK, korinishda: 'АОСР №5', oqish: ['aosrStol'] },
  { kalit: 'aosr.qayta_yubor', matn: 'aosrni qayta yubor', cap: 'document.write', javoblar: [], ikki: false, yoz: 'aosrQayta', args: () => [7, 501, undefined], okFaqat: TOMON_OK, korinishda: 'Texnadzor F', oqish: ['taqdimlar'] },
  { kalit: 'lab.protokol_qayta', matn: 'protokolni qayta yubor', cap: 'quality.read', javoblar: [], ikki: false, yoz: 'labQayta', args: () => [7, 301, undefined], okFaqat: TOMON_OK, korinishda: 'P-7', oqish: ['labStol'] },
  { kalit: 'solishtiruv.yangila', matn: 'farqlarni qayta tekshir', cap: 'financial.write', javoblar: [], ikki: false, yoz: 'solYangila', args: () => [{ kompaniyaId: 7, obyektId: 11 }], okFaqat: SB_OK, korinishda: 'Amfiteatr' },
  { kalit: 'solishtiruv.tushuntir', matn: 'farqni tushuntir', cap: 'financial.write', javoblar: ['Qo‘shimcha kelishuv bor'], ikki: false, yoz: 'solTushuntir',
    args: () => [{ kompaniyaId: 7, id: 91, holat: 'tushuntirildi', sabab: 'Qo‘shimcha kelishuv bor' }], okFaqat: SB_OK, korinishda: 'F2 va fakt farqi', oqish: ['solOl'] },
  { kalit: 'yuk.elon', matn: 'yukni birjaga chiqar', cap: 'procurement.write', javoblar: [], ikki: false, yoz: 'ybYoz', args: (op) => [7, 'elon', { id: 201, versiya: 3 }, op], okFaqat: SB_OK, korinishda: 'Shag‘al', oqish: ['yuklarim'] },
  { kalit: 'yuk.bekor', matn: 'yukni bekor qil', cap: 'procurement.write', javoblar: ['2', 'Mashina boshqa joydan topildi'], ikki: true, yoz: 'ybYoz',
    args: (op) => [7, 'bekor', { yuk_id: 202, sabab: 'Mashina boshqa joydan topildi' }, op], okFaqat: SB_OK, korinishda: 'Qum', oqish: ['yuklarim'] },
  { kalit: 'yuk.baho', matn: 'tashuvchiga 5 baho ber', cap: 'procurement.write', javoblar: [], ikki: false, yoz: 'ybYoz', args: (op) => [7, 'baho', { bron_id: 701, ball: 5 }, op], okFaqat: SB_OK, korinishda: 'Sement', oqish: ['yuklarim'] },
];

async function oqim(sp: Spec, c: AmalKontekst): Promise<{ amal: Amal; s: AmalSessiya }> {
  const t = amalTopish(sp.matn);
  expect(t, sp.matn).toMatchObject({ tur: 'aniq', amal: { kalit: sp.kalit } });
  const amal = (t as { amal: Amal }).amal;
  const s = sessiyaBosh(amal, sp.matn, c, `op-${sp.kalit}`);
  let h = await holatAsync(amal, s, c, IJROCHILAR[amal.kalit]);
  for (const j of sp.javoblar) {
    expect(h.tur, `${sp.kalit}: savol kutilgan`).toBe('savol');
    expect(javobQabul(amal, s, j, c)).toEqual({ ok: true });
    h = await holatAsync(amal, s, c, IJROCHILAR[amal.kalit]);
  }
  expect(h, sp.kalit).toEqual({ tur: 'tayyor' });
  return { amal, s };
}
const TASDIQ = { karta: true, ikkinchi: true };

beforeEach(() => { amalKeshTozala(); Object.values(m).forEach((f) => f.mockReset()); standart(); });

describe('2-to‘plam amallari: reestr yozuvi', () => {
  it.each(SPEC)('$kalit: ijrochisi bor, capability — sahifa/shlyuz ruxsati, tasdiq darajasi', (sp) => {
    const a = AMAL_MAP.get(sp.kalit);
    expect(a?.turi).toBe('yozish'); expect(IJROCHILAR[sp.kalit]).toBeTruthy();
    expect(a?.capability).toBe(sp.cap);
    expect(a?.tasdiq).toBe(sp.ikki ? 'ikkiTasdiq' : 'karta');
  });
});

describe('parametrlar to‘g‘ri uzatiladi (tizim biladigani so‘ralmaydi)', () => {
  it.each(SPEC)('$kalit: «$matn» -> ko‘rinish -> tasdiq -> klient aniq argumentlar bilan', async (sp) => {
    const c = ctx([sp.cap]); const { amal, s } = await oqim(sp, c);
    expect(m[sp.yoz]).not.toHaveBeenCalled();
    const k = korinish(amal, s, c, IJROCHILAR[amal.kalit]);
    expect(k.matn).toContain(sp.korinishda); expect(k.matn).not.toMatch(/undefined|\[object/);
    const n = await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit]);
    expect(m[sp.yoz]).toHaveBeenCalledTimes(1);
    expect(m[sp.yoz]).toHaveBeenCalledWith(...sp.args(s.id));
    expect(n.ok).toBe(true); expect(n.havola).toMatch(/^\/admin\//);
    expect((await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit])).takror).toBe(true);   // qayta urinish ikkinchi marta yozmaydi
    expect(m[sp.yoz]).toHaveBeenCalledTimes(1);
  });
});

describe('tasdiqsiz yozilmaydi', () => {
  it.each(SPEC)('$kalit: kartasiz rad; ikki tasdiqli amal bitta tasdiq bilan rad', async (sp) => {
    const c = ctx([sp.cap]); const { amal, s } = await oqim(sp, c);
    await expect(bajar(amal, s, { karta: false, ikkinchi: false }, c, IJROCHILAR[amal.kalit])).rejects.toMatchObject({ kod: 'TASDIQ_KERAK' });
    if (sp.ikki) await expect(bajar(amal, s, { karta: true, ikkinchi: false }, c, IJROCHILAR[amal.kalit])).rejects.toMatchObject({ kod: 'IKKI_TASDIQ_KERAK' });
    expect(m[sp.yoz]).not.toHaveBeenCalled();
  });
});

describe('ruxsat yo‘q — tushuntiriladi, hech narsa o‘qilmaydi va yozilmaydi', () => {
  it.each(SPEC)('$kalit', async (sp) => {
    const c = ctx(['company.read']); const amal = AMAL_MAP.get(sp.kalit)!;
    const s = sessiyaBosh(amal, sp.matn, c);
    const h = await holatAsync(amal, s, c, IJROCHILAR[amal.kalit]);
    expect(h.tur).toBe('ruxsatYoq'); expect((h as { matn: string }).matn).toContain('ruxsati yo‘q');
    await expect(bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit])).rejects.toMatchObject({ kod: 'RUXSAT_YOQ' });
    expect(m[sp.yoz]).not.toHaveBeenCalled();
    for (const o of sp.oqish ?? []) expect(m[o]).not.toHaveBeenCalled();
  });
});

describe('shlyuz faqat `{ ok: true }` qaytarsa (16-qoida)', () => {
  it.each(SPEC)('$kalit: yozuv javobi bo‘sh — muvaffaqiyat, xabarda «undefined» yo‘q', async (sp) => {
    const c = ctx([sp.cap]); const { amal, s } = await oqim(sp, c);
    m[sp.yoz].mockResolvedValue(sp.okFaqat);
    const n = await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit]);
    expect(n.ok).toBe(true); expect(n.xabar).not.toMatch(/undefined|null|NaN/);
  });
  it.each(SPEC.filter((x) => x.oqish))('$kalit: ro‘yxat javobi `{ ok: true }` — sahifa yiqilmaydi, «topilmadi», hech narsa yozilmaydi', async (sp) => {
    for (const o of sp.oqish ?? []) m[o].mockReset().mockResolvedValue(TOMON_OK);
    const c = ctx([sp.cap]); const amal = AMAL_MAP.get(sp.kalit)!;
    const s = sessiyaBosh(amal, sp.matn, c);
    const h = await holatAsync(amal, s, c, IJROCHILAR[amal.kalit]);
    expect(['topilmadi', 'savol']).toContain(h.tur);
    if (h.tur === 'topilmadi') expect(h.matn).toContain('topilmadi');
    expect(m[sp.yoz]).not.toHaveBeenCalled();
  });
  it('yuk.baho: tafsilot `{ ok: true }` (bronsiz) — baho yozilmaydi', async () => {
    m.yuk.mockResolvedValue(TOMON_OK);
    const sp = SPEC.find((x) => x.kalit === 'yuk.baho')!;
    const c = ctx([sp.cap]); const { amal, s } = await oqim(sp, c);
    const n = await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit]);
    expect(n.ok).toBe(false); expect(n.xabar).toContain('bron'); expect(m.ybYoz).not.toHaveBeenCalled();
  });
  it('xat.yubor: aloqa javobi bo‘sh bo‘lsa ijroda ham yozilmaydi', async () => {
    const n = await IJROCHILAR['xat.yubor'].ijro({ aloqa: 5, mavzu: 'Test' }, ctx(['project.read']), 'op-x');
    expect(n.ok).toBe(true);
    m.aloqalar.mockResolvedValue(TOMON_OK); m.xatYubor.mockClear();
    const n2 = await IJROCHILAR['xat.yubor'].ijro({ aloqa: 5, mavzu: 'Test' }, ctx(['project.read']), 'op-y');
    expect(n2.ok).toBe(false); expect(m.xatYubor).not.toHaveBeenCalled();
  });
});

describe('amalga xos qoidalar', () => {
  it('xat turi matndan; aytilmasa — oddiy xat', () => {
    expect(xatTuri('buyurtmachiga talabnoma yubor')).toBe('talabnoma');
    expect(xatTuri('ogohlantirish xati')).toBe('ogohlantirish');
    expect(xatTuri('отправить сопроводительное письмо')).toBe('soprovod');
    expect(xatTuri('xat yubor')).toBe('xat');
  });
  it('mosTanla: nomda ko‘proq so‘z uchragan yozuv; hech biri bo‘lmasa — hammasi', () => {
    const r = [{ n: 'Ish grafigi' }, { n: 'Beton sifati' }];
    expect(mosTanla(r, 'beton haqidagi xatni qabul qil', (x) => x.n)).toEqual([{ n: 'Beton sifati' }]);
    expect(mosTanla(r, 'xatni qabul qil', (x) => x.n)).toHaveLength(2);
  });
  it('zanjir.qaror: tasdiqlashda sabab so‘ralmaydi, «tasdiqlash» yuboriladi', async () => {
    const c = ctx(['project.read']); const amal = AMAL_MAP.get('zanjir.qaror')!;
    expect(amalTopish('zanjirdagi hujjatni tasdiqla')).toMatchObject({ tur: 'aniq', amal: { kalit: 'zanjir.qaror' } });
    const s = sessiyaBosh(amal, 'zanjirdagi hujjatni tasdiqla', c);
    expect(await holatAsync(amal, s, c, IJROCHILAR[amal.kalit])).toEqual({ tur: 'tayyor' });
    await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit]);
    expect(m.zanjirQaror).toHaveBeenCalledWith(7, 41, 'tasdiqlash', undefined);
  });
  it('sub.qaror: ko‘rinishda akt summasi (QQS siz) — hisob-yadro yaxlitlashi bilan', async () => {
    const sp = SPEC.find((x) => x.kalit === 'sub.qaror')!;
    const c = ctx([sp.cap]); const { amal, s } = await oqim(sp, c);
    const k = korinish(amal, s, c, IJROCHILAR[amal.kalit]);
    expect(k.summa).toBe(2_500_000); expect(s.malumot.aktNom).toMatch(/2\D500\D000 so‘m QQS siz/);
  });
  it('sub.qaror: tuzatish/rad uchun sabab majburiy', async () => {
    const c = ctx(['f2.prepare']); const amal = AMAL_MAP.get('sub.qaror')!;
    const s = sessiyaBosh(amal, 'sub aktni rad et', c);
    expect(await holatAsync(amal, s, c, IJROCHILAR[amal.kalit])).toMatchObject({ tur: 'savol', param: 'izoh' });
    javobQabul(amal, s, 'hajm oshib ketgan', c);
    expect(await holatAsync(amal, s, c, IJROCHILAR[amal.kalit])).toEqual({ tur: 'tayyor' });
    await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit]);
    expect(m.subQaror).toHaveBeenCalledWith(7, 91, 'rad', 'hajm oshib ketgan');
  });
  it('aosr.remark: «predpisaniya» deyilsa turi predpisaniya', async () => {
    const c = ctx(['quality.inspect']); const amal = AMAL_MAP.get('aosr.remark')!;
    const s = sessiyaBosh(amal, 'aosrga predpisaniya yoz', c, 'op-p');
    await holatAsync(amal, s, c, IJROCHILAR[amal.kalit]); javobQabul(amal, s, 'Qatlam qalinligi kam', c);
    expect(await holatAsync(amal, s, c, IJROCHILAR[amal.kalit])).toEqual({ tur: 'tayyor' });
    await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit]);
    expect(m.aosrRemark).toHaveBeenCalledWith(7, expect.objectContaining({ turi: 'predpisaniya', sarlavha: 'Qatlam qalinligi kam' }));
  });
  it('yuk.baho: 1–5 dan tashqari ball qayta so‘raladi', async () => {
    const c = ctx(['procurement.write']); const amal = AMAL_MAP.get('yuk.baho')!;
    const s = sessiyaBosh(amal, 'tashuvchiga 7 baho ber', c);
    expect(await holatAsync(amal, s, c, IJROCHILAR[amal.kalit])).toMatchObject({ tur: 'savol', param: 'ball' });
    javobQabul(amal, s, '4', c);
    expect(await holatAsync(amal, s, c, IJROCHILAR[amal.kalit])).toEqual({ tur: 'tayyor' });
  });
  it('yuk.elon: e‘londan oldin yuk holati o‘zgargan bo‘lsa yozilmaydi', async () => {
    const sp = SPEC.find((x) => x.kalit === 'yuk.elon')!;
    const c = ctx([sp.cap]); const { amal, s } = await oqim(sp, c);
    m.yuklarim.mockResolvedValue({ ok: true, natija: { yuklar: [{ id: 201, nom: 'Shag‘al', holat: 'elon', versiya: 4 }] } });
    const n = await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit]);
    expect(n.ok).toBe(false); expect(m.ybYoz).not.toHaveBeenCalled();
  });
  it('server rad etsa — sababi foydalanuvchiga, natija keshlanmaydi', async () => {
    const sp = SPEC.find((x) => x.kalit === 'xat.qabul')!;
    const c = ctx([sp.cap]); const { amal, s } = await oqim(sp, c);
    m.xatQabul.mockResolvedValueOnce({ ok: false, error: 'NAVBAT_EMAS' });
    expect(await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit])).toMatchObject({ ok: false, xabar: 'NAVBAT_EMAS' });
    expect(await bajar(amal, s, TASDIQ, c, IJROCHILAR[amal.kalit])).toMatchObject({ ok: true });
  });
});
