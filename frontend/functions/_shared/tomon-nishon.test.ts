import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { qarshiTomonKalitlari, TOMON_OQISH, TOMON_YOZISH } from './tomon-nishon';

const q = (s = '') => new URLSearchParams(s);
const k = (api: string, m: string, b: Record<string, unknown>, s: URLSearchParams, yozish: string | undefined = '1') => [...qarshiTomonKalitlari(api, m, b, s, yozish)];
describe('qarshi tomon yozuvi: aniq ro‘yxat (tomon, laboratoriya)', () => {
  it('ro‘yxatdagi amal va bo‘limda faqat ko‘rsatilgan kalit', () => {
    expect(k('tomon', 'POST', { kompaniya_id: 7, amal: 'tolov_xabar', obyekt_id: 2 }, q())).toEqual(['obyekt_id']);
    expect(k('tomon', 'GET', {}, q('bolim=izohlar&kompaniya_id=7&akt_id=2'))).toEqual(['akt_id']);
    expect(k('laboratoriya', 'POST', { kompaniya_id: '7', amal: 'protokol_yukla' }, q())).toEqual(['obyekt_id', 'qator_id']);
  });
  it('ro‘yxatda yo‘q amal, o‘z obyektida qilinadigan amal va noma‘lum nom: umumiy qoida', () => {
    for (const amal of ['sub_topshir', 'ulash', 'vakolat_ber', 'texnika_ijara_yarat', 'yangi_amal', 'constructor', '__proto__', undefined, ['tolov_xabar']]) expect(k('tomon', 'POST', { kompaniya_id: 7, amal }, q())).toEqual([]);
    expect(k('laboratoriya', 'POST', { kompaniya_id: 7, amal: 'sorov_yarat' }, q())).toEqual([]);
    for (const bolim of ['sub_boshqaruv', 'ulashlar', 'f2_tekshiruv', 'aosr_qamrov']) expect(k('tomon', 'GET', {}, q(`bolim=${bolim}&kompaniya_id=7`))).toEqual([]);
  });
  it('kompaniyasiz, ikki xil yoki yaroqsiz kompaniya, takror bo‘lim, boshqa metod: umumiy qoida', () => {
    for (const s of ['bolim=hajm&obyekt_id=2', 'bolim=hajm&kompaniya_id=7&kompaniya_id=8', 'bolim=hajm&bolim=ulashlar&kompaniya_id=7', 'bolim=hajm&kompaniya_id=7x']) expect(k('tomon', 'GET', {}, q(s))).toEqual([]);
    expect(k('tomon', 'POST', { kompaniya_id: 7, amal: 'tolov_xabar' }, q('kompaniya_id=8'))).toEqual([]);
    expect(k('tomon', 'POST', { kompaniya_id: [7, 8], amal: 'tolov_xabar' }, q())).toEqual([]);
    expect(k('tomon', 'POST', { amal: 'tolov_xabar' }, q())).toEqual([]);
    expect(k('tomon', 'PUT', { kompaniya_id: 7, amal: 'tolov_xabar' }, q())).toEqual([]);
  });
  it('boshqa hech bir eshikka tegishli emas; xodim, hujjat va loyiha kaliti hech qachon ochilmaydi', () => {
    for (const api of ['sb', 'sb-yoz', 'hujjat-ol', 'hujjat-nazorat', 'bitim', 'company']) expect(k(api, 'POST', { kompaniya_id: 7, amal: 'tolov_xabar' }, q())).toEqual([]);
    const hamma = [TOMON_YOZISH, TOMON_OQISH].flatMap((r) => Object.values(r)).flatMap((r) => Object.values(r)).flat();
    expect([...new Set(hamma)].sort()).toEqual(['akt_id', 'obyekt_id', 'qator_id']);
  });
  it('yozish kaliti: faqat "1" ochadi, qolgan hamma holatda yopiq; o‘qishga ta’sir qilmaydi', () => {
    for (const holat of [undefined, '', '0', 'true', ' 1', '01', 'yoq']) {
      for (const [api, r] of Object.entries(TOMON_YOZISH)) for (const amal of Object.keys(r)) expect([...qarshiTomonKalitlari(api, 'POST', { kompaniya_id: 7, amal }, q(), holat)], `${amal} ${holat}`).toEqual([]);
      for (const [api, r] of Object.entries(TOMON_OQISH)) for (const [bolim, kalitlar] of Object.entries(r)) expect([...qarshiTomonKalitlari(api, 'GET', {}, q(`bolim=${bolim}&kompaniya_id=7`), holat)]).toEqual([...kalitlar]);
    }
    for (const [api, r] of Object.entries(TOMON_YOZISH)) for (const [amal, kalitlar] of Object.entries(r)) expect(k(api, 'POST', { kompaniya_id: 7, amal }, q())).toEqual([...kalitlar]);
  });
  it('saytda kalit yopiq (wrangler.toml): egasi ruxsat berganda shu qator bilan birga o‘zgaradi', () => {
    expect(/^HAMKOR_YOZISH = "(.*)"$/m.exec(readFileSync(resolve(process.cwd(), 'wrangler.toml'), 'utf8'))?.[1]).toBe('0');
  });
});
