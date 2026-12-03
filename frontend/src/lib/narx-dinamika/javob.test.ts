import { describe, expect, it } from 'vitest';
import { foizMatni, nomalumRoyxat, paketTekshir, sezgirlikHisobla, somMatni, sonMatni, belgiliSom } from './javob';
import { paketFix, resursFix } from './test-fix';

describe('format (deterministik)', () => {
  it('guruhlash va kasr', () => {
    expect(sonMatni(1234567.5)).toBe('1 234 567,50');
    expect(sonMatni(-1000)).toBe('-1 000,00');
    expect(sonMatni(0.004)).toBe('0,00');
    expect(somMatni(null)).toBe('noma’lum');
    expect(somMatni(0)).toBe('0,00 so‘m');
    expect(foizMatni(20)).toBe('20%');
    expect(foizMatni(12.5)).toBe('12,5%');
    expect(foizMatni(undefined)).toBe('noma’lum');
    expect(belgiliSom(5)).toBe('+5,00 so‘m');
    expect(belgiliSom(-5)).toBe('-5,00 so‘m');
  });
});
describe('paketTekshir', () => {
  it('yaroqli va buzuq shakl', () => {
    expect(paketTekshir(paketFix())).not.toBeNull();
    expect(paketTekshir({ ...paketFix(), qoldiq: null })).toBeNull();
    expect(paketTekshir({ ...paketFix(), resurslar: [{ kalit: 'k:A', qoldiq_hajm: '5' }] })).toBeNull();
    expect(paketTekshir(null)).toBeNull();
  });
});
describe('sezgirlikHisobla', () => {
  it('jami = sum(qoldiq_joriy x foiz/100) (resursSezgirlik orqali)', () => {
    const s = sezgirlikHisobla(paketFix(), ['ЦЕМЕНТ'], 20);
    expect(s.tur).toBe('bor');
    if (s.tur === 'bor') { expect(s.jami).toBeCloseTo(1_400_000, 6); expect(s.qatorlar).toHaveLength(2); expect(s.taxminiyResurs).toBe(1); expect(s.kesilgan).toBe(false); }
  });
  it('manfiy foiz — manfiy sezgirlik', () => {
    const s = sezgirlikHisobla(paketFix(), ['ЦЕМЕНТ', 'М400'], -10);
    expect(s.tur === 'bor' && s.jami).toBeCloseTo(-500_000, 6);
  });
  it('lotin marka kirillga o\'giriladi (M400 -> М400)', () => {
    const s = sezgirlikHisobla(paketFix(), ['sement'.toUpperCase().replace('SEMENT', 'ЦЕМЕНТ'), 'M400'], 10);
    expect(s.tur === 'bor' && s.qatorlar.map(q => q.kalit)).toEqual(['k:C400']);
  });
  it('narxi noma\'lum resurs: sezgirlik YO\'Q (0 emas)', () => {
    const s = sezgirlikHisobla(paketFix(), ['КИРПИЧ'], 10);
    expect(s.tur).toBe('narx_nomalum');
  });
  it('ro\'yxatda yo\'q + kesilgan belgisi', () => {
    const p = paketFix({ kesilgan: { malum_jami: 120, malum_royxatda: 75, nomalum_jami: 1, nomalum_royxatda: 1, limit: 75 } });
    expect(sezgirlikHisobla(p, ['ФАНЕР'], 10)).toMatchObject({ tur: 'royxatda_yoq', kesilgan: true, malumJami: 120, malumRoyxatda: 75 });
  });
  it('qoldiq hajmi 0 bo\'lgan resurs sezgirlik bermaydi', () => {
    const p = paketFix({ resurslar: [resursFix({ kalit: 'k:Z', nom: 'Цемент', qoldiq_hajm: 0, qoldiq_joriy: 0 })] });
    expect(sezgirlikHisobla(p, ['ЦЕМЕНТ'], 10).tur).toBe('royxatda_yoq');
  });
});
describe('nomalumRoyxat', () => {
  it('qoldiq qiymati bo\'yicha kamayish', () => {
    const n = nomalumRoyxat(paketFix());
    expect(n.qatorlar.map(r => r.kalit)).toEqual(['k:K1', 'k:G1']);
    expect(n.jami).toBe(2);
  });
});
