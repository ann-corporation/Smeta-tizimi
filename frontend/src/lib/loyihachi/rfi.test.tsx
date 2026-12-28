/** r7-loyihachi: ro'yxat, AI javobi va Bosh bir ta'rifdan sanaydi; tomon yo'l xaritasi va tasdiqsiz chiqarish. Sintetik ma'lumot. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const m = vi.hoisted(() => ({ murojaatlar: vi.fn(), bm: vi.fn(), chiqar: vi.fn(async () => ({ ok: true })) }));
vi.mock('../../api/t2-tomon', () => ({ murojaatlarOl: m.murojaatlar }));
vi.mock('../../api/t2-loyihachi', () => ({ chizmaBuyurtmachilariOl: m.bm, revizyaChiqar: m.chiqar, revizyaChiqarBuyurtmachiga: vi.fn(), revizyaChiqarTogridan: vi.fn(), revizyaBekor: vi.fn() }));

import { javobsizSavollar } from './chizma-davom';
import { tekshiruvQoshib } from './rfi-kutilmoqda';
import { rolHisobla } from '../raqam-manba/tez-rol';
import type { TezManba } from '../raqam-manba/tez-savol-yadro';
import { partiyaKodi } from '../../qobiq/tomon/tomonPartiya';
import { ChiqarishPaneli } from '../../admin/loyihachi/ChizmaRuxsat';

const s = (id: number, menga: boolean, holat: string, muddat: string | null) => ({ id, turi: 'savol', holat, muddat, menga, sarlavha: `S${id}`, qarshi_nom: 'P', yangilandi: '2026-12-20' });
const ROYXAT = [s(1, false, 'ochiq', '2026-12-22'), s(2, true, 'ochiq', null)];
const tarjima = (k: string, p: Record<string, unknown> = {}) => k.replace(/\{(\w+)\}/g, (_, x) => String(p[x]));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('javobsiz RFI: bitta ta‘rif', () => {
  it('AI soni ro‘yxatdagi bilan teng (men yozgani ham)', async () => {
    const royxat = javobsizSavollar(ROYXAT, '2026-12-28');
    const oqi = async (x: { api: string }) => (x.api === 'loyihachi' ? { ok: true, savol_menga: 1, savol_kechikkan: 0, qaror_kutmoqda: 0 } : { ok: true, natija: ROYXAT.filter((q) => !q.menga) });
    const r = await rolHisobla({ tur: 'rfi' }, { kompaniyaId: 1, bugun: '2026-12-28' }, { oqi } as unknown as TezManba, tarjima as never);
    const gap = (r as { gap: string }).gap;
    expect(gap).toContain(`**${royxat.length}** ta`);
    expect(gap).toContain(`muddati o‘tgani: **${royxat.filter((q) => q.kechikdi).length}**`);
  });
  it('Bosh: javob kelgan savolim «sizdan kutilmoqda»ga qo‘shiladi, takrorsiz', async () => {
    m.murojaatlar.mockResolvedValue({ ok: true, natija: [s(3, false, 'bajarildi', '2026-12-22')] });
    const r = await tekshiruvQoshib(7, { jami: 0, qatorlar: [] as never[] });
    expect(m.murojaatlar).toHaveBeenCalledWith(7, { yonalish: 'mendan', holat: 'bajarildi' });
    expect(r.jami).toBe(1);
    expect((await tekshiruvQoshib(7, r)).jami).toBe(1);
    m.murojaatlar.mockResolvedValue({ ok: true });
    expect((await tekshiruvQoshib(7, { jami: 0, qatorlar: [] as never[] })).jami).toBe(0);
  });
  it('server bugun sanog‘i ham turi savol + holat ochiq', () => {
    const sql = readFileSync(resolve(__dirname, '../../../../supabase/migrations/20270221100000_t2_chizma_ishga_ruxsat_v1.sql'), 'utf8');
    const i = sql.indexOf("'savol_menga'");
    expect(i).toBeGreaterThan(-1);
    expect(sql.slice(i, i + 300)).toMatch(/turi\s*=\s*'savol'[\s\S]*holat\s*=\s*'ochiq'|holat\s*=\s*'ochiq'[\s\S]*turi\s*=\s*'savol'/);
  });
});

describe('tomon va tasdiqsiz chiqarish', () => {
  it('faqat pudratchi bo‘lmagan kompaniya tomon hisoblanadi', () => {
    expect(partiyaKodi(['loyihachi'])).toBe('loyihachi');
    expect(partiyaKodi(['loyihachi', 'bosh_pudratchi'])).toBeNull();
    expect(partiyaKodi([])).toBeNull();
  });
  it('buyurtmachi bog‘lanmagan — rozilik belgilanmaguncha chiqarish yopiq', async () => {
    m.bm.mockResolvedValue({ ok: true, natija: { buyurtmachilar: [] } });
    render(<ChiqarishPaneli kompaniyaId={1} toplam={{ id: 9, aloqa_id: 4 } as never} r={{ id: 2, revizya: 1, document_id: 1 } as never}
      aloqalar={[{ id: 4, qarshi_nom: 'Pudrat', qarshi_rol: 'bosh_pudratchi', holat: 'faol' }] as never} matn="" setMatn={() => {}} band={false} bajar={async (f) => { await f(); }} />);
    await screen.findByRole('alert');
    const tugma = screen.getByRole('button', { name: 'Ishga chiqarish' }) as HTMLButtonElement;
    expect(tugma.disabled).toBe(true);
    expect(screen.getByText(/Bosh pudratchi/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: /roziman/ }));
    fireEvent.click(tugma);
    expect(m.chiqar).toHaveBeenCalledWith(1, 2, [4], '');
  });
});
