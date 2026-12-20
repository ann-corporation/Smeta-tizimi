import { describe, expect, it } from 'vitest';
import { buyurtmachiSukut, keyingiShartnomaRaqam, loyihaObyektdan, qqsSukut, zakazchikRekvizitKontragentdan } from './shartnoma-sukut';

describe('keyingiShartnomaRaqam', () => {
  it('eng katta oxirgi son + 1; bekor va raqamsizlar e‘tiborsiz', () => {
    expect(keyingiShartnomaRaqam([{ raqam: '№5' }, { raqam: 'DS-12' }, { raqam: '99', holat: 'bekor' }, { raqam: 'bez raqam' }])).toBe('13');
    expect(keyingiShartnomaRaqam([])).toBe('1');
  });
});

describe('qqsSukut', () => {
  it('shartnoma yo\'q — 12', () => expect(qqsSukut([])).toEqual({ foiz: '12', manba: 'sukut' }));
  it('oxirgi shartnomadagi foizni oladi (nds — summa)', () => {
    const r = qqsSukut([
      { summa_bez_nds: 1000, nds: 120, yaratildi: '2026-01-01T00:00:00Z' },
      { summa_bez_nds: 2000, nds: 300, yaratildi: '2026-06-01T00:00:00Z' },
    ]);
    expect(r).toEqual({ foiz: '15', manba: 'oxirgi_shartnoma' });
  });
  it('QQS yo\'q yoki mantiqsiz bo\'lsa — 12; bekor hisobga olinmaydi', () => {
    expect(qqsSukut([{ summa_bez_nds: 1000, nds: 0, yaratildi: '2026-06-01' }]).foiz).toBe('12');
    expect(qqsSukut([{ summa_bez_nds: 1000, nds: 123.4, yaratildi: '2026-06-01' }]).foiz).toBe('12');
    expect(qqsSukut([{ summa_bez_nds: 1000, nds: 150, holat: 'bekor', yaratildi: '2026-06-01' }]).foiz).toBe('12');
  });
});

describe('buyurtmachiSukut', () => {
  const kg = [{ id: 1, nom: 'Alfa MChJ', mavqe: 'buyurtmachi' }, { id: 2, nom: 'Beta', mavqe: 'taminotchi' }, { id: 3, nom: 'Gamma', mavqe: 'buyurtmachi' }];
  it('loyihadagi oxirgi shartnoma tarafi', () => {
    expect(buyurtmachiSukut(kg, [{ taraf: ' beta ', loyiha_id: 5, yaratildi: '2026-02-01' }], 5)).toEqual({ id: 2, manba: 'loyiha_shartnomasi' });
  });
  it('ikki buyurtmachi — taxmin qilinmaydi', () => expect(buyurtmachiSukut(kg, [], null)).toBeNull());
  it('yagona buyurtmachi', () => expect(buyurtmachiSukut([kg[0], kg[1]], [], null)).toEqual({ id: 1, manba: 'yagona_buyurtmachi' }));
  it('nomi takrorlansa (ikki xil karta) — taxmin qilinmaydi', () => {
    expect(buyurtmachiSukut([{ id: 1, nom: 'X' }, { id: 2, nom: 'x' }], [{ taraf: 'X', loyiha_id: 1, yaratildi: '2026-01-01' }], 1)).toBeNull();
  });
});

describe('boshqa yordamchilar', () => {
  it('kontragent rekviziti: bo\'sh qiymat null', () => {
    expect(zakazchikRekvizitKontragentdan({ nom: ' A ', inn: '', manzil: 'M', mfo: null, hisob_raqam: '1' })).toEqual({ toliqNom: 'A', inn: null, manzil: 'M', mfo: null, hisobRaqam: '1' });
  });
  it('loyiha obyektdan', () => {
    expect(loyihaObyektdan([{ id: 4, loyiha_id: 9 }, { id: 5 }], 4)).toBe(9);
    expect(loyihaObyektdan([{ id: 5 }], 5)).toBeNull();
    expect(loyihaObyektdan([], null)).toBeNull();
  });
});
