import { describe, expect, it } from 'vitest';
import type { M29Kirish } from '../m29';
import { m29Aktlari, m29BittaAktHujjat, m29BittaAktKirish } from './m29';

// Sintetik: bitta ish (id 1) va uning bitta materiali (id 2, norma 2 ta/birlik); ikki akt — 7 va 3 birlik.
const kirish: M29Kirish = {
  smeta: [
    { id: 1, ota_id: null, tur: 'bl', kod: 'W1', nom: 'Ish', birlik: 'm2', hajm: 10, narx: null, kat: null },
    { id: 2, ota_id: 1, tur: 'mat', kod: 'M1', nom: 'Sement', birlik: 'kg', hajm: 20, narx: 100, norma: 2, kat: 'МАТ' },
  ],
  f2: [
    { qator_id: 1, oy: '2026-10-01', hajm: 7, akt_holat: 'tasdiqlangan', akt_id: 11, raqam: '1' },
    { qator_id: 1, oy: '2026-11-01', hajm: 3, akt_holat: 'qoralama', akt_id: 12, raqam: '2' },
  ],
  sklad: [{ operatsiya: 'prixod', sana: '2026-10-02', nomi: 'Sement', birligi: 'kg', obyomi: 100 }],
};

describe('bitta F-2 uchun M-29', () => {
  it('aktlar akt_id bo\'yicha, yangisi birinchi', () => {
    expect(m29Aktlari(kirish).map((a) => a.aktId)).toEqual([12, 11]);
  });
  it('faqat shu aktning qatorlari qoladi; qoralama sifatida holat tasdiqlangan deb olinadi', () => {
    const k = m29BittaAktKirish(kirish, 12, true);
    expect(k.f2).toHaveLength(1);
    expect(k.f2[0].akt_holat).toBe('tasdiqlangan');
    expect(m29BittaAktKirish(kirish, 12).f2[0].akt_holat).toBe('qoralama');
  });
  it('qoralama akt uchun rasmiy hujjat chiqmaydi (null); tasdiqlangan uchun chiqadi', () => {
    expect(m29BittaAktHujjat({ kirish, aktId: 12, obyektNom: 'Sinov', pudratchi: null })).toBeNull();
    const h = m29BittaAktHujjat({ kirish, aktId: 11, obyektNom: 'Sinov', pudratchi: null });
    expect(h?.bytes.length).toBeGreaterThan(100);
  });
  it('noma\'lum akt — null', () => {
    expect(m29BittaAktHujjat({ kirish, aktId: 999, obyektNom: 'Sinov', pudratchi: null })).toBeNull();
  });
});
