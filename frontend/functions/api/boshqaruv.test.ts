import { describe, expect, it } from 'vitest';
import { oyBoshi, yozishYuki } from './boshqaruv';

// Boshqaruv shlyuzi faqat sanab o'tilgan amallarni va tekshirilgan parametrlarni uzatadi (actor — sessiyadan, alohida).
describe('boshqaruv shlyuzi — yozish yuki', () => {
  it('xarajat: oy → oyning 1-kuni, summa bo‘sh → null (noma’lum), manfiy/yot manba/uuidsiz rad', () => {
    const op = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(yozishYuki('xarajat_saqla', { oy: '2026-12', manba: 'claude_obuna', nom: ' Claude Max ', summa: '', valyuta: 'USD', izoh: 'x', operation_id: op }))
      .toEqual({ p_oy: '2026-12-01', p_manba: 'claude_obuna', p_nom: 'Claude Max', p_summa: null, p_valyuta: 'USD', p_izoh: 'x', p_operation_id: op });
    expect(yozishYuki('xarajat_saqla', { oy: '2026-12', manba: 'boshqa', nom: 'Domen', summa: 120000, valyuta: 'UZS', operation_id: op })).toMatchObject({ p_summa: 120000, p_izoh: null });
    expect(yozishYuki('xarajat_saqla', { oy: '2026-12', manba: 'boshqa', nom: 'Domen', summa: -1, valyuta: 'UZS', operation_id: op })).toMatch(/summa/);
    expect(yozishYuki('xarajat_saqla', { oy: '2026-13', manba: 'boshqa', nom: 'Domen', valyuta: 'UZS', operation_id: op })).toMatch(/oy/);
    expect(yozishYuki('xarajat_saqla', { oy: '2026-12', manba: 'aws; drop', nom: 'x', valyuta: 'USD', operation_id: op })).toMatch(/manba/);
    expect(yozishYuki('xarajat_saqla', { oy: '2026-12', manba: 'boshqa', nom: 'x', valyuta: 'EUR', operation_id: op })).toMatch(/valyuta/);
    expect(yozishYuki('xarajat_saqla', { oy: '2026-12', manba: 'boshqa', nom: 'x', valyuta: 'USD' })).toMatch(/operation_id/);
    expect(oyBoshi('2026-11')).toBe('2026-11-01');
    expect(oyBoshi("2026-11'; drop")).toBeNull();
  });

  it('billing saga: operator qarori — uuid, qaror va sabab majburiy', () => {
    const op = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(yozishYuki('token_saga_hal', { sarf_operation_id: op, qaror: 'qaytar', sabab: '  natija kelmadi ', p_actor_id: 1 }))
      .toEqual({ p_sarf_operation_id: op, p_qaror: 'qaytar', p_sabab: 'natija kelmadi' });
    expect(yozishYuki('token_saga_hal', { sarf_operation_id: op, qaror: 'ochir', sabab: 'xxx' })).toMatch(/qaror/);
    expect(yozishYuki('token_saga_hal', { sarf_operation_id: op, qaror: 'yakunlandi', sabab: 'x' })).toMatch(/sabab/);
    expect(yozishYuki('token_saga_hal', { sarf_operation_id: '1; drop', qaror: 'qaytar', sabab: 'xxx' })).toMatch(/sarf_operation_id/);
  });

  it('obuna pulti (egasi 18.12): reja narxi/limiti, so\'rov qarori, berish, bekor — tekshirilgan yuk', () => {
    const op = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(yozishYuki('obuna_reja_saqla', { kod: 'pro', nom: ' Pro ', daraja: 'shaxsiy', oylik_som: '', yillik_som: 900000, limit_5soat: 100, limit_hafta: null,
      narx_belgilandi: false, imkoniyatlar: ['AI'], operation_id: op, p_actor_id: 1 }))
      .toEqual({ p_kod: 'pro', p_nom: 'Pro', p_daraja: 'shaxsiy', p_tavsif: null, p_oylik_som: null, p_yillik_som: 900000, p_limit_5soat: 100, p_limit_hafta: null,
        p_narx_belgilandi: false, p_imkoniyatlar: ['AI'], p_faol: true, p_operation_id: op });
    expect(yozishYuki('obuna_reja_saqla', { kod: 'pro', nom: 'Pro', limit_5soat: -1, operation_id: op })).toMatch(/kod/);
    expect(yozishYuki('obuna_reja_saqla', { kod: 'Pro; drop', nom: 'Pro', operation_id: op })).toMatch(/kod/);
    expect(yozishYuki('obuna_sorov_hal', { sorov_id: 4, qaror: 'tasdiqlandi', operation_id: op })).toMatchObject({ p_sorov_id: 4, p_qaror: 'tasdiqlandi', p_operation_id: op });
    expect(yozishYuki('obuna_sorov_hal', { sorov_id: 4, qaror: 'ochir', operation_id: op })).toMatch(/qaror/);
    expect(yozishYuki('obuna_ber', { reja_kod: 'jamoa_pro', kompaniya_id: 3, davr: 'yillik', orinlar: 5, operation_id: op }))
      .toEqual({ p_reja_kod: 'jamoa_pro', p_kompaniya_id: 3, p_foydalanuvchi_id: null, p_davr: 'yillik', p_orinlar: 5, p_operation_id: op });
    expect(yozishYuki('obuna_ber', { reja_kod: 'pro', davr: 'oylik', operation_id: op })).toMatch(/kompaniya_id yoki foydalanuvchi_id/);
    expect(yozishYuki('obuna_bekor', { obuna_id: 9, sabab: 'xa', operation_id: op })).toMatch(/sabab/);
  });

  it('obuna tarif tahriri (egasi 18.12): barcha parametr bitta yukda; bo\'sh = noma\'lum, yuk bo\'sh bo\'lsa rad', () => {
    const op = '11111111-1111-4111-8111-111111111111';
    const asos = { kod: 'sinov', nom: ' Sinov ', oylik_usd: '7', yillik_usd: '', limit_5soat: '10', limit_hafta: 30, narx_belgilandi: true, imkoniyatlar: ['a', ' '], operation_id: op };
    expect(yozishYuki('obuna_tarif_saqla', asos)).toEqual({ p_operation_id: op, p_tarif: { kod: 'sinov', yangi: false, daraja: null, nom: 'Sinov', tavsif: null, oylik_usd: 7, yillik_usd: null,
      limit_5soat: 10, limit_hafta: 30, tartib: null, narx_belgilandi: true, faol: true, imkoniyatlar: ['a'], yuk: [] } });
    expect(yozishYuki('obuna_tarif_saqla', { ...asos, yuk: [{ ulchov: 'azo', kvota: '3', qadam: 1, qadam_usd: 0 }] })).toMatchObject({ p_tarif: { yuk: [{ ulchov: 'azo', kvota: 3, qadam: 1, qadam_usd: 0 }] } });
    expect(yozishYuki('obuna_tarif_saqla', { ...asos, yuk: [{ ulchov: 'azo', kvota: '', qadam: 1, qadam_usd: 1 }] })).toMatch(/yuk/);
    expect(yozishYuki('obuna_tarif_saqla', { ...asos, limit_hafta: -1 })).toMatch(/limit/);
    expect(yozishYuki('obuna_tarif_saqla', { ...asos, yangi: true })).toMatch(/kod/);
  });

  it('obuna USD pulti (egasi 18.12): narx (USD), yuk narxi/kvotasi, limit koeffitsiyenti — tekshirilgan yuk', () => {
    const op = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(yozishYuki('obuna_narx_saqla', { kod: 'oddiy', oylik_usd: '5', yillik_usd: '', limit_5soat: null, narx_belgilandi: true, faol: false, operation_id: op }))
      .toEqual({ p_kod: 'oddiy', p_oylik_usd: 5, p_yillik_usd: null, p_limit_asos_usd: null, p_limit_5soat: null, p_limit_hafta: null, p_narx_belgilandi: true, p_operation_id: op, p_faol: false });
    expect(yozishYuki('obuna_narx_saqla', { kod: 'oddiy', operation_id: op })).toMatchObject({ p_oylik_usd: null, p_narx_belgilandi: false, p_faol: null });
    expect(yozishYuki('obuna_narx_saqla', { kod: 'oddiy', oylik_usd: -1, operation_id: op })).toMatch(/USD/);
    expect(yozishYuki('obuna_yuk_saqla', { kod: 'jamoa_oddiy', ulchov: 'disk_mb', kvota: 1000, qadam: 500, qadam_usd: 1.5, operation_id: op }))
      .toEqual({ p_kod: 'jamoa_oddiy', p_ulchov: 'disk_mb', p_kvota: 1000, p_qadam: 500, p_qadam_usd: 1.5, p_operation_id: op });
    expect(yozishYuki('obuna_yuk_saqla', { kod: 'jamoa_oddiy', ulchov: 'gb', kvota: 1, qadam: 1, qadam_usd: 1, operation_id: op })).toMatch(/ulchov/);
    expect(yozishYuki('obuna_yuk_saqla', { kod: 'jamoa_oddiy', ulchov: 'azo', kvota: 1, qadam: 0, qadam_usd: 1, operation_id: op })).toMatch(/qadam/);
    expect(yozishYuki('obuna_sozlama_saqla', { k: 1.5, hafta_oy: 4.33, yuk_kesh_soat: 6, operation_id: op })).toEqual({ p_k: 1.5, p_hafta_oy: 4.33, p_yuk_kesh_soat: 6, p_operation_id: op });
    expect(yozishYuki('obuna_sozlama_saqla', { k: 0, hafta_oy: 4.33, yuk_kesh_soat: 6, operation_id: op })).toMatch(/k \(>0\)/);
  });
  it('foydalanuvchini bloklash', () => {
    expect(yozishYuki('foydalanuvchi_holat', { foydalanuvchi_id: 5, holat: 'bekor', sabab: 'spam' }))
      .toEqual({ p_foydalanuvchi_id: 5, p_holat: 'bekor', p_sabab: 'spam' });
    expect(yozishYuki('foydalanuvchi_holat', { foydalanuvchi_id: 5, holat: 'ochir' })).toMatch(/holat/);
    expect(yozishYuki('foydalanuvchi_holat', { foydalanuvchi_id: -1, holat: 'bekor' })).toMatch(/foydalanuvchi_id/);
  });

  it('a‘zolik: rol berish va olib tashlash (rol=null)', () => {
    expect(yozishYuki('azolik', { foydalanuvchi_id: 5, kompaniya_id: 2, rol: 'pto', sabab: 'x' }))
      .toEqual({ p_foydalanuvchi_id: 5, p_kompaniya_id: 2, p_rol: 'pto', p_sabab: 'x' });
    expect(yozishYuki('azolik', { foydalanuvchi_id: 5, kompaniya_id: 2, rol: '', sabab: 'x' })).toMatchObject({ p_rol: null });
  });

  it('narx va tarif — raqamlar majburiy', () => {
    expect(yozishYuki('narx', { amal_kod: 'f2_hujjat', asos_som: 20000, birlik: 100.7, birlik_som: 1000, min_som: 30000, max_som: '', foyda_foiz: 40 }))
      .toEqual({ p_amal: 'f2_hujjat', p_asos_som: 20000, p_birlik: 100, p_birlik_som: 1000, p_min_som: 30000, p_max_som: null, p_foyda_foiz: 40, p_faol: true });
    expect(yozishYuki('narx', { amal_kod: 'hujjat; drop', asos_som: 1, birlik: 1, birlik_som: 0, min_som: 0 })).toMatch(/amal_kod/);
    expect(yozishYuki('sozlama', { token_som: 100, foyda_foiz: 30, royxat_bonus_token: 500, usd_kurs: 12700, tolov_rekvizit: 'Karta 8600…' }))
      .toEqual({ p_token_som: 100, p_foyda_foiz: 30, p_royxat_bonus: 500, p_usd_kurs: 12700, p_tolov_rekvizit: 'Karta 8600…' });
    expect(yozishYuki('tolov_hal', { sorov_id: 3, qaror: 'tasdiqlandi' })).toEqual({ p_sorov_id: 3, p_qaror: 'tasdiqlandi', p_sabab: null });
    expect(yozishYuki('tolov_hal', { sorov_id: 3, qaror: 'ok' })).toMatch(/qaror/);
    expect(yozishYuki('tarif', { kod: 'pto_start', nom: 'PTO Start', oylik_token: 1500, narx_som: 99000 })).toBe('Amal ochiq emas');
  });

  it('noma‘lum amal va actor almashtirish urinishi o‘tmaydi', () => {
    expect(yozishYuki('sql', {})).toBe('Amal ochiq emas');
    const y = yozishYuki('foydalanuvchi_holat', { foydalanuvchi_id: 5, holat: 'faol', sabab: 'x', p_actor_id: 1 }) as Record<string, unknown>;
    expect(y).not.toHaveProperty('p_actor_id');
  });
});
