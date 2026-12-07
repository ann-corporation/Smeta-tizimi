import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tokenHolatOl: vi.fn(), panel: vi.fn() }));
vi.mock('../../api/t2-token', async (asl) => ({ ...(await asl<typeof import('../../api/t2-token')>()), tokenHolatOl: m.tokenHolatOl }));
vi.mock('../../umumiy/ui/ai-yordamchi/AiYordamchiPanel', () => ({
  AiYordamchiPanel: (p: { sarlavha: string; vositalar: { sahifa: string } }) => { m.panel(p); return <div data-testid="ai-panel">{p.sarlavha}</div>; },
}));

import QabulTayyorlikAi from './QabulTayyorlikAi';
import { qabulAiAmalTekshir, qabulAiKontekst, qabulAiOqi, type QabulAiMalumot } from './qabul-tayyorlik-ai';

const taqdim = (o: Record<string, unknown> = {}) => ({
  id: 1, aloqa_id: 1, resurs: 'aosr', nom: 'AOSR 1', oy: '2026-09-01', holat: 'qabul', qarshi_nom: 'Sinov Qurilish', obyekt_nom: 'Obyekt', qaror_izoh: null, ...o,
}) as never;
const murojaat = (o: Record<string, unknown> = {}) => ({ id: 11, turi: 'predpisaniya', sarlavha: 'Armatura', holat: 'ochiq', obyekt_nom: 'Obyekt', qarshi_nom: 'Nazorat', muddat: '2026-12-10', kechikkan: true, ...o }) as never;
const lab = (o: Record<string, unknown> = {}) => ({ id: 21, sinov_nom: 'Beton siqilish', natija: 'mos_emas', protokol_raqam: 'P-5', protokol_sana: null, konstruksiya: 'Poydevor', qayta_sinov: false, xulosa: 'Past mustahkamlik', ...o }) as never;
const malumot = (o: Partial<QabulAiMalumot> = {}): QabulAiMalumot => ({
  obyektNom: 'Obyekt', taqdimlar: [taqdim(), taqdim({ id: 2, holat: 'yuborilgan' })], murojaatlar: [murojaat(), murojaat({ id: 12, holat: 'yopildi' })], lab: [lab(), lab({ id: 22, natija: 'mos' })], ...o,
});

afterEach(() => { cleanup(); m.tokenHolatOl.mockReset(); m.panel.mockReset(); });

describe('qabulAiKontekst', () => {
  it('buyurtmachi ko‘rinishi, amal taqiqi va band xulosalari; hujjatsiz F-2 — «—»', () => {
    const k = qabulAiKontekst(malumot());
    expect(k).toContain('BUYURTMACHI');
    expect(k).toContain('AMAL TAKLIF QILMANG');
    expect(k).toContain('yakuniy qabul dalolatnomasi');
    expect(k).toContain('АОСР: jami 2, qabul qilingan 1, qaror kutmoqda 1');
    expect(k).toContain('F-2 aktlar: taqdim qilingan hujjat yo‘q (—)');
    expect(k).toContain('Ochiq murojaat va predpisaniyalar: 1');
    expect(k).toContain('mos emas 1');
  });

  it('yuklanmagan murojaat / lab / obyekt nomi — «—», hech qachon 0', () => {
    const k = qabulAiKontekst(malumot({ murojaatlar: null, lab: null }));
    expect(k).toContain('Ochiq murojaat va predpisaniyalar: ma’lumot yo‘q (—)');
    expect(k).toContain('Laboratoriya natijalari: ma’lumot yo‘q (—)');
    expect(qabulAiKontekst(malumot({ obyektNom: null }))).toContain('Ochiq murojaat va predpisaniyalar: ma’lumot yo‘q (—)');
  });
});

describe('qabulAiOqi', () => {
  it('tekshir — band bo‘yicha batafsil elementlar', () => {
    const d = malumot();
    expect(qabulAiOqi(d, { vosita: 'tekshir', arg: 'aosr' })).toContain('[2] AOSR 1');
    expect(qabulAiOqi(d, { vosita: 'tekshir', arg: 'f2' })).toContain('hujjat yo‘q');
    expect(qabulAiOqi(d, { vosita: 'tekshir', arg: 'murojaat' })).toContain('KECHIKKAN');
    expect(qabulAiOqi(d, { vosita: 'tekshir', arg: 'murojaat' })).not.toContain('[12]');
    expect(qabulAiOqi(d, { vosita: 'tekshir', arg: 'lab' })).toContain('Past mustahkamlik');
    expect(qabulAiOqi(d, { vosita: 'tekshir', arg: 'lab' })).not.toContain('[22]');
    expect(qabulAiOqi(d, { vosita: 'tekshir', arg: 'boshqa' })).toContain('Band topilmadi');
    expect(qabulAiOqi(malumot({ lab: null }), { vosita: 'tekshir', arg: 'lab' })).toContain('(—)');
  });

  it('holat — butun xulosa; boshqa vosita — tushunarli rad; amal yaroqsiz', () => {
    expect(qabulAiOqi(malumot(), { vosita: 'holat', arg: null })).toContain('Laboratoriya natijalari');
    expect(qabulAiOqi(malumot(), { vosita: 'narx', arg: 'x' })).toContain('buyurtmachi ko‘rinishida yo‘q');
    expect(qabulAiAmalTekshir({ tur: 'f2_hajm', qator: 1, qiymat: '5', izoh: '' })).toBeTruthy();
  });
});

describe('QabulTayyorlikAi tugmasi', () => {
  it('narx ma’lum bo‘lsa taxminiy token; bosilganda panel ochiladi', async () => {
    m.tokenHolatOl.mockResolvedValue({ ok: true, natija: {
      narxlar: [{ amal: 'ai_kirish', birlik: 1000, token: 1 }, { amal: 'ai_chiqish', birlik: 1000, token: 2 }],
      sozlama: { token_som: 100, foyda_foiz: 0 } } });
    render(<QabulTayyorlikAi kompaniyaId={5} malumot={malumot()} />);
    expect(screen.queryByTestId('ai-panel')).toBeNull();
    expect(m.tokenHolatOl).toHaveBeenCalledWith(5);
    fireEvent.click(screen.getByTestId('qabul-ai'));
    expect(screen.getByTestId('ai-panel')).toBeTruthy();
    expect(m.panel.mock.calls[0][0].vositalar.sahifa).toBe('f2');
  });

  it('token holati olinmasa narx chipi chiqmaydi', async () => {
    m.tokenHolatOl.mockResolvedValue({ ok: false, error: 'x' });
    render(<QabulTayyorlikAi kompaniyaId={5} malumot={malumot()} />);
    await Promise.resolve();
    expect(screen.queryByTestId('qabul-ai-narx')).toBeNull();
  });
});
