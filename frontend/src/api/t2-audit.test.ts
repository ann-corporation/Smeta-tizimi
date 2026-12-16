import { describe, expect, it } from 'vitest';
import { auditJurnalSoroq, BOSH_FILTR, kunChegarasi } from './t2-audit';

describe('auditJurnalSoroq', () => {
  it('bo\'sh filtr: faqat kompaniya va limit; kursor yo\'q', () => {
    expect(auditJurnalSoroq(123, BOSH_FILTR, null, 50)).toBe('audit_jurnal=123&limit=50');
  });
  it('filtrlar va keyset kursori; obyekt faqat raqam bo\'lsa', () => {
    const qs = new URLSearchParams(auditJurnalSoroq(123, { obyekt: '151', modul: 'akt', kim: ' Aziz ', hujjat: 'F2 40', dan: '', gacha: '' }, { vaqt: '2026-12-16T05:25:00+00:00', id: 28190 }, 20));
    expect(Object.fromEntries(qs)).toEqual({ audit_jurnal: '123', limit: '20', obyekt: '151', modul: 'akt', kim: 'Aziz', hujjat: 'F2 40', oldin_vaqt: '2026-12-16T05:25:00+00:00', oldin_id: '28190' });
    expect(new URLSearchParams(auditJurnalSoroq(1, { ...BOSH_FILTR, obyekt: 'abc' }, null, 5)).has('obyekt')).toBe(false);
  });
  it('sana oralig\'i: «gacha» kunni qamrab oladi (keyingi kun boshi)', () => {
    const dan = kunChegarasi('2026-12-16', false)!; const gacha = kunChegarasi('2026-12-16', true)!;
    expect(new Date(gacha).getTime() - new Date(dan).getTime()).toBeGreaterThanOrEqual(23 * 3600e3);
    expect(kunChegarasi('xato', false)).toBeNull();
  });
});
