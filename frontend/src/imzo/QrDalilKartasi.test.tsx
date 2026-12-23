// @vitest-environment jsdom
// Imzo yo'li kartasi: kim, qachon (kk.oo.yyyy ss:dd), qanday, kim hali yo'q; bo'sh ekran yo'q. Sintetik ma'lumot.
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DalilKartasi } from './QrDalilKartasi';
import { qrImzoYoli } from '../lib/imzo/qr-dalil';

afterEach(cleanup);
const O = { tomon: null, kompaniya: 'Pudrat MChJ', chiqarilgan: '2027-01-02T04:00:00Z' };

it('kim, qachon, qanday, kutilayotgan va nusxani chiqargan', () => {
  render(<DalilKartasi y={qrImzoYoli({ ok: true, boglangan: true, yol: [{ tur: 'loyiha', nom: 'L' }, { tur: 'obyekt', nom: 'Ob' }], summa: 1050, chiqargan: { kim: 'Sinov Pto', tashkilot: 'Pudrat MChJ', vaqt: '2027-01-02T04:00:00Z' },
    yoli: [{ tur: 'tasdiqladi', holat: 'bajarildi', usul: 'hisob', kim: 'Sinov Boss', rol: 'boss', tashkilot: 'Pudrat MChJ', vaqt: '2027-02-03T07:15:00Z' }, { tur: 'zanjir', holat: 'navbatda', rol: 'buyurtmachi' }, { tur: 'qogoz_imzo', holat: 'bajarildi', usul: 'qogoz', sana: '2027-02-05' }] }, [], O)} />);
  for (const x of ['Sinov Boss · Rahbar · Pudrat MChJ', /^03\.02\.2027 12:15/, 'Tizimda, o‘z hisobi bilan', /Hozir navbat unda/, '05.02.2027, soati yozilmagan', /Sinov Pto · Pudrat MChJ · 02\.01\.2027 09:00/, /L › Ob/, /1 050,00/]) expect(screen.getByText(x)).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/\d{4}-\d\d-\d\d/);
});
it('eski hujjat: bo\'sh emas, sababi aytiladi; summa va obyekt yo\'q', () => {
  render(<DalilKartasi y={qrImzoYoli({ ok: true, boglangan: false, yoli: [] }, [], O)} />);
  expect(screen.getByText(/tekshiruv tizimidan oldin chiqarilgan/)).toBeTruthy(); expect(screen.queryByRole('list')).toBeNull(); expect(screen.queryByText(/ustamasiz/)).toBeNull();
});
