/* /api/telefon-tasdiq + Telegram Gateway mijozi (SINTETIK; tarmoq to'liq soxtalashtirilgan). Limitlar/byudjet/bonus qoidalari bazada: supabase/tests/sinov-bonus-himoya-pglite.mjs. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { imzola } from '../_shared/auth';
import { requestPermission, SCOPED_APIS } from '../_shared/permission-policy';
import { sinfla } from '../_shared/bot-himoya';
import { gatewayYoqilgan, kodTekshir, kodYubor, xatoKodi } from '../_shared/telegram-gateway';
import { onRequestGet, onRequestPost } from './telefon-tasdiq';
import { yozishYuki } from './boshqaruv';

const KALIT = 'k'.repeat(32);
const TOKEN = 'gw-token-0123456789';
const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', SESSIYA_KALIT: KALIT, TELEGRAM_GATEWAY_TOKEN: TOKEN };
const cookie = async (id: number | undefined) => 'sess=' + await imzola({ rol: 'boss', foydalanuvchi_id: id, kompaniyalar: [] } as never, KALIT);
type Chaqiruv = { url: string; yuk: Record<string, unknown>; auth?: string };
/** db: RPC nomi -> javob; gw: Gateway metodi -> javob. Barcha chaqiruvlar tartib bilan yig'iladi. */
function mock(db: Record<string, Record<string, unknown>>, gw: Record<string, Record<string, unknown>> = {}) {
  const c: Chaqiruv[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const yuk = JSON.parse(String(init?.body ?? '{}'));
    c.push({ url: String(url), yuk, auth: (init?.headers as Record<string, string> | undefined)?.Authorization });
    if (String(url).startsWith('https://gatewayapi.telegram.org/')) return { ok: true, status: 200, json: async () => gw[String(url).split('/').pop()!] ?? { ok: false, error: 'NO_MOCK' } } as Response;
    const nom = String(url).split('/rpc/')[1];
    return { ok: true, status: 200, json: async () => db[nom] ?? { ok: true } } as Response;
  }));
  return c;
}
const rpcNomlar = (c: Chaqiruv[]) => c.filter((x) => x.url.includes('/rpc/')).map((x) => x.url.split('/rpc/')[1]);
const gwNomlar = (c: Chaqiruv[]) => c.filter((x) => x.url.startsWith('https://gatewayapi')).map((x) => x.url.split('/').pop());
const post = async (body: unknown, o: { env?: Record<string, unknown>; id?: number | undefined; headers?: Record<string, string> } = {}) => onRequestPost({
  request: new Request('https://qurai.uz/api/telefon-tasdiq', { method: 'POST', body: JSON.stringify(body), headers: { Cookie: await cookie(o.id === undefined ? 7 : o.id), 'CF-Connecting-IP': '203.0.113.9', ...(o.headers ?? {}) } }),
  env: o.env ?? ENV, data: {},
} as never);
afterEach(() => vi.unstubAllGlobals());

