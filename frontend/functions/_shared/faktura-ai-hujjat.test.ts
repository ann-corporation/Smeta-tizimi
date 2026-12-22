import { describe, expect, it } from 'vitest';
import { normalizeFakturaAiHujjat, normalizeFakturaAiPayload } from './faktura-ai';

describe('hujjatdan to‘ldirish: arifmetikani rad etmaydigan normalizator', () => {
  it('toza hujjat', () => {
    const r = normalizeFakturaAiHujjat({ raqam: 'A1', sana: '2026-12-20', yetkazuvchi: 'X MCHJ', inn: '1', jamiNdsSiz: 100, ndsSummasi: 12, jamiNdsBilan: 112,
      qatorlar: [{ nomi: 'Qum', birligi: 'm3', miqdori: 10, narxi: 10, jamiNdsSiz: 100, ndsSummasi: 12, jamiNdsBilan: 112, ndsStavkasi: 12 }] });
    expect(r.ok).toBe(true); expect(r.hujjat?.qatorlar[0].birligi).toBe('m3'); expect(r.hujjat?.sana).toBe('2026-12-20');
  });
  it('noto‘g‘ri summa RAD ETILMAYDI: hujjatning o‘z raqamlari saqlanadi (eski yo‘l esa rad etadi)', () => {
    const qator = { nomi: 'Qum', birligi: 'm3', miqdori: 10, narxi: 10, jamiNdsSiz: 150, ndsSummasi: 18, jamiNdsBilan: 168 };
    const r = normalizeFakturaAiHujjat({ qatorlar: [qator] });
    expect(r.ok).toBe(true); expect(r.hujjat?.qatorlar[0].jamiNdsSiz).toBe(150);
    expect(normalizeFakturaAiPayload({ items: [{ ...qator, fakturaRaqami: '1', postavshik: 'P', kelganSana: '2026-12-20', nomi: 'Qum', birligi: 'm3', shartnomaRaqami: 's' }] }).ok).toBe(false);
  });
  it('noma‘lum birlik/narx/miqdor — null (0 emas); nomsiz qator tashlanadi', () => {
    const r = normalizeFakturaAiHujjat({ qatorlar: [{ nomi: 'Boya', birligi: null, miqdori: null, narxi: '' }, { nomi: null, miqdori: 5 }] });
    expect(r.hujjat?.qatorlar).toHaveLength(1);
    expect(r.hujjat?.qatorlar[0]).toMatchObject({ birligi: null, miqdori: null, narxi: null });
  });
  it('bo‘sh/yaroqsiz javob — xato, yiqilmaydi', () => {
    for (const x of [{}, { qatorlar: [] }, null, 'matn', { qatorlar: 'yo‘q' }]) expect(normalizeFakturaAiHujjat(x).ok).toBe(false);
  });
});
