import { describe, expect, it } from 'vitest';
import { md5Hex } from './md5';
import { clickIshla, paymeIshla, somMatniTiyin, tiyinSomMatni, type TolovEnv, type TolovRpc } from './tolov-provayder';
import { buyurtmaYarat } from './tolov-veb';

const ENV: TolovEnv = { PAYME_MERCHANT_ID: 'mid', PAYME_KEY: 'sir-kalit', CLICK_SERVICE_ID: '777', CLICK_MERCHANT_ID: '55', CLICK_SECRET_KEY: 'click-sir', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's'.repeat(40), PUBLIC_ORIGIN: 'https://qurai.uz' };
const SUMMA = 10_000_000; // 100 000 so'm = 10 000 000 tiyin
const AUTH = 'Basic ' + btoa('Paycom:' + ENV.PAYME_KEY);

/** Bazaning (migratsiya 20270212004930) kodlar kontraktini takrorlovchi minimal soxta: HTTP qatlamini tekshirish uchun; haqiqiy mantiq — supabase/tests/token-tolov-pglite.mjs. */
function soxtaBaza() {
  const tr = new Map<string, { id: number; order: number; holat: 'yaratildi' | 'bajarildi' | 'bekor'; sabab: number | null; c: number; p: number; b: number }>();
  const hisob = { kredit: 0, chaqiruv: [] as string[] };
  let ketma = 0;
  const j = (t: { id: number; order: number; holat: string; sabab: number | null; c: number; p: number; b: number }, id: string) => ({ ok: true, tr: String(t.id), tashqi_id: id, sorov_id: t.order, holat: t.holat, summa_tiyin: SUMMA, provayder_vaqt_ms: 1, yaratildi_ms: t.c, bajarildi_ms: t.p, bekor_ms: t.b, sabab: t.sabab });
  const rpc: TolovRpc = async (nom, a) => {
    hisob.chaqiruv.push(nom);
    const id = String(a.p_id ?? a.p_click_trans_id);
    if (nom === 't2_token_payme_tekshir_v1') return a.p_order !== 5 ? { ok: false, code: 'ORDER_YOQ' } : a.p_tiyin !== SUMMA ? { ok: false, code: 'SUMMA_NOTOGRI' } : { ok: true, allow: true };
    if (nom === 't2_token_payme_yarat_v1' || nom === 't2_token_click_tayyorla_v1') {
      if (a.p_order !== 5) return { ok: false, code: 'ORDER_YOQ' };
      if (a.p_tiyin !== SUMMA) return { ok: false, code: 'SUMMA_NOTOGRI' };
      const bor = tr.get(id); if (bor) return j(bor, id);
      const t = { id: ++ketma, order: 5, holat: 'yaratildi' as const, sabab: null, c: 1000 + ketma, p: 0, b: 0 }; tr.set(id, t); return j(t, id);
    }
    const t = tr.get(id);
    if (!t) return { ok: false, code: 'TR_YOQ' };
    if (nom === 't2_token_payme_bajar_v1') { if (t.holat === 'bekor') return { ok: false, code: 'BAJARIB_BOLMAYDI' }; if (t.holat === 'yaratildi') { t.holat = 'bajarildi'; t.p = 2000; hisob.kredit++; } return j(t, id); }
    if (nom === 't2_token_payme_bekor_v1') { if (t.holat === 'bajarildi') return { ok: false, code: 'BEKOR_MUMKIN_EMAS' }; if (t.holat === 'yaratildi') { t.holat = 'bekor'; t.b = 3000; t.sabab = Number(a.p_sabab); } return j(t, id); }
    if (nom === 't2_token_payme_holat_v1') return j(t, id);
    if (nom === 't2_token_click_yakunla_v1') {
      if (t.id !== a.p_prepare_id) return { ok: false, code: 'TR_YOQ' };
      if (a.p_tiyin !== SUMMA) return { ok: false, code: 'SUMMA_NOTOGRI' };
      if (t.holat === 'bajarildi') return { ok: false, code: 'TOLANGAN' };
      if (t.holat === 'bekor' || Number(a.p_click_xato) < 0) { t.holat = 'bekor'; return { ok: false, code: 'BEKOR' }; }
      t.holat = 'bajarildi'; hisob.kredit++; return j(t, id);
    }
    throw new Error('kutilmagan rpc ' + nom);
  };
  return { rpc, hisob, tr };
}

const paymeSorov = (method: string, params: Record<string, unknown>, auth: string | null = AUTH) => new Request('https://qurai.uz/api/tolov/payme', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 42, method, params }) });
const payme = async (b: ReturnType<typeof soxtaBaza>, method: string, params: Record<string, unknown>, auth: string | null = AUTH) => (await paymeIshla(paymeSorov(method, params, auth), ENV, b.rpc)).json() as Promise<any>;
const acc = { order_id: '5' };

