import { expect, it } from 'vitest';
import { manbaMatni } from './OmborKirimJadval';

const asos = { manba_fayl_id: null, manba_varaq: null, manba_qator: null, yaratildi: '2026-12-26T09:30:00Z' };

it('qo‘lda kiritilgan kirim: kim va qachon, «Fayl #—» chiqmaydi', () => {
  const s = manbaMatni({ ...asos, actor_id: 7 }, new Map([[7, 'Sinov Xodim']]));
  expect(s).toMatch(/^Qo‘lda kiritilgan · Sinov Xodim · 26\.12\.2026/);
  expect(s).not.toMatch(/Fayl|—/);
});

it('ism o‘qilmasa - ismsiz; fayldan kelgan - fayl/varaq/qator', () => {
  expect(manbaMatni(asos, new Map())).toMatch(/^Qo‘lda kiritilgan · 26\.12\.2026/);
  expect(manbaMatni({ ...asos, manba_fayl_id: 3, manba_varaq: 'Kirim', manba_qator: 4 }, new Map())).toBe('Fayl #3 · Kirim · 4-qator');
});
