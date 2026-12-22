import { describe, expect, it, vi } from 'vitest';
import type { RpcNatija } from '../agent-rpc';
import { yukHolatAnswer, yukHolatIntent } from './logistics';
import { readToolCall } from './read-tools';
import { jarvisText } from './reply-language';

const men = (permissions = ['procurement.read'], kompaniya = 17): RpcNatija => ({ ok: true, status: 200, data: {
  context_kompaniyalar: [{ kompaniya_id: kompaniya, effective_role: 'taminot', permissions }],
} });
const scope = { actor: 5, company: 17, question: '', history: [], objectId: null, text: jarvisText() };
const javob = (data: Record<string, unknown>, status = 200): RpcNatija => ({ ok: status === 200 && data.ok !== false, status, data });

describe('yukHolatIntent', () => {
  it('ro‘yxat va bitta yuk so‘rovi', () => {
    expect(yukHolatIntent('Yuklar holati')).toEqual({ yukId: null });
    expect(yukHolatIntent('Yuk #12 holati')).toEqual({ yukId: 12 });
    expect(yukHolatIntent('Груз №7 где сейчас?')).toEqual({ yukId: 7 });
  });
  it('yozuv, ombor va yuksiz savollar — null', () => {
    expect(yukHolatIntent('Yangi yuk yarat')).toBeNull();
    expect(yukHolatIntent('Yukni bekor qil')).toBeNull();
    expect(yukHolatIntent('Ombor qoldig‘i holati')).toBeNull();
    expect(yukHolatIntent('Smeta holati')).toBeNull();
  });
  it('read-tools orqali ham yo‘naltiriladi', () => {
    expect(readToolCall('yuk_holat', 'Yuk #12 holati')).not.toBeNull();
    expect(readToolCall('yuk_holat', 'Yuklar holati')).not.toBeNull();
  });
});

describe('yukHolatAnswer — chegara tekshiruvi', () => {
  it('procurement.read yo‘q — rad, RPC chaqirilmaydi', async () => {
    const rpc = vi.fn();
    expect(await yukHolatAnswer(rpc, scope, { yukId: null }, men(['smeta.read']))).toMatchObject({ rad: true });
    expect(await yukHolatAnswer(rpc, scope, { yukId: null }, men(['procurement.read'], 39))).toMatchObject({ rad: true });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('faqat {ok:true} javob (ikkala RPC) — noma’lum, 0 emas', async () => {
    const rpc = vi.fn(async () => javob({ ok: true }));
    const a = await yukHolatAnswer(rpc, scope, { yukId: null }, men());
    expect(a.javob).toMatch(/noma’lum/);
    expect(a.javob).not.toMatch(/\b0\b/);
    const b = await yukHolatAnswer(rpc, scope, { yukId: 12 }, men());
    expect(b.javob).toMatch(/noma’lum/);
  });
  it('kompaniya va aktor RPC ga aniq beriladi; ro‘yxat holat bo‘yicha sanaladi, narx/telefon chiqmaydi', async () => {
    const rpc = vi.fn(async () => javob({ ok: true, yuklar: [
      { id: 1, holat: 'yolda', narx: 1500000, telefon: '+998900000000' }, { id: 2, holat: 'yolda' }, { id: 3, holat: 'elon' }, { id: 4, holat: 'g‘alati' },
    ] }));
    const a = await yukHolatAnswer(rpc, scope, { yukId: null }, men());
    expect(rpc).toHaveBeenCalledWith('t2_yb_ol_v1', expect.objectContaining({ p_kompaniya_id: 17, p_actor_id: 5, p_bolim: 'yuklarim' }));
    expect(a.javob).toContain('yo‘lda: 2');
    expect(a.javob).toContain('e’lon qilingan: 1');
    expect(a.javob).toContain('noma’lum holat: 1');
    expect(a.javob).not.toMatch(/1500000|1 500 000|\+998/);
  });
  it('bitta yuk: qadam va signal; koordinata/kod chiqmaydi', async () => {
    const rpc = vi.fn(async () => javob({ ok: true, yuk_holat: 'yolda', bron: { qadam: 'yuklandi', kod: '4321' }, joy: { soniya_oldin: 600, lat: 41.3, lng: 69.2 }, qabul_so_rov: false }));
    const a = await yukHolatAnswer(rpc, scope, { yukId: 12 }, men());
    expect(rpc).toHaveBeenCalledWith('t2_yb_p2_ega_kuzat_v1', { p_kompaniya_id: 17, p_actor_id: 5, p_yuk_id: 12 });
    expect(a.javob).toContain('yuklandi');
    expect(a.javob).toContain('10 daqiqa');
    expect(a.javob).not.toMatch(/4321|41\.3|69\.2/);
  });
  it('YUK_TOPILMADI — topilmadi; 403 — rad; tarmoq xatosi — noma’lum', async () => {
    expect((await yukHolatAnswer(async () => javob({ ok: false, code: 'YUK_TOPILMADI' }, 400), scope, { yukId: 9 }, men())).javob).toMatch(/topilmadi/);
    expect(await yukHolatAnswer(async () => javob({ ok: false }, 403), scope, { yukId: 9 }, men())).toMatchObject({ rad: true });
    expect((await yukHolatAnswer(async () => { throw new Error('tarmoq'); }, scope, { yukId: null }, men())).javob).toMatch(/noma’lum/);
  });
});