describe('md5 va summa yordamchilari', () => {
  it('MD5 standart vektorlari', () => {
    expect(md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5Hex('abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5Hex('The quick brown fox jumps over the lazy dog')).toBe('9e107d9d372bb6826bd81d3542a419d6');
    expect(md5Hex('a'.repeat(100))).toBe('36a92cc94a9e0fa21f625f8bfb007adf');
  });
  it('Click so\'m matni -> butun tiyin (float yo\'q)', () => {
    expect(somMatniTiyin('100000')).toBe(10_000_000);
    expect(somMatniTiyin('100000.00')).toBe(10_000_000);
    expect(somMatniTiyin('100000.5')).toBe(10_000_050);
    expect(somMatniTiyin('0.07')).toBe(7);
    expect(somMatniTiyin('1e5')).toBeNull();
    expect(somMatniTiyin('-5')).toBeNull();
    expect(somMatniTiyin('10.123')).toBeNull();
    expect(somMatniTiyin('0')).toBeNull();
    expect(tiyinSomMatni(10_000_050)).toBe('100000.50');
  });
});

describe('Payme Merchant API', () => {
  it('sozlanmagan — 503 o\'chirilgan', async () => {
    const r = await paymeIshla(paymeSorov('CheckPerformTransaction', {}), {}, soxtaBaza().rpc);
    expect(r.status).toBe(503);
    expect((await r.json() as any).code).toBe('TOLOV_O_CHIRILGAN');
  });
  it('avtorizatsiya: yo\'q / noto\'g\'ri parol / noto\'g\'ri login — -32504, baza chaqirilmaydi', async () => {
    const b = soxtaBaza();
    for (const h of [null, 'Basic ' + btoa('Paycom:xato'), 'Basic ' + btoa('Boshqa:' + ENV.PAYME_KEY), 'Bearer abc', 'Basic !!!']) {
      const j = await payme(b, 'CheckPerformTransaction', { amount: SUMMA, account: acc }, h);
      expect(j.error.code).toBe(-32504);
      expect(j.error.message).toEqual(expect.objectContaining({ uz: expect.any(String), ru: expect.any(String), en: expect.any(String) }));
    }
    expect(b.hisob.chaqiruv).toEqual([]);
  });
  it('JSON-RPC xatolari: parse, metod, GET', async () => {
    const b = soxtaBaza();
    const buzuq = await (await paymeIshla(new Request('https://qurai.uz/api/tolov/payme', { method: 'POST', headers: { Authorization: AUTH }, body: '{' }), ENV, b.rpc)).json() as any;
    expect(buzuq.error.code).toBe(-32700);
    expect((await payme(b, 'YoqMetod', {})).error.code).toBe(-32601);
    const get = await (await paymeIshla(new Request('https://qurai.uz/api/tolov/payme', { method: 'GET' }), ENV, b.rpc)).json() as any;
    expect(get.error.code).toBe(-32300);
  });
  it('CheckPerformTransaction: summa noto\'g\'ri -31001, buyurtma yo\'q -31050, to\'g\'ri — allow', async () => {
    const b = soxtaBaza();
    expect((await payme(b, 'CheckPerformTransaction', { amount: SUMMA + 1, account: acc })).error.code).toBe(-31001);
    expect((await payme(b, 'CheckPerformTransaction', { amount: SUMMA, account: { order_id: '999' } })).error).toEqual(expect.objectContaining({ code: -31050, data: 'order_id' }));
    expect((await payme(b, 'CheckPerformTransaction', { amount: 1.5, account: acc })).error.code).toBe(-31001);   // tiyin butun bo'lishi shart
    expect((await payme(b, 'CheckPerformTransaction', { amount: SUMMA, account: { order_id: 'abc' } })).error.code).toBe(-31050);
    const ok = await payme(b, 'CheckPerformTransaction', { amount: SUMMA, account: acc });
    expect(ok.result).toEqual({ allow: true }); expect(ok.id).toBe(42);
  });
  it('to\'liq oqim: create (takror bir xil) -> perform ikki marta = bitta kredit -> check -> statement', async () => {
    const b = soxtaBaza();
    const c1 = await payme(b, 'CreateTransaction', { id: 'abc', time: 1700000000000, amount: SUMMA, account: acc });
    expect(c1.result).toEqual({ create_time: 1001, transaction: '1', state: 1 });
    expect((await payme(b, 'CreateTransaction', { id: 'abc', time: 1700000000000, amount: SUMMA, account: acc })).result).toEqual(c1.result);
    expect((await payme(b, 'CreateTransaction', { id: 'abc', time: 1700000000000, amount: SUMMA - 1, account: acc })).error.code).toBe(-31001);
    const p1 = await payme(b, 'PerformTransaction', { id: 'abc' });
    expect(p1.result).toEqual({ transaction: '1', perform_time: 2000, state: 2 });
    const p2 = await payme(b, 'PerformTransaction', { id: 'abc' });
    expect(p2.result).toEqual(p1.result);
    expect(b.hisob.kredit).toBe(1);                         // ikki perform — bitta kredit
    expect((await payme(b, 'CheckTransaction', { id: 'abc' })).result).toEqual({ create_time: 1001, perform_time: 2000, cancel_time: 0, transaction: '1', state: 2, reason: null });
    expect((await payme(b, 'CheckTransaction', { id: 'yoq' })).error.code).toBe(-31003);
    expect((await payme(b, 'PerformTransaction', { id: 'yoq' })).error.code).toBe(-31003);
  });
  it('cancel: bajarilmagan — state -1 (takror o\'sha); bajarilgan — -31007 (kredit qaytarilmaydi)', async () => {
    const b = soxtaBaza();
    await payme(b, 'CreateTransaction', { id: 'x1', time: 1, amount: SUMMA, account: acc });
    const k = await payme(b, 'CancelTransaction', { id: 'x1', reason: 3 });
    expect(k.result).toEqual({ transaction: '1', cancel_time: 3000, state: -1 });
    expect((await payme(b, 'CancelTransaction', { id: 'x1', reason: 9 })).result).toEqual(k.result);
    expect((await payme(b, 'PerformTransaction', { id: 'x1' })).error.code).toBe(-31008);
    expect((await payme(b, 'CheckTransaction', { id: 'x1' })).result).toEqual(expect.objectContaining({ state: -1, reason: 3, cancel_time: 3000 }));
    await payme(b, 'CreateTransaction', { id: 'x2', time: 2, amount: SUMMA, account: acc });
    await payme(b, 'PerformTransaction', { id: 'x2' });
    expect((await payme(b, 'CancelTransaction', { id: 'x2', reason: 5 })).error.code).toBe(-31007);
    expect(b.hisob.kredit).toBe(1);
  });
  it('baza ishlamasa — -32400 (Payme qayta uradi), kredit yo\'q', async () => {
    const j = await (await paymeIshla(paymeSorov('PerformTransaction', { id: 'abc' }), ENV, async () => { throw new Error('RPC_502'); })).json() as any;
    expect(j.error.code).toBe(-32400);
  });
  it('GetStatement: oraliq tekshiruvi va javob shakli', async () => {
    const b = soxtaBaza();
    expect((await payme(b, 'GetStatement', { from: 5, to: 1 })).error.code).toBe(-32600);
    const r: TolovRpc = async () => ({ ok: true, tranzaksiyalar: [{ tashqi_id: 'abc', provayder_vaqt_ms: 7, summa_tiyin: SUMMA, sorov_id: 5, yaratildi_ms: 10, bajarildi_ms: 20, bekor_ms: 0, tr: 3, holat: 'bajarildi', sabab: null }] });
    const j = await (await paymeIshla(paymeSorov('GetStatement', { from: 0, to: 100 }), ENV, r)).json() as any;
    expect(j.result.transactions).toEqual([{ id: 'abc', time: 7, amount: SUMMA, account: { order_id: '5' }, create_time: 10, perform_time: 20, cancel_time: 0, transaction: '3', state: 2, reason: null, receivers: null }]);
  });
});

describe('Click SHOP API', () => {
  const prepare = (o: Record<string, string> = {}) => {
    const b: Record<string, string> = { click_trans_id: '9001', service_id: '777', click_paydoc_id: '55', merchant_trans_id: '5', amount: '100000.00', action: '0', error: '0', error_note: 'Success', sign_time: '2027-01-01 10:00:00', ...o };
    b.sign_string = o.sign_string ?? md5Hex(`${b.click_trans_id}${b.service_id}${ENV.CLICK_SECRET_KEY}${b.merchant_trans_id}${b.amount}${b.action}${b.sign_time}`);
    return b;
  };
  const complete = (prep: string, o: Record<string, string> = {}) => {
    const b: Record<string, string> = { click_trans_id: '9001', service_id: '777', click_paydoc_id: '55', merchant_trans_id: '5', merchant_prepare_id: prep, amount: '100000.00', action: '1', error: '0', error_note: 'Success', sign_time: '2027-01-01 10:01:00', ...o };
    b.sign_string = o.sign_string ?? md5Hex(`${b.click_trans_id}${b.service_id}${ENV.CLICK_SECRET_KEY}${b.merchant_trans_id}${b.merchant_prepare_id}${b.amount}${b.action}${b.sign_time}`);
    return b;
  };
  const yubor = async (baza: ReturnType<typeof soxtaBaza>, bosqich: 'prepare' | 'complete', b: Record<string, string>) =>
    (await clickIshla(new Request('https://qurai.uz/api/tolov/click/' + bosqich, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(b).toString() }), ENV, bosqich, baza.rpc)).json() as Promise<any>;

  it('sozlanmagan — 503', async () => {
    const r = await clickIshla(new Request('https://qurai.uz/x', { method: 'POST', body: '' }), {}, 'prepare', soxtaBaza().rpc);
    expect(r.status).toBe(503);
  });
  it('sign_string mos emas — -1, baza chaqirilmaydi (prepare ham complete ham)', async () => {
    const b = soxtaBaza();
    expect((await yubor(b, 'prepare', prepare({ sign_string: 'x'.repeat(32) }))).error).toBe(-1);
    expect((await yubor(b, 'prepare', { ...prepare(), amount: '1.00' })).error).toBe(-1);                       // summa imzodan keyin o'zgartirilgan
    expect((await yubor(b, 'complete', complete('1', { sign_string: '0'.repeat(32) }))).error).toBe(-1);
    expect((await yubor(b, 'complete', { ...complete('1'), merchant_prepare_id: '2' })).error).toBe(-1);        // prepare id imzoga kiradi
    const imzosiz = prepare(); delete imzosiz.sign_string;
    expect((await yubor(b, 'prepare', imzosiz)).error).toBe(-1);
    expect(b.hisob.chaqiruv).toEqual([]);
  });
  it('prepare: noto\'g\'ri summa -2, buyurtma yo\'q -5, action -3, noto\'g\'ri service -8', async () => {
    const b = soxtaBaza();
    expect((await yubor(b, 'prepare', prepare({ amount: '99999.99' }))).error).toBe(-2);
    expect((await yubor(b, 'prepare', prepare({ amount: 'abc' }))).error).toBe(-2);
    expect((await yubor(b, 'prepare', prepare({ merchant_trans_id: '77' }))).error).toBe(-5);
    expect((await yubor(b, 'prepare', prepare({ action: '1' }))).error).toBe(-3);
    expect((await yubor(b, 'prepare', prepare({ service_id: '1' }))).error).toBe(-8);
  });
  it('prepare -> complete: bitta kredit; takror complete -4; prepare takror o\'sha id', async () => {
    const b = soxtaBaza();
    const p1 = await yubor(b, 'prepare', prepare());
    expect(p1).toEqual({ click_trans_id: '9001', merchant_trans_id: '5', merchant_prepare_id: 1, error: 0, error_note: 'Success' });
    expect((await yubor(b, 'prepare', prepare())).merchant_prepare_id).toBe(1);
    expect((await yubor(b, 'complete', complete('9'))).error).toBe(-6);                                          // prepare id mos emas
    expect((await yubor(b, 'complete', complete('1', { amount: '100000.01' }))).error).toBe(-2);
    const c1 = await yubor(b, 'complete', complete('1'));
    expect(c1).toEqual({ click_trans_id: '9001', merchant_trans_id: '5', merchant_confirm_id: 1, error: 0, error_note: 'Success' });
    expect((await yubor(b, 'complete', complete('1'))).error).toBe(-4);
    expect(b.hisob.kredit).toBe(1);
  });
  it('Click error<0 bilan complete — -9 (bekor), kredit yo\'q', async () => {
    const b = soxtaBaza();
    await yubor(b, 'prepare', prepare());
    expect((await yubor(b, 'complete', complete('1', { error: '-5017' }))).error).toBe(-9);
    expect((await yubor(b, 'complete', complete('1'))).error).toBe(-9);
    expect(b.hisob.kredit).toBe(0);
  });
  it('JSON tanasi ham qabul qilinadi; baza xatosi -7', async () => {
    const b = soxtaBaza();
    const bod = prepare();
    const r = await (await clickIshla(new Request('https://qurai.uz/x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bod) }), ENV, 'prepare', b.rpc)).json() as any;
    expect(r.error).toBe(0);
    const z = await (await clickIshla(new Request('https://qurai.uz/x', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(prepare()).toString() }), ENV, 'prepare', async () => { throw new Error('RPC_500'); })).json() as any;
    expect(z.error).toBe(-7);
  });
});

describe('buyurtma (veb): provayder o\'chirilgan / sessiyasiz', () => {
  it('sessiyasiz — 401', async () => {
    const r = await buyurtmaYarat(new Request('https://qurai.uz/api/tolov/buyurtma', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), ENV, async () => ({}));
    expect(r.status).toBe(401);
  });
});
