import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { pulQotganOl, pulZararOl } from '../../api/t2-pul-va-zarar';
import { OgirXato } from '../../lib/og-ir-rpc-navbat';
import { qotganHisobla } from '../../lib/pul-va-zarar/qotgan';
import { zararHisobla } from '../../lib/pul-va-zarar/zarar';
import { BUGUN, qotganNamuna, zararNamuna } from '../../lib/pul-va-zarar/namuna.fixture';
import { KorinishHolati } from './Holat';
import { QotganTanasi } from './PulQotgan';
import { ZararTanasi } from './ObyektZarar';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const javob = (j: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(j, { status })));

describe('ekran', () => {
  it('qotgan pul: xulosa birinchi, besh joy, avans «QQS bilan» yorlig‘i bilan', () => {
    render(<MemoryRouter><QotganTanasi n={qotganHisobla(qotganNamuna(), BUGUN)} /></MemoryRouter>);
    expect(screen.getAllByRole('heading')[0].textContent).toContain('olinmagan pul');
    for (const id of ['f2siz', 'f3siz', 'tolanmagan', 'material', 'avans']) expect(screen.getByTestId(`qotgan-${id}`)).toBeTruthy();
    expect(screen.getByTestId('qotgan-avans').textContent).toContain('QQS bilan');
    expect(within(screen.getByTestId('qotgan-material')).getByText('Gips').closest('a')!.textContent).toContain('—');
  });
  it('zarar: sabablar, noma’lum obyektda «—» va yetishmagan narsa', () => {
    render(<MemoryRouter><ZararTanasi n={zararHisobla(zararNamuna())} boshlanmagan={1} /></MemoryRouter>);
    expect(within(screen.getByTestId('zarar-sabablar')).getAllByRole('listitem')).toHaveLength(3);
    const c = screen.getByTestId('zarar-3'); expect(c.textContent).toContain('—'); expect(c.textContent).toContain('narxi kiritilmagan'); expect(within(c).queryByTestId('zarar-trend')).toBeNull();
    expect(within(screen.getByTestId('zarar-1')).getByTestId('zarar-hisob')).toBeTruthy();
  });
  it('serverda funksiya yo‘q — sababi aytiladi, qayta urinish tugmasi yo‘q', () => {
    render(<KorinishHolati kompaniyaYoq={false} yuklanmoqda={false} xato={new OgirXato('x', 'FUNKSIYA_YOQ')} qayta={() => undefined} />);
    expect(screen.getByTestId('pz-yoq')).toBeTruthy(); expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('server javobi chegarada tekshiriladi', () => {
  it.each([[pulQotganOl], [pulZararOl]])('faqat { ok: true } kelsa — xato, bo‘sh ro‘yxat emas %#', async (ol) => {
    javob({ ok: true }); await expect(ol(501)).rejects.toMatchObject({ code: 'SHAKL' });
    javob({ ok: true, natija: { ok: true } }); await expect(ol(502)).rejects.toMatchObject({ code: 'SHAKL' });
  });
  it('to‘g‘ri javob o‘tadi; funksiya yo‘q va ruxsat yo‘q kodlari saqlanadi', async () => {
    javob({ ok: true, natija: { ok: true, ...qotganNamuna() } }); expect((await pulQotganOl(503)).material.summa).toBe(225);
    javob({ ok: true, natija: { ok: true, ...zararNamuna() } }); expect((await pulZararOl(503)).obyektlar).toHaveLength(3);
    javob({ ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' }, 501); await expect(pulZararOl(504)).rejects.toMatchObject({ code: 'FUNKSIYA_YOQ' });
    javob({ ok: false, code: 'X', error: 'ruxsat' }, 403); await expect(pulZararOl(505)).rejects.toMatchObject({ code: 'HTTP_403' });
  });
});
