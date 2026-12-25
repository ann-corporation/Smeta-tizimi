import { describe, expect, it } from 'vitest';
import { oqishYuki, yozishYuki } from './laboratoriya';

describe('laboratoriya shlyuzi: talab jadvali va namuna', () => {
  it('o‘qish faqat kompaniya_id bilan', () => {
    expect(oqishYuki('ish', new URLSearchParams('kompaniya_id=3'))).toEqual({ p_kompaniya_id: 3 });
  });
  it('sozlama: obyekt va versiya tekshiriladi', () => {
    expect(yozishYuki('sozlama_saqla', { kompaniya_id: 3, klass_talab: { B25: 25 }, standart: 'ГОСТ 18105', versiya: 0 }))
      .toEqual({ p_kompaniya_id: 3, p_klass_talab: { B25: 25 }, p_standart: 'ГОСТ 18105', p_kutilgan_versiya: 0 });
    expect(yozishYuki('sozlama_saqla', { kompaniya_id: 3, klass_talab: [1] })).toMatch(/klass_talab/);
  });
  it('namuna: sana va kub soni; actor tanadan olinmaydi', () => {
    const y = yozishYuki('namuna_yoz', { kompaniya_id: 3, konstruksiya: 'Fm-1', quyish_sana: '2026-01-10', kub_soni: 3, p_actor_id: 99 }) as Record<string, unknown>;
    expect(y.p_actor_id).toBeUndefined();
    expect(y.p_malumot).toMatchObject({ konstruksiya: 'Fm-1', quyish_sana: '2026-01-10', kub_soni: 3 });
    expect(yozishYuki('namuna_yoz', { kompaniya_id: 3, konstruksiya: 'Fm-1', quyish_sana: '10.01.2026' })).toMatch(/quyish_sana/);
    expect(yozishYuki('namuna_yoz', { kompaniya_id: 3, konstruksiya: ' ', quyish_sana: '2026-01-10' })).toMatch(/konstruksiya/);
  });
  it('namuna amali: bog‘lashda kun 7 yoki 28 va protokol kerak', () => {
    expect(yozishYuki('namuna_amal', { kompaniya_id: 3, namuna_id: 4, namuna_amal: 'bog', kun: 14, murojaat_id: 2 })).toMatch(/kun/);
    expect(yozishYuki('namuna_amal', { kompaniya_id: 3, namuna_id: 4, namuna_amal: 'bekor' })).toMatchObject({ p_amal: 'bekor', p_kun: null });
  });
});
