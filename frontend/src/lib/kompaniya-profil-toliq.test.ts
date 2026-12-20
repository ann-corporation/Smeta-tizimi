import { describe, expect, it } from 'vitest';
import { profilToliqNom, profilYetishmaydi } from './kompaniya-profil-toliq';

describe('profilYetishmaydi', () => {
  it('bo\'sh profil: har bir maydon va nima uchun kerakligi aytiladi', () => {
    const r = profilYetishmaydi({ nom: '' });
    expect(r.map((x) => x.kalit)).toContain('bosh_hisobchi');
    expect(r.every((x) => x.nimaUchun.length > 5)).toBe(true);
  });
  it('to\'liq nom bo\'sh, lekin nom bor — «yetishmaydi» emas (hujjatda nom ishlatiladi)', () => {
    expect(profilYetishmaydi({ nom: 'Alfa' }).map((x) => x.kalit)).not.toContain('toliq_nom');
  });
  it('migratsiyagacha (yangi maydonlar serverda yo\'q) — ularni so\'ramaydi', () => {
    const k = profilYetishmaydi({ nom: 'A' }, false).map((x) => x.kalit);
    expect(k).not.toContain('bosh_hisobchi'); expect(k).not.toContain('oked'); expect(k).not.toContain('rahbar_lavozimi');
  });
  it('hammasi to\'ldirilgan bo\'lsa — bo\'sh ro\'yxat', () => {
    const p = { nom: 'A', toliq_nom: 'A MChJ', inn: '123456789', manzil: 'm', rahbar: 'r', rahbar_lavozimi: 'Direktor', bosh_hisobchi: 'b', bank: 'b', hisob_raqam: '1', mfo: '2', oked: '4' };
    expect(profilYetishmaydi(p)).toEqual([]);
  });
  it('profilToliqNom', () => {
    expect(profilToliqNom({ toliq_nom: ' X MChJ ', nom: 'X' })).toBe('X MChJ');
    expect(profilToliqNom({ toliq_nom: '', nom: 'X' })).toBe('X');
    expect(profilToliqNom(null)).toBeNull();
  });
});
