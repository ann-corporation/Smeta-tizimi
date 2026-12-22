import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ObyektlarMatritsa } from './RahbarMarkaz';
import { QarzSon } from './QarzSon';
import { rahbarPanelTozala } from '../../api/t2-rahbar-panel';
import { qarzKorinish } from '../../lib/qarzdorlik/debitor';
import { tolovDaraja } from '../../lib/rahbar-panel/tolov-daraja';

afterEach(cleanup);
const r = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

const obyekt = (id: number, sh: number | null, over: Record<string, unknown> = {}) => ({
  obyekt_id: id, nom: `Sintetik ${id}`, holat: 'faol', loyiha_id: null, loyiha_nom: null,
  shartnoma: sh == null ? null : { id: sh, raqam: `S-${sh}`, qqs_bilan: 1000, umumiy: true },
  smeta: null, fakt: null, f2: null, f2_qoralama: { qqs_bilan: null, ustamali: null, soni: 0 }, f3: null,
  tolangan: null, tolangan_foiz: null, qarz: null, marja_foiz: null,
  bajarilish: { fakt: null, f2: null, f3: null }, signal: { soni: 0, kritik: 0, eng_kop: null }, ...over,
});
const panel = (obyektlar: unknown[], shartnomalar: unknown[]) => rahbarPanelTozala({ ok: true, kartalar: {}, obyektlar, shartnomalar } as Record<string, unknown>);

describe('qarzKorinish (R-08)', () => {
  it('manfiy qarz — avans, ishorasi faqat ko‘rsatish uchun; kichik shovqin va musbat — qarz; null — noma’lum', () => {
    expect(qarzKorinish(-250)).toEqual({ tur: 'avans', qiymat: 250 });
    expect(qarzKorinish(-0.3)).toEqual({ tur: 'qarz', qiymat: -0.3 });
    expect(qarzKorinish(400)).toEqual({ tur: 'qarz', qiymat: 400 });
    expect(qarzKorinish(0)).toEqual({ tur: 'qarz', qiymat: 0 });
    expect(qarzKorinish(null)).toEqual({ tur: 'nomalum', qiymat: null });
    expect(qarzKorinish(undefined)).toEqual({ tur: 'nomalum', qiymat: null });
  });
  it('QarzSon: manfiy — «Avans» yorlig‘i; musbat — oddiy son; null — kiritilmagan', () => {
    r(<QarzSon v={-250} />);
    expect(screen.getByTestId('qarz-avans').textContent).toContain('Avans');
    expect(screen.getByTestId('qarz-avans').textContent).toContain('250');
    cleanup();
    r(<QarzSon v={400} />);
    expect(screen.queryByTestId('qarz-avans')).toBeNull();
    cleanup();
    r(<QarzSon v={null} />);
    expect(screen.getByText('kiritilmagan')).toBeTruthy();
  });
});

describe('tolovDaraja (M-08)', () => {
  const sh = [{ id: 7, raqam: 'S-7', nom: null, qqs_bilan: 1000, obyektlar: [1, 2], f2_qqs_bilan: null, tolangan: 300 }];
  it('obyektda to‘lov bor — obyekt darajasi; yo‘q, lekin shartnomada bor — shartnoma darajasi manbasi bilan; ikkalasida yo‘q — yoq', () => {
    const p = panel([obyekt(1, 7), obyekt(2, 7, { tolangan: 50, tolangan_foiz: 5 }), obyekt(3, null)], sh);
    expect(tolovDaraja(p.obyektlar[0], p.shartnomalar)).toEqual({ daraja: 'shartnoma', shartnomaId: 7, raqam: 'S-7', summa: 300 });
    expect(tolovDaraja(p.obyektlar[1], p.shartnomalar)).toEqual({ daraja: 'obyekt' });
    expect(tolovDaraja(p.obyektlar[2], p.shartnomalar)).toEqual({ daraja: 'yoq' });
  });
  it('shartnoma to‘lovi ham null — «yoq» (0 emas)', () => {
    const p = panel([obyekt(1, 7)], [{ ...sh[0], tolangan: null }]);
    expect(tolovDaraja(p.obyektlar[0], p.shartnomalar)).toEqual({ daraja: 'yoq' });
  });
  it('matritsa: shartnoma darajasidagi to‘lov «kiritilmagan» emas — daraja va manba ko‘rsatiladi; avans yorlig‘i qarz ustunida', () => {
    const p = panel([obyekt(1, 7, { qarz: -120 }), obyekt(3, null)], sh);
    r(<ObyektlarMatritsa p={p} />);
    const d = within(screen.getByTestId('obyekt-matritsa')).getByTestId('tolov-shartnoma-daraja');
    expect(d.textContent).toContain('300');
    expect(d.textContent).toContain('shartnoma darajasida');
    expect(d.textContent).toContain('S-7');
    expect(d.textContent).toContain('taqsimoti');
    expect(screen.getByTestId('obyekt-matritsa').querySelector('[data-testid="qarz-avans"]')?.textContent).toContain('120');
  });
});
