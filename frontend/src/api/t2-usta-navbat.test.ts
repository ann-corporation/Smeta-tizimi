/** Usta/brigadir navbatining serverga ketishi: surat yo'qolmaydi, tabel boshqa kunlarni o'chirmaydi, begona navbat ketmaydi. Tarmoq (fetch) soxta, qolgani haqiqiy kod. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const toast = vi.hoisted(() => vi.fn());
vi.mock('../umumiy/ui/Toast', () => ({ toast }));
import { navbatYozuviniYubor } from './t2-usta';
import { navbatniYubor, ozNavbati, xotiraOmbor, type NavbatYozuv } from '../lib/usta/navbat';

const OP = '11111111-2222-4333-8444-555555555555', FOP = '21111111-2222-4333-8444-555555555555';
let suratJavobi: () => Response; let hajmJavobi: () => Response; let yuklash: FormData[]; let yozuvlar: Record<string, unknown>[]; let tabelJavobi: () => Response;
beforeEach(() => {
  toast.mockReset(); yuklash = []; yozuvlar = [];
  suratJavobi = () => Response.json({ ok: true, document_id: 50 }); hajmJavobi = () => Response.json({ ok: true, qator_soni: 1 });
  tabelJavobi = () => Response.json({ ok: true, natija: { ok: true, oy: '2026-12', kunlar: [], tabel: [{ kadr_id: 3, kunlar: { 28: 'K', 29: 'N' }, holat: 'qoralama', versiya: 1, yopiq: false }], tatillar: [], tuzatmalar: [], istisnolar: [] } });
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: RequestInit) => {
    if (String(u).includes('hujjat-yukla')) { yuklash.push(init!.body as FormData); return suratJavobi(); }
    if (String(u).includes('sb-yoz')) { yozuvlar.push(JSON.parse(String(init!.body))); return hajmJavobi(); }
    return tabelJavobi();
  }));
});
afterEach(() => vi.unstubAllGlobals());
const fakt = (): NavbatYozuv => ({ id: OP, tur: 'fakt', kompaniyaId: 8, obyektId: 21, yaratildi: 1, urinish: 0, foto: new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), fotoOperationId: FOP, payload: { sana: '2026-12-30', qatorlar: [{ qator_id: 5, hajm: 2 }], izoh: null } });
const yangiNavbat = async (...y: NavbatYozuv[]) => { const o = xotiraOmbor(); for (const x of y) await o.qosh(x); return o; };
const yubor = (o: ReturnType<typeof xotiraOmbor>) => navbatniYubor(o, navbatYozuviniYubor, () => true);

describe('ish surati', () => {
  it('surat (turi=hujjat, obyekt bilan) avval, keyin hajm surat raqami bilan', async () => {
    const o = await yangiNavbat(fakt());
    expect((await yubor(o)).yuborildi).toBe(1);
    expect(['turi', 'obyekt_id', 'operation_id'].map((k) => yuklash[0].get(k))).toEqual(['hujjat', '21', FOP]);
    expect(yozuvlar[0]).toMatchObject({ amal: 'usta_fakt_qoralama_v1', obyekt_id: 21, foto_hujjat_id: 50, operation_id: OP });
  });
  it.each<[string, () => Response]>([
    ['reyestr 502', () => Response.json({ ok: false, code: 'DOCUMENT_RESERVE_FAILED' }, { status: 502 })], ['server 500', () => Response.json({ ok: false, code: 'UPLOAD_FAILED' }, { status: 500 })],
    ['doira o\'qilmadi 503', () => Response.json({ ok: false, code: 'SCOPE_UNAVAILABLE' }, { status: 503 })], ['yakunlanmadi 202', () => Response.json({ ok: false, code: 'DOCUMENT_FINALIZE_FAILED' }, { status: 202 })],
    ['seans tugagan 401', () => Response.json({ ok: false, code: 'AUTH_REQUIRED' }, { status: 401 })], ['uzilgan javob', () => new Response('<html>', { status: 502 })],
  ])('%s: surat tashlab yuborilmaydi, yozuv navbatda kutadi va keyin suratli ketadi', async (_n, javob) => {
    const o = await yangiNavbat(fakt()); suratJavobi = javob;
    expect(await yubor(o)).toMatchObject({ yuborildi: 0, qoldi: 1, rad: 0 });
    expect([yozuvlar, toast.mock.calls]).toEqual([[], []]);
    suratJavobi = () => Response.json({ ok: true, document_id: 51 });
    expect((await yubor(o)).yuborildi).toBe(1);
    expect(yozuvlar[0]).toMatchObject({ foto_hujjat_id: 51 });
  });
  it('surat ketib, hajm ketmasa: keyingi safar surat qayta yuklanmaydi, raqami saqlangan', async () => {
    const o = await yangiNavbat(fakt()); hajmJavobi = () => new Response('x', { status: 503 });
    expect((await yubor(o)).qoldi).toBe(1);
    hajmJavobi = () => Response.json({ ok: true });
    expect((await yubor(o)).yuborildi).toBe(1);
    expect(yuklash).toHaveLength(1);
    expect(yozuvlar.at(-1)).toMatchObject({ foto_hujjat_id: 50, operation_id: OP });
  });
  it('surat qat\'iy rad etilsa: ish ketadi, odamga aytiladi', async () => {
    const o = await yangiNavbat(fakt()); suratJavobi = () => Response.json({ ok: false, code: 'OZ_ISH_FAQAT_SURAT', xato: 'Siz faqat o‘z ishingiz suratini yuklay olasiz.' }, { status: 403 });
    expect((await yubor(o)).yuborildi).toBe(1);
    expect(yozuvlar[0].foto_hujjat_id).toBeNull(); expect(toast).toHaveBeenCalledTimes(1);
  });
  it('biriktirilmagan obyekt: rad sababi oddiy so\'z bilan qoladi', async () => {
    const o = await yangiNavbat({ ...fakt(), foto: null }); hajmJavobi = () => Response.json({ ok: false, code: 'OBYEKT_BIRIKTIRILMAGAN' });
    expect((await yubor(o)).rad).toBe(1);
    expect((await o.hammasi())[0].xato).toBe('Siz bu obyektga biriktirilmagansiz. Rahbaringizga ayting.');
  });
});

describe('davomat navbati', () => {
  const tabel = (): NavbatYozuv => ({ id: OP, tur: 'tabel', kompaniyaId: 8, obyektId: 21, yaratildi: 1, urinish: 0, payload: { sana: '2026-12-30', belgilar: { 3: 'K', 4: 'N' } } });
  it('oflayn belgi oyning HOZIRGI tabeliga qo\'shiladi: boshqa kunlar o\'chmaydi', async () => {
    expect((await yubor(await yangiNavbat(tabel()))).yuborildi).toBe(1);
    expect(yozuvlar[0]).toMatchObject({ amal: 'hr_tabel_saqla_v1', oy: '2026-12', operation_id: OP, qatorlar: [{ kadr_id: 3, kunlar: { 28: 'K', 29: 'N', 30: 'K' }, holat: 'qoralama' }, { kadr_id: 4, kunlar: { 30: 'N' }, holat: 'qoralama' }] });
  });
  it('tabel o\'qilmasa hech narsa yozilmaydi (bo\'sh oy deb o\'ylanmaydi) va navbatda qoladi', async () => {
    tabelJavobi = () => Response.json({ ok: false, error: 'So\'rov bajarilmadi (500)' });
    expect(await yubor(await yangiNavbat(tabel()))).toMatchObject({ qoldi: 1, rad: 0 }); expect(yozuvlar).toEqual([]);
  });
  const server = (tabel: unknown[]) => { tabelJavobi = () => Response.json({ ok: true, natija: { ok: true, oy: '2026-12', kunlar: [], tabel, tatillar: [], tuzatmalar: [], istisnolar: [] } }); };
  const T = (belgilar: Record<string, string>, asos?: Record<string, string[]>): NavbatYozuv => ({ ...tabel(), payload: { sana: '2026-12-30', belgilar, ...(asos ? { asos } : {}), ismlar: { 3: 'Aliyev', 4: 'Karimov' } } });
  const qator = (kadr_id: number, b: string) => ({ kadr_id, kunlar: { 30: b } });
  it('kadrlar tuzatgan odam bosilmaydi, qolgani saqlanadi, brigadirga ismi va hozirgi belgisi aytiladi', async () => {
    server([qator(3, 'N')]); const o = await yangiNavbat(T({ 3: 'K', 4: 'K' }, { 3: [''], 4: [''] }));
    expect(await yubor(o)).toMatchObject({ yuborildi: 0, rad: 1 });
    expect(yozuvlar).toHaveLength(1); expect(yozuvlar[0].qatorlar).toEqual([{ kadr_id: 4, kunlar: { 30: 'K' }, holat: 'qoralama', kun_asos: { 30: [''] } }]);
    const [y] = await o.hammasi();
    expect(y.xato).toBe('Davomat yozilmadi (30.12.2026): Aliyev - boshqa odam o‘zgartirgan, hozir «Kelmadi». Qolgan 1 kishi saqlandi. Noto‘g‘ri bo‘lsa, kadrlar bo‘limiga ayting.');
    /* «Qayta yuborish»: faqat qolgan odam, yangi raqam bilan; ziddiyat turganda yana yozilmaydi, server asosga qaytsa - yoziladi. */
    expect(y.payload).toMatchObject({ belgilar: { 3: 'K' } }); expect(y.payload.op).not.toBe(OP);
    await o.yangila({ ...y, xato: null }); expect((await yubor(o)).rad).toBe(1); expect(yozuvlar).toHaveLength(1);
    server([]); await o.yangila({ ...(await o.hammasi())[0], xato: null }); expect((await yubor(o)).yuborildi).toBe(1);
    expect(yozuvlar[1].operation_id).not.toBe(OP); expect(yozuvlar[1].qatorlar).toMatchObject([{ kadr_id: 3, kunlar: { 30: 'K' } }]);
  });
  it('hammasi ziddiyatda: serverga hech narsa yozilmaydi', async () => {
    server([qator(3, 'O')]); const o = await yangiNavbat(T({ 3: 'K' }, { 3: ['', 'N'] }));
    expect((await yubor(o)).rad).toBe(1); expect(yozuvlar).toEqual([]); expect((await o.hammasi())[0].xato).toMatch(/Aliyev.*«Otpusk»/); expect((await o.hammasi())[0].xato).not.toMatch(/saqlandi/);
  });
  it('ko\'rib turib o\'zgartirgan yoki bir xil belgi - ziddiyat emas', async () => {
    server([qator(3, 'N'), qator(4, 'K')]); expect((await yubor(await yangiNavbat(T({ 3: 'K', 4: 'K' }, { 3: ['N'], 4: [''] })))).yuborildi).toBe(1);
    expect(yozuvlar[0].qatorlar).toMatchObject([{ kadr_id: 3, kunlar: { 30: 'K' }, kun_asos: { 30: ['N'] } }, { kadr_id: 4, kunlar: { 30: 'K' } }]);
  });
  it('asossiz ESKI yozuv: serverda boshqa belgi bo\'lsa bosilmaydi, bo\'sh bo\'lsa yoziladi; ismsiz ham raqami aytiladi', async () => {
    server([qator(3, 'N')]); const o = await yangiNavbat(tabel()); await o.yangila({ ...tabel(), payload: { sana: '2026-12-30', belgilar: { 3: 'K', 4: 'N' } } });
    expect((await yubor(o)).rad).toBe(1); expect(yozuvlar[0].qatorlar).toMatchObject([{ kadr_id: 4, kunlar: { 30: 'N' }, kun_asos: { 30: [''] } }]);
    expect((await o.hammasi())[0].xato).toContain('3-raqamli xodim - boshqa odam');
  });
  it('server o\'tkazib yuborganlar: ko\'chgan, topilmagan, orada o\'zgargan, tabeli va ish haqi tasdiqlangan - har biri sababi bilan', async () => {
    server([]); hajmJavobi = () => Response.json({ ok: true, saqlandi: 1, yopiq_kadrlar: [5], otkazildi: [{ kadr_id: 3, sabab: 'obyekt_emas' }, { kadr_id: 4, sabab: 'ozgargan', hozir: { 30: 'N' } }, { kadr_id: 6, sabab: 'topilmadi' }, { kadr_id: 7, sabab: 'tabel_tasdiqlangan' }, { kadr_id: 8, sabab: 'ozgargan', hozir: { 30: '' } }] });
    const o = await yangiNavbat(T({ 3: 'K', 4: 'K', 5: 'K', 6: 'K', 7: 'K', 8: 'K', 9: 'K' })); expect((await yubor(o)).rad).toBe(1);
    const [y] = await o.hammasi();
    for (const s of ['Aliyev - endi sizning obyektingizda emas', 'Karimov - boshqa odam o‘zgartirgan, hozir «Kelmadi»', '6-raqamli xodim - xodimlar ro‘yxatida topilmadi', '7-raqamli xodim - bu oy tabeli tasdiqlangan', '8-raqamli xodim - boshqa odam belgini olib tashlagan', '5-raqamli xodim - bu oy ish haqi tasdiqlangan', 'Qolgan 1 kishi saqlandi']) expect(y.xato).toContain(s);
    expect(Object.keys((y.payload as { belgilar: object }).belgilar)).toEqual(['3', '4', '5', '6', '7', '8']);
  });
  it('javob yo\'qolsa: yozuv o\'zgarmay navbatda qoladi va O\'SHA raqam bilan takrorlanadi', async () => {
    server([]); const o = await yangiNavbat(T({ 3: 'K' }, { 3: [''] })); hajmJavobi = () => new Response('x', { status: 503 });
    expect(await yubor(o)).toMatchObject({ qoldi: 1, rad: 0 });
    server([qator(3, 'K')]); hajmJavobi = () => Response.json({ ok: true, saqlandi: 1, yopiq_kadrlar: [], otkazildi: [] });
    expect((await yubor(o)).yuborildi).toBe(1); expect(yozuvlar.map((x) => x.operation_id)).toEqual([OP, OP]);
  });
  it('ish haqi tasdiqlangan oy: jim yo\'qolmaydi', async () => {
    hajmJavobi = () => Response.json({ ok: true, saqlandi: 0, yopiq_kadrlar: [3] });
    const o = await yangiNavbat(tabel()); expect((await yubor(o)).rad).toBe(1); expect((await o.hammasi())[0].xato).toMatch(/tasdiqlangan/);
  });
});

it('bitta telefonda ikki odam: birining yozuvi boshqasi nomidan ketmaydi', async () => {
  const o = xotiraOmbor(); await ozNavbati(o, 7).qosh({ ...fakt(), foto: null });
  expect(await yubor(ozNavbati(o, 9))).toMatchObject({ yuborildi: 0, qoldi: 0 }); expect(yozuvlar).toEqual([]);
  expect((await yubor(ozNavbati(o, 7))).yuborildi).toBe(1);
});
it('prorab shu telefonda yozgan fakt (payload.aktorId) ustaning nomidan ketmaydi', async () => {
  const o = xotiraOmbor(); const y = fakt(); await o.qosh({ ...y, foto: null, payload: { ...y.payload, aktorId: 5 } });
  expect(await ozNavbati(o, 7).hammasi()).toEqual([]);
  expect(await ozNavbati(o, 5).hammasi()).toHaveLength(1);
});
