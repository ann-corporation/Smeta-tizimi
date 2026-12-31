import { describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ sorov: [] as { jadval: string; ustunlar: string }[], sklad: { ok: true, qatorlar: [
  { operatsiya: 'prixod', sana: '2026-11-05', nomi: 'Beton M300', birligi: 'm3', obyomi: '10.2' }, { operatsiya: 'rasxod', sana: '2026-11-10', nomi: 'Beton M300', birligi: 'm3', obyomi: '6' },
  { operatsiya: 'rasxod', sana: '2026-11-10', nomi: 'Gisht', birligi: 'dona', obyomi: '20' }] } as { ok: boolean; qatorlar: unknown[] } }));
vi.mock('../../api/supabase', () => ({ sbOqi: async (p: { jadval: string; ustunlar: string }) => { m.sorov.push(p); return m.sklad; }, sbT2DaraxtOl: vi.fn(), sbT2KompaniyalarOl: vi.fn() }));
vi.mock('../../api/t2-toliq-oqish', () => ({ t2ToliqOqi: async (_o: unknown, p: { jadval: string; ustunlar: string }) => { m.sorov.push(p); return { ok: true, toliq: true, qatorlar: [
  { qator_id: 1, kod: 'c1', nom: 'Beton M300', birlik: 'm3', tur: 'rs', kat: 'МАТ', smeta_hajm: '10.2', fakt_hajm: '9.18' }, { qator_id: 2, kod: 'c2', nom: 'Gisht', birlik: 'dona', tur: 'rs', kat: 'МАТ', smeta_hajm: '3200', fakt_hajm: '0' },
  { qator_id: 3, kod: 'c3', nom: 'Armatura', birlik: 't', tur: 'rs', kat: 'МАТ', smeta_hajm: '1', fakt_hajm: '0.9' }, { qator_id: 4, kod: '1', nom: 'Ishchi', birlik: 'soat', tur: 'rs', kat: 'ЧЕЛ', smeta_hajm: '50', fakt_hajm: '45' }] }; } }));
import { m29HajmKirishOl } from './m29';
import { meyorHajmdan } from '../maydon-bugun/model';

describe('smeta ochiq bo‘lmagan odam uchun me’yor va chiqim', () => {
  it('me’yor bajarilgan ishdan, chiqim skladdan; mehnat kirmaydi; chiqim yozilmagani noma’lum (0 emas)', async () => {
    const { kirish, ogoh } = await m29HajmKirishOl(5, '2026-12');
    expect(ogoh).toBe('');
    expect(meyorHajmdan(kirish, '2026-12').map((x) => [x.nom, x.norma, x.chiqim, x.ortiqcha])).toEqual([['Gisht', 0, 20, true], ['Armatura', 0.9, null, false], ['Beton M300', 9.18, 6, false]]);
  });
  it('faqat hajm ustunlari so‘raladi: pul yo‘q', () => { for (const s of m.sorov) expect(s.ustunlar).not.toMatch(/narx|summa/); });
  it('sklad o‘qilmasa chiqim noma’lum va ogohlantirish bor', async () => {
    m.sklad = { ok: false, qatorlar: [] };
    const { kirish, ogoh } = await m29HajmKirishOl(5, '2026-12');
    expect(ogoh).not.toBe(''); expect(meyorHajmdan(kirish, '2026-12').every((x) => x.chiqim === null)).toBe(true);
  });
});