describe('Telegram Gateway mijozi', () => {
  it('token yo\'q/qisqa: o\'chiq, tarmoqqa chiqilmaydi', async () => {
    expect(gatewayYoqilgan({})).toBe(false); expect(gatewayYoqilgan({ TELEGRAM_GATEWAY_TOKEN: ' ' })).toBe(false); expect(gatewayYoqilgan({ TELEGRAM_GATEWAY_TOKEN: TOKEN })).toBe(true);
    const f = vi.fn();
    expect(await kodYubor({}, '+998901234567', { kodUzunlik: 6, ttl: 300 }, f as never)).toEqual({ ok: false, code: 'SOZLANMAGAN' });
    expect(await kodTekshir({}, 'r', '123456', f as never)).toEqual({ ok: false, code: 'SOZLANMAGAN' });
    expect(f).not.toHaveBeenCalled();
  });
  it('kodYubor: checkSendAbility (haq) -> sendVerificationMessage shu request_id bilan (qo\'shimcha haq yo\'q); Bearer token', async () => {
    const f = vi.fn(async (url: string, _init?: RequestInit) => ({ json: async () => url.endsWith('checkSendAbility') ? { ok: true, result: { request_id: 'REQ1', request_cost: 0.01 } } : { ok: true, result: { request_id: 'REQ1' } } }));
    const r = await kodYubor({ TELEGRAM_GATEWAY_TOKEN: TOKEN }, '+998901234567', { kodUzunlik: 6, ttl: 300, payload: 'u7' }, f as never);
    expect(r).toEqual({ ok: true, requestId: 'REQ1', narx: 0.01 });
    expect(f.mock.calls.map((x) => String(x[0]))).toEqual(['https://gatewayapi.telegram.org/checkSendAbility', 'https://gatewayapi.telegram.org/sendVerificationMessage']);
    expect((f.mock.calls[0][1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer ' + TOKEN });
    expect(JSON.parse(String((f.mock.calls[1][1] as RequestInit).body))).toEqual({ phone_number: '+998901234567', request_id: 'REQ1', code_length: 6, ttl: 300, payload: 'u7' });
  });
  it('kodYubor: Telegram yo\'q raqam -> TELEGRAM_YOQ (yuborish urinilmaydi); token/balans -> GATEWAY_SOZLAMA; tarmoq -> TARMOQ', async () => {
    const yoq = vi.fn(async () => ({ json: async () => ({ ok: false, error: 'PHONE_NUMBER_NOT_OCCUPIED' }) }));
    expect(await kodYubor({ TELEGRAM_GATEWAY_TOKEN: TOKEN }, '+998901234567', { kodUzunlik: 6, ttl: 300 }, yoq as never)).toMatchObject({ ok: false, code: 'TELEGRAM_YOQ' });
    expect(yoq).toHaveBeenCalledTimes(1);
    const tok = vi.fn(async () => ({ json: async () => ({ ok: false, error: 'ACCESS_TOKEN_INVALID' }) }));
    expect(await kodYubor({ TELEGRAM_GATEWAY_TOKEN: TOKEN }, '+998901234567', { kodUzunlik: 6, ttl: 300 }, tok as never)).toMatchObject({ ok: false, code: 'GATEWAY_SOZLAMA' });
    const tarmoq = vi.fn(async () => { throw new Error('net'); });
    expect(await kodYubor({ TELEGRAM_GATEWAY_TOKEN: TOKEN }, '+998901234567', { kodUzunlik: 6, ttl: 300 }, tarmoq as never)).toEqual({ ok: false, code: 'TARMOQ' });
    expect(xatoKodi('SOMETHING_ELSE')).toBe('GATEWAY_XATO');
  });
  it('kodTekshir: code_valid / code_invalid / max / expired', async () => {
    const h = (status: string) => vi.fn(async () => ({ json: async () => ({ ok: true, result: { verification_status: { status } } }) })) as never;
    expect(await kodTekshir({ TELEGRAM_GATEWAY_TOKEN: TOKEN }, 'R', '123456', h('code_valid'))).toEqual({ ok: true, holat: 'togri' });
    expect(await kodTekshir({ TELEGRAM_GATEWAY_TOKEN: TOKEN }, 'R', '123456', h('code_invalid'))).toEqual({ ok: true, holat: 'notogri' });
    expect(await kodTekshir({ TELEGRAM_GATEWAY_TOKEN: TOKEN }, 'R', '123456', h('code_max_attempts_exceeded'))).toEqual({ ok: true, holat: 'urinish_tugadi' });
    expect(await kodTekshir({ TELEGRAM_GATEWAY_TOKEN: TOKEN }, 'R', '123456', h('expired'))).toEqual({ ok: true, holat: 'muddat_otdi' });
  });
});

describe('/api/telefon-tasdiq: darvoza', () => {
  it('SCOPED_APIS da; kompaniya ruxsati yo\'q; kod sinfida (pullik yuborish uchun qattiq tezlik cheklovi)', () => {
    expect(SCOPED_APIS.has('telefon-tasdiq')).toBe(true);
    expect(requestPermission('telefon-tasdiq', 'POST', { amal: 'yubor' }, new URLSearchParams())).toBeNull();
    expect(sinfla('/api/telefon-tasdiq', 'POST')?.sinf).toBe('kod');
  });
  it('sessiyasiz 401; sessiyada foydalanuvchi yo\'q 401; begona origin 403; token yo\'q 503 (bazaga tegilmaydi)', async () => {
    const c = mock({});
    expect((await post({ amal: 'yubor' }, { id: 0 })).status).toBe(401);
    expect((await onRequestGet({ request: new Request('https://qurai.uz/api/telefon-tasdiq'), env: ENV, data: {} } as never)).status).toBe(401);
    expect((await post({ amal: 'yubor' }, { headers: { Origin: 'https://evil.example' } })).status).toBe(403);
    const { TELEGRAM_GATEWAY_TOKEN: _t, ...tokensiz } = ENV; void _t;
    const r = await post({ amal: 'yubor', telefon: '+998901234567' }, { env: tokensiz });
    expect(r.status).toBe(503); expect((await r.json() as { code: string }).code).toBe('YOQILMAGAN');
    expect(c).toHaveLength(0);
  });
  it('GET: holat bazadan, yoqilgan bayrog\'i token bo\'yicha; actor sessiyadan', async () => {
    const c = mock({ t2_token_sinov_holat_v1: { ok: true, bonus: 'kutmoqda', telefon_tasdiqlangan: false, miqdor: 1000 } });
    const r = await onRequestGet({ request: new Request('https://qurai.uz/api/telefon-tasdiq?actor_id=999', { headers: { Cookie: await cookie(7) } }), env: ENV, data: {} } as never);
    const j = await r.json() as { yoqilgan: boolean; holat: { bonus: string } };
    expect(r.status).toBe(200); expect(j.yoqilgan).toBe(true); expect(j.holat.bonus).toBe('kutmoqda');
    expect(c[0].yuk).toEqual({ p_actor_id: 7 });
  });
});

describe('/api/telefon-tasdiq: yuborish (limitlar va byudjet bazada, bu yerda ular rad etganda Gateway chaqirilmaydi)', () => {
  it.each(['LIMIT_IP', 'LIMIT_TELEFON', 'LIMIT_HISOB', 'LIMIT_KUNLIK', 'TELEFON_BAND', 'ALLAQACHON_TASDIQLANGAN'])('baza %s desa: 4xx, Telegram Gateway (pullik) CHAQIRILMAYDI', async (code) => {
    const c = mock({ t2_telefon_gateway_boshla_v1: { ok: false, code } });
    const r = await post({ amal: 'yubor', telefon: '+998 90 123 45 67' });
    expect(r.status).toBeGreaterThanOrEqual(400); expect(r.status).toBeLessThan(500);
    expect((await r.json() as { code: string }).code).toBe(code);
    expect(gwNomlar(c)).toEqual([]);
  });
  it('noto\'g\'ri telefon: bazaga ham, Gatewayga ham chiqilmaydi', async () => {
    const c = mock({});
    expect((await post({ amal: 'yubor', telefon: '12345' })).status).toBe(400);
    expect(c).toHaveLength(0);
  });
  it('muvaffaqiyat: rezerv -> checkSendAbility -> sendVerificationMessage(request_id) -> yozuv(yuborildi); actor/IP xesh; telefon E.164', async () => {
    const c = mock({ t2_telefon_gateway_boshla_v1: { ok: true, log_id: 5, kod_uzunlik: 6, ttl: 300 }, t2_telefon_gateway_yozuv_v1: { ok: true } },
      { checkSendAbility: { ok: true, result: { request_id: 'RQ', request_cost: 0.01 } }, sendVerificationMessage: { ok: true, result: { request_id: 'RQ' } } });
    const r = await post({ amal: 'yubor', telefon: '90 123 45 67' });
    expect(r.status).toBe(200);
    expect(rpcNomlar(c)).toEqual(['t2_telefon_gateway_boshla_v1', 't2_telefon_gateway_yozuv_v1']);
    expect(gwNomlar(c)).toEqual(['checkSendAbility', 'sendVerificationMessage']);
    const boshla = c.find((x) => x.url.includes('boshla'))!.yuk;
    expect(boshla.p_actor_id).toBe(7); expect(boshla.p_telefon).toBe('+998901234567'); expect(String(boshla.p_ip_belgi)).toMatch(/^[0-9a-f]{16}$/); expect(JSON.stringify(boshla)).not.toContain('203.0.113.9');
    expect(c.find((x) => x.url.includes('yozuv'))!.yuk).toMatchObject({ p_log_id: 5, p_holat: 'yuborildi', p_request_id: 'RQ' });
  });
  it('Telegram yo\'q raqam: so\'rov byudjetdan qaytariladi (yozuv holat=xato), foydalanuvchiga muqobil xabar', async () => {
    const c = mock({ t2_telefon_gateway_boshla_v1: { ok: true, log_id: 9, kod_uzunlik: 6, ttl: 300 }, t2_telefon_gateway_yozuv_v1: { ok: true } }, { checkSendAbility: { ok: false, error: 'PHONE_NUMBER_NOT_OCCUPIED' } });
    const r = await post({ amal: 'yubor', telefon: '+998901234567' });
    expect(r.status).toBe(422); expect((await r.json() as { code: string }).code).toBe('TELEGRAM_YOQ');
    expect(c.find((x) => x.url.includes('yozuv'))!.yuk).toMatchObject({ p_log_id: 9, p_holat: 'xato' });
    expect(gwNomlar(c)).toEqual(['checkSendAbility']);
  });
  it('takroriy operation_id (baza takror=true): Gateway qayta chaqirilmaydi', async () => {
    const c = mock({ t2_telefon_gateway_boshla_v1: { ok: true, takror: true, log_id: 5, holat: 'yuborildi' } });
    const r = await post({ amal: 'yubor', telefon: '+998901234567', operation_id: '11111111-1111-4111-8111-111111111111' });
    expect(r.status).toBe(200); expect(gwNomlar(c)).toEqual([]);
    expect(c[0].yuk.p_operation_id).toBe('11111111-1111-4111-8111-111111111111');
  });
});

describe('/api/telefon-tasdiq: Telegram bot yo\'li (Gateway tokenisiz ham ishlaydi, bepul)', () => {
  const BOT = { ...ENV, KIRISH_TELEGRAM_YOQILGAN: '1', TELEGRAM_BOT_TOKEN: '123456:ABCDEFGHIJKLMNOPQRSTUV', TELEGRAM_BOT_USERNAME: 'qurai_test_bot' };
  const { TELEGRAM_GATEWAY_TOKEN: _g, ...GWSIZ } = BOT; void _g;
  const NONCE = 'kirish_' + 'a'.repeat(32), SIR = 's'.repeat(32);
  it('GET: telegram_yoqilgan bayrog\'i bot sozlamasidan, yoqilgan (Gateway) tokendan alohida', async () => {
    mock({ t2_token_sinov_holat_v1: { ok: true, bonus: 'kutmoqda', miqdor: 1000 } });
    const get = async (env: Record<string, unknown>) => await (await onRequestGet({ request: new Request('https://qurai.uz/api/telefon-tasdiq', { headers: { Cookie: await cookie(7) } }), env, data: {} } as never)).json() as { yoqilgan: boolean; telegram_yoqilgan: boolean };
    expect(await get(GWSIZ)).toMatchObject({ yoqilgan: false, telegram_yoqilgan: true });
    expect(await get(ENV)).toMatchObject({ yoqilgan: true, telegram_yoqilgan: false });
    expect(await get({ ...ENV, KIRISH_TELEGRAM_YOQILGAN: '1' })).toMatchObject({ telegram_yoqilgan: false });   // bot tokeni yo'q
  });
  it('tg_boshla: bot o\'chiq bo\'lsa 503 va bazaga tegilmaydi', async () => {
    const c = mock({});
    const r = await post({ amal: 'tg_boshla' }, { env: ENV });
    expect(r.status).toBe(503); expect((await r.json() as { code: string }).code).toBe('YOQILMAGAN');
    expect(c).toHaveLength(0);
  });
  it('tg_boshla: Gateway tokenisiz ham ishlaydi; actor sessiyadan; nonce/sir faqat XESH holida bazaga; havola botga', async () => {
    const c = mock({ t2_tg_dokaz_boshla_v1: { ok: true, tugaydi: '2026-12-15T10:00:00Z' } });
    const r = await post({ amal: 'tg_boshla', p_actor_id: 999 }, { env: GWSIZ });
    const j = await r.json() as { ok: boolean; nonce: string; sir: string; belgi: string; havola: string };
    expect(r.status).toBe(200); expect(j.ok).toBe(true);
    expect(j.havola).toContain('https://t.me/qurai_test_bot?start=' + encodeURIComponent(j.nonce));
    expect(j.belgi).toMatch(/^\d{4}$/);
    const yuk = c[0].yuk as { p_actor_id: number; p_nonce_xesh: string; p_brauzer_xesh: string };
    expect(yuk.p_actor_id).toBe(7);
    expect(yuk.p_nonce_xesh).toMatch(/^[0-9a-f]{64}$/); expect(yuk.p_brauzer_xesh).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(yuk)).not.toContain(j.nonce); expect(JSON.stringify(yuk)).not.toContain(j.sir);
    expect(gwNomlar(c)).toEqual([]);   // pullik Gateway chaqirilmaydi
  });
  it('tg_boshla: baza LIMIT desa 429', async () => {
    mock({ t2_tg_dokaz_boshla_v1: { ok: false, code: 'LIMIT' } });
    expect((await post({ amal: 'tg_boshla' }, { env: GWSIZ })).status).toBe(429);
  });
  it('tg_holat: nonce/sir formati noto\'g\'ri — 404, bazaga chiqilmaydi', async () => {
    const c = mock({});
    expect((await post({ amal: 'tg_holat', nonce: 'x', sir: 'y' }, { env: GWSIZ })).status).toBe(404);
    expect(c).toHaveLength(0);
  });
  it('tg_holat: kutmoqda -> kutmoqda; tayyor -> telefon yozildi va haqiqiy bonus holati qaytadi', async () => {
    mock({ t2_telefon_telegram_tasdiqla_v1: { ok: true, holat: 'kutmoqda' } });
    expect(await (await post({ amal: 'tg_holat', nonce: NONCE, sir: SIR }, { env: GWSIZ })).json()).toEqual({ ok: true, holat: 'kutmoqda' });
    const c = mock({ t2_telefon_telegram_tasdiqla_v1: { ok: true, holat: 'tayyor', telefon: '+998901234567', bonus: 'berildi' } });
    expect(await (await post({ amal: 'tg_holat', nonce: NONCE, sir: SIR }, { env: GWSIZ })).json()).toEqual({ ok: true, holat: 'tayyor', telefon_tasdiqlangan: true, bonus: 'berildi' });
    expect((c[0].yuk as { p_actor_id: number }).p_actor_id).toBe(7);
  });
  it('tg_holat: bonus=keyin bo\'lsa oddiy yo\'l (shaxsiy ish joyini ta\'minlash) chaqiriladi', async () => {
    const c = mock({ t2_telefon_telegram_tasdiqla_v1: { ok: true, holat: 'tayyor', bonus: 'keyin' }, t2_kompaniya_shaxsiy_ta_minla_v1: { ok: true }, t2_token_sinov_holat_v1: { ok: true, bonus: 'berilgan' } });
    expect((await (await post({ amal: 'tg_holat', nonce: NONCE, sir: SIR }, { env: GWSIZ })).json() as { bonus: string }).bonus).toBe('berilgan');
    expect(rpcNomlar(c)).toContain('t2_kompaniya_shaxsiy_ta_minla_v1');
  });
  it.each([['TELEFON_BAND', 409], ['TELEFON_BOSHQA', 409], ['MUDDATI_OTGAN', 410], ['TOPILMADI', 404], ['LIMIT', 429]])('tg_holat: baza %s -> %i (bonus va\'dasi yo\'q)', async (code, status) => {
    mock({ t2_telefon_telegram_tasdiqla_v1: { ok: false, code } });
    const r = await post({ amal: 'tg_holat', nonce: NONCE, sir: SIR }, { env: GWSIZ });
    expect(r.status).toBe(status); expect((await r.json() as { code: string; bonus?: string }).bonus).toBeUndefined();
  });
  it('gateway amallari (yubor/tasdiq) tokensiz hamon 503 (bot yo\'li bundan mustaqil)', async () => {
    const c = mock({});
    expect((await post({ amal: 'yubor', telefon: '+998901234567' }, { env: GWSIZ })).status).toBe(503);
    expect(c).toHaveLength(0);
  });
});

describe('superadmin: bonus bekor/ber va sozlama yuklari (/api/boshqaruv)', () => {
  const OP = '22222222-2222-4222-8222-222222222222';
  it('sinov_amal: sabab (>=3) va operation_id majburiy; faqat bekor/ber; yuk daftar funksiyasiga mos', () => {
    expect(yozishYuki('sinov_amal', { foydalanuvchi_id: 5, bonus_amal: 'bekor', sabab: 'fermer', operation_id: OP })).toEqual({ p_foydalanuvchi_id: 5, p_amal: 'bekor', p_sabab: 'fermer', p_operation_id: OP });
    for (const bad of [{ bonus_amal: 'ochir' }, { sabab: 'x' }, { operation_id: 'yoq' }, { foydalanuvchi_id: 0 }]) {
      expect(typeof yozishYuki('sinov_amal', { foydalanuvchi_id: 5, bonus_amal: 'ber', sabab: 'sabab bor', operation_id: OP, ...bad })).toBe('string');
    }
  });
  it('sinov_sozlama_saqla: kalit/qiymat/operation_id', () => {
    expect(yozishYuki('sinov_sozlama_saqla', { kalit: 'kunlik_limit', qiymat: 150, operation_id: OP })).toEqual({ p_kalit: 'kunlik_limit', p_qiymat: 150, p_operation_id: OP });
    expect(typeof yozishYuki('sinov_sozlama_saqla', { kalit: 'KUNLIK', qiymat: 150, operation_id: OP })).toBe('string');
  });
});

describe('/api/telefon-tasdiq: kodni tasdiqlash va bonus', () => {
  const dbOk = { t2_telefon_gateway_kod_v1: { ok: true, log_id: 5, request_id: 'RQ', telefon: '+998901234567' } };
  it('kod formati: 4–8 raqam, aks holda hech narsa chaqirilmaydi', async () => {
    const c = mock(dbOk);
    expect((await post({ amal: 'tasdiq', kod: '12ab' })).status).toBe(400);
    expect(c).toHaveLength(0);
  });
  it('noto\'g\'ri kod: telefon yozilmaydi (tasdiqla chaqirilmaydi), bonus yo\'q', async () => {
    const c = mock(dbOk, { checkVerificationStatus: { ok: true, result: { verification_status: { status: 'code_invalid' } } } });
    const r = await post({ amal: 'tasdiq', kod: '123456' });
    expect(r.status).toBe(400); expect((await r.json() as { code: string }).code).toBe('KOD_XATO');
    expect(rpcNomlar(c)).toEqual(['t2_telefon_gateway_kod_v1']);
  });
  it('to\'g\'ri kod: tasdiqla RPC chaqiriladi, bonus holati qaytadi (pul hisobi yo\'q: faqat baza natijasi)', async () => {
    const c = mock({ ...dbOk, t2_telefon_gateway_tasdiqla_v1: { ok: true, telefon: '+998901234567', bonus: 'berildi' } }, { checkVerificationStatus: { ok: true, result: { verification_status: { status: 'code_valid' } } } });
    const r = await post({ amal: 'tasdiq', kod: '123456' });
    expect(await r.json()).toEqual({ ok: true, telefon_tasdiqlangan: true, bonus: 'berildi' });
    expect(rpcNomlar(c)).toEqual(['t2_telefon_gateway_kod_v1', 't2_telefon_gateway_tasdiqla_v1']);
    expect(c.find((x) => x.url.includes('checkVerificationStatus'))!.yuk).toEqual({ request_id: 'RQ', code: '123456' });
    expect(c.find((x) => x.url.includes('tasdiqla'))!.yuk).toEqual({ p_actor_id: 7, p_log_id: 5 });
  });
  it('telefon boshqa akkauntda bonus olgan: baza rad desa bonus=rad, akkaunt ishlayveradi (xato emas)', async () => {
    mock({ ...dbOk, t2_telefon_gateway_tasdiqla_v1: { ok: true, bonus: 'rad' } }, { checkVerificationStatus: { ok: true, result: { verification_status: { status: 'code_valid' } } } });
    const j = await (await post({ amal: 'tasdiq', kod: '123456' })).json() as { ok: boolean; bonus: string };
    expect(j.ok).toBe(true); expect(j.bonus).toBe('rad');
  });
  it('ushlangan yozuv yo\'q (bonus=keyin): oddiy yo\'l — shaxsiy ish joyini ta\'minlash chaqiriladi', async () => {
    const c = mock({ ...dbOk, t2_telefon_gateway_tasdiqla_v1: { ok: true, bonus: 'keyin' }, t2_kompaniya_shaxsiy_ta_minla_v1: { ok: true }, t2_token_sinov_holat_v1: { ok: true, bonus: 'berilgan' } },
      { checkVerificationStatus: { ok: true, result: { verification_status: { status: 'code_valid' } } } });
    const j = await (await post({ amal: 'tasdiq', kod: '123456' })).json() as { bonus: string };
    expect(j.bonus).toBe('berilgan');
    expect(rpcNomlar(c)).toContain('t2_kompaniya_shaxsiy_ta_minla_v1');
  });
  it('urinishlar tugadi / faol so\'rov yo\'q: 429/404 va Gatewayga chiqilmaydi', async () => {
    let c = mock({ t2_telefon_gateway_kod_v1: { ok: false, code: 'LIMIT_URINISH' } });
    expect((await post({ amal: 'tasdiq', kod: '123456' })).status).toBe(429); expect(gwNomlar(c)).toEqual([]);
    c = mock({ t2_telefon_gateway_kod_v1: { ok: false, code: 'TOPILMADI' } });
    expect((await post({ amal: 'tasdiq', kod: '123456' })).status).toBe(404); expect(gwNomlar(c)).toEqual([]);
  });
});
