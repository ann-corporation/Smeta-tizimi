import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tokenHolatOl: vi.fn(), panel: vi.fn() }));
vi.mock('../../api/t2-token', async (asl) => ({ ...(await asl<typeof import('../../api/t2-token')>()), tokenHolatOl: m.tokenHolatOl }));
vi.mock('../../umumiy/ui/ai-yordamchi/AiYordamchiPanel', () => ({
  AiYordamchiPanel: (p: { sarlavha: string; vositalar: { sahifa: string } }) => { m.panel(p); return <div data-testid="ai-panel">{p.sarlavha}</div>; },
}));

import F2BayroqAi from './F2BayroqAi';
import { bayroqAiAmalTekshir, bayroqAiKontekst, bayroqAiOqi, KONTEKST_QATOR, type BayroqAiNatija } from './f2-bayroq-ai';

const muammo = (i: number, o: Record<string, unknown> = {}) => ({ qator_id: i, kod: `Е06-${i}`, nom: `Beton ${i}`, birlik: 'm3', f2_hajm: 10, fakt_hajm: 8, yashirin: true, akt_holat: null, muammo: 'akt_yoq', ...o });
const natija = (o: Partial<BayroqAiNatija> = {}, muammolar: unknown[] = [muammo(1)]): BayroqAiNatija => ({
  taqdim: { id: 7, nom: 'F-2 №7', obyekt_nom: 'Sinov obyekt', qarshi_nom: 'Sinov Qurilish', oy: '2026-09-01' },
  tekshiruv: { akt_id: 1, xulosa: { jami_qator: 10, yashirin_qator: 3, akt_tasdiqlangan: 1, akt_kutmoqda: 0, akt_yoq: 1, fakt_korinadi: true, hajm_oshgan: null, fakt_yoq: 0 }, muammolar } as never,
  xato: null,
  ...o,
});

afterEach(() => { cleanup(); m.tokenHolatOl.mockReset(); m.panel.mockReset(); });

describe('bayroqAiKontekst', () => {
  it('buyurtmachi ko‘rinishi, amal taqiqi va har akt xulosasi; noma’lum son «—» (0 emas)', () => {
    const k = bayroqAiKontekst([natija()]);
    expect(k).toContain('BUYURTMACHI');
    expect(k).toContain('AMAL TAKLIF QILMANG');
    expect(k).toContain('АКТ [7] «F-2 №7»');
    expect(k).toContain('[#1] Е06-1 Beton 1 (m3)');
    expect(k).toContain('hajm faktdan katta: —');
  });

  it('ko‘p qatorda faqat chegaragacha, qolgani tekshir vositasiga yo‘naltiriladi', () => {
    const k = bayroqAiKontekst([natija({}, Array.from({ length: KONTEKST_QATOR + 3 }, (_, i) => muammo(i + 1)))]);
    expect(k).toContain('yana 3 qator (tekshir 7)');
    expect(k).not.toContain(`[#${KONTEKST_QATOR + 1}]`);
  });

  it('fakt yopiq va tekshiruv ochilmagan holatlar aniq aytiladi', () => {
    const yopiq = natija();
    yopiq.tekshiruv!.xulosa.fakt_korinadi = false;
    expect(bayroqAiKontekst([yopiq])).toContain('fakt hajmini ochmagan');
    expect(bayroqAiKontekst([natija({ tekshiruv: null, xato: 'Ruxsat yo‘q' })])).toContain('tekshiruv ochilmadi: Ruxsat yo‘q');
    expect(bayroqAiKontekst([])).toContain('akti yo‘q');
  });
});

describe('bayroqAiOqi', () => {
  it('tekshir — akt id yoki nomi bo‘yicha barcha qatorlar; topilmasa mavjud aktlar ro‘yxati', () => {
    const n = [natija({}, [muammo(1), muammo(2, { muammo: 'hajm_oshgan' })])];
    expect(bayroqAiOqi(n, { vosita: 'tekshir', arg: '7' })).toContain('F-2 hajmi fakt hajmidan katta');
    expect(bayroqAiOqi(n, { vosita: 'tekshir', arg: 'f-2 №7' })).toContain('[#2]');
    expect(bayroqAiOqi(n, { vosita: 'tekshir', arg: '99' })).toContain('Akt topilmadi');
  });

  it('holat — xulosa; boshqa vosita — tushunarli rad', () => {
    expect(bayroqAiOqi([natija()], { vosita: 'holat', arg: null })).toContain('yo‘q 1');
    expect(bayroqAiOqi([natija()], { vosita: 'narx', arg: 'beton' })).toContain('buyurtmachi ko‘rinishida yo‘q');
  });

  it('har amal taklifi yaroqsiz — yozuv yo‘q', () => {
    expect(bayroqAiAmalTekshir({ tur: 'f2_hajm', qator: 1, qiymat: '5', izoh: '' })).toBeTruthy();
  });
});

describe('F2BayroqAi tugmasi', () => {
  it('narx ma’lum bo‘lsa taxminiy token ko‘rsatiladi; bosilganda panel ochiladi', async () => {
    m.tokenHolatOl.mockResolvedValue({ ok: true, natija: {
      narxlar: [{ amal: 'ai_kirish', birlik: 1000, token: 1 }, { amal: 'ai_chiqish', birlik: 1000, token: 2 }],
      sozlama: { token_som: 100, foyda_foiz: 0 } } });
    render(<F2BayroqAi kompaniyaId={5} natijalar={[natija()]} />);
    expect(screen.queryByTestId('ai-panel')).toBeNull();
    expect(m.tokenHolatOl).toHaveBeenCalledWith(5);
    fireEvent.click(screen.getByTestId('f2-bayroq-ai'));
    expect(screen.getByTestId('ai-panel')).toBeTruthy();
    expect(m.panel.mock.calls[0][0].vositalar.sahifa).toBe('f2');
  });

  it('token holati olinmasa narx chipi chiqmaydi (taxmin to‘qilmaydi)', async () => {
    m.tokenHolatOl.mockResolvedValue({ ok: false, error: 'x' });
    render(<F2BayroqAi kompaniyaId={5} natijalar={[natija()]} />);
    await Promise.resolve();
    expect(screen.queryByTestId('f2-bayroq-ai-narx')).toBeNull();
  });
});
