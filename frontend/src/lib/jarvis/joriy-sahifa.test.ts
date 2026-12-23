/** Yangi qobiq sahifalari: yordamchi ekrandagi obyekt va tabni biladi, foydalanuvchi qayta yozmaydi. */
import { expect, it } from 'vitest';
import { joriySahifa, sahifaKontekstOl, sahifaKontekstTekshir } from './sahifa-kontekst';

it.each([
  ['/q/bosh', '?o=5', '/admin/holat', 5], ['/q/bosh', '?o=5&tab=fakt', '/admin/fakt', 5], ['/q/bosh', '?o=5&tab=hujjatlar', '/admin/documents', 5], ['/q/bosh', '?o=5&tab=boshqa', '/admin/holat', 5],
  ['/q/suhbat', '', '/admin/suhbatlar', null], ['/q/bosh', '?k=1', '/admin/kutilmoqda', null], ['/q/bosh', '', '/q/bosh', null], ['/q/bosh', '?o=-1', '/q/bosh', null],
  ['/q/a/f2-tarix', '?obyekt=5&akt=9', '/admin/f2-tarix', 5], ['/admin/holat/7', '', '/admin/holat/7', 7], ['/admin/moliya', '', '/admin/moliya', null],
])('%s%s', (p, s, yol, obyektId) => { expect(joriySahifa(p, s)).toEqual({ yol, obyektId }); });

it('qobiqda ochiq obyekt oldin tanlangan ish joyi obyektidan ustun; oddiy sahifada ish joyi ustun (avvalgidek)', () => {
  const ol = (pathname: string, search: string) => sahifaKontekstOl({ kompaniyaId: 7, pathname, search, obyektId: 3 });
  expect(ol('/q/bosh', '?o=5&tab=fakt')).toMatchObject({ kalit: 'fakt', obyektId: 5 });
  expect(ol('/admin/fakt', '?obyekt=5')).toMatchObject({ kalit: 'fakt', obyektId: 3 });
  expect(ol('/q/bosh', '')).toBeNull();
});
it('server tekshiruvi yangi yo‘l bilan ham o‘tadi, begona kompaniya — yo‘q', () => {
  const k = sahifaKontekstOl({ kompaniyaId: 7, pathname: '/q/bosh', search: '?o=5' });
  expect(sahifaKontekstTekshir(k, 7, '/admin/holat')).toMatchObject({ kalit: 'holat', obyektId: 5 });
  expect(sahifaKontekstTekshir(k, 8, '/admin/holat')).toBeNull();
});
