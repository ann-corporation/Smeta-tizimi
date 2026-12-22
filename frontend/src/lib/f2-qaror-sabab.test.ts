import { afterEach, describe, expect, it } from 'vitest';
import { f2MavjudAktId, f2YozishXatoMatni } from './f2-tayyor-sabab';
import { f2XatoMatni } from './yordamchi/vosita/f2-mcp-liniya';
import { _tilniTestdaQoy, lugatniYukla } from '../i18n/til';

/* Server javoblari 20270212014400 shaklida (sun'iy raqamlar). */
const oyBor = { ok: false, code: 'F2_OY_HUJJAT_BOR', xabar: 'server matni', mavjud_akt_id: 4, mavjud: { akt_id: 4, raqam: 'R-10', holat: 'qoralama', lifecycle_status: 'draft', oy: '2026-12' } };
const manfiy = { ok: false, code: 'F2_MANFIY_ORTIQ', xabar: 'server matni', qatorlar: [{ qator_id: 1002, tartib: 1, soralgan: -3.5, mavjud: 2 }] };

afterEach(() => _tilniTestdaQoy('uz'));

describe('Q-F2: shu oyda F-2 bor', () => {
  it('oy, raqam va akt id aytiladi; ochish uchun id qaytadi', () => {
    expect(f2YozishXatoMatni(oyBor, 'z')).toBe('Shu obyektda 2026-12 oyi uchun F-2 allaqachon bor: №R-10, akt #4. Yangisini ochmang — mavjudini oching.');
    expect(f2MavjudAktId(oyBor)).toBe(4);
  });
  it('raqamsiz hujjat — faqat akt id; oy kelmasa to‘qilmaydi', () => {
    expect(f2YozishXatoMatni({ ...oyBor, mavjud: { raqam: null } }, 'z')).toBe('Shu obyekt va oy uchun F-2 allaqachon bor: akt #4. Yangisini ochmang — mavjudini oching.');
  });
  it('faqat kod (yoki yaroqsiz id) — umumiy matn, tugma yo‘q', () => {
    for (const id of [undefined, null, 0, -1, 1.5, 'abc', '']) {
      const r = { code: 'F2_OY_HUJJAT_BOR', mavjud_akt_id: id };
      expect(f2MavjudAktId(r)).toBeNull();
      expect(f2YozishXatoMatni(r, 'z')).toContain('F2 tarixidan mavjudini oching');
    }
  });
  it('faqat {ok:true} yoki boshqa kod — tugma yo‘q', () => {
    expect(f2MavjudAktId({ ok: true } as { code?: string })).toBeNull();
    expect(f2MavjudAktId({ code: 'STALE_VERSION', mavjud_akt_id: 4 })).toBeNull();
  });
});

describe('Q-F4: minus tasdiqlangandan ko‘p', () => {
  it('so‘ralgan va tasdiqlangan hajm ko‘rinadi; nom berilsa — nomi bilan', () => {
    expect(f2YozishXatoMatni(manfiy, 'z')).toContain('#1002 — so‘ralgan -3,5, ilgari tasdiqlangan F-2 hajmi 2.');
    expect(f2YozishXatoMatni(manfiy, 'z', (id) => (id === 1002 ? 'Beton quyish' : null))).toContain('«Beton quyish» — so‘ralgan -3,5');
  });
  it('tasdiqlangan 0 — haqiqiy 0; son kelmasa 0 deb ko‘rsatilmaydi', () => {
    expect(f2YozishXatoMatni({ ...manfiy, qatorlar: [{ qator_id: 7, soralgan: -1, mavjud: 0 }] }, 'z')).toContain('hajmi 0.');
    for (const qatorlar of [undefined, null, {}, [], [null], [{ qator_id: 7 }], [{ qator_id: 7, soralgan: -1, mavjud: null }]])
      expect(f2YozishXatoMatni({ code: 'F2_MANFIY_ORTIQ', qatorlar }, 'z')).toBe('Minus hajm shu ish bo‘yicha ilgari tasdiqlangan F-2 hajmidan ko‘p — minus hajmni kamaytiring.');
  });
  it('bir nechta qator — qolganlari soni', () => {
    const q = manfiy.qatorlar[0];
    expect(f2YozishXatoMatni({ ...manfiy, qatorlar: [q, q, q] }, 'z')).toMatch(/Yana 2 ta qatorda ham shunday\.$/);
  });
});

it('yordamchi (Jarvis) ham shu matnlarni beradi; faqat {ok:true} yiqitmaydi', () => {
  expect(f2XatoMatni(oyBor)).toContain('№R-10, akt #4');
  expect(f2XatoMatni(manfiy)).toContain('ilgari tasdiqlangan F-2 hajmi 2');
  expect(() => f2XatoMatni({ ok: true })).not.toThrow();
  expect(f2YozishXatoMatni({ ok: true } as { code?: string }, 'zaxira')).toBe('zaxira');
});

it('rus va ingliz tarjimasi bor, sonlar o‘rnida', async () => {
  await lugatniYukla();
  _tilniTestdaQoy('ru');
  const ru = f2YozishXatoMatni(oyBor, 'z');
  _tilniTestdaQoy('en');
  const en = f2YozishXatoMatni(manfiy, 'z');
  expect(ru).toMatch(/уже есть: №R-10, akt #4/);
  expect(en).toMatch(/requested -3,5, F-2 quantity already approved 2/);
});
