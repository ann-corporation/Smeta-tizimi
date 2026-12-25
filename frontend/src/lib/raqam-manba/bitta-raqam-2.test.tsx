/** 2-to'lqin: bugungi pul (0 emas), shartnoma darajasidagi to'lov, qabul kutilmoqda, t2_akt havolasi, portfel jami. Sintetik ma'lumot. */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PulBugunKorinishi, pulQoldigi } from './PulBugun';
import { obyektKutilmoqda, shartnomaDarajasidagiTolov } from './index';
import { bajarilishFoizi } from '../../admin/zakazchik/obyekt-portali-yordam';
import { portfelJami, yopilmaganAvans } from '../../admin/zakazchik/bugun-yordam';
import { kartaHavolasi } from '../kutilmoqda/kutilmoqda';
import type { RahbarPanel } from '../../api/t2-rahbar-panel';
import type { BugunObyekt } from '../../api/t2-tomon';
import type { BuxOsvQator } from '../../api/t2-bux-hisob';

afterEach(cleanup);
const q = (kod: string, yopilish: number) => ({ kod, yopilish }) as BuxOsvQator;
const panel = (tolangan: number | null) => ({
  obyektlar: [{ obyekt_id: 1, tolangan: 100 }, { obyekt_id: 2, tolangan: null }],
  shartnomalar: [{ id: 9, obyektlar: [1, 2], tolangan }],
  qabul: { jami: {}, obyektlar: [{ obyekt_id: 1, qabul: 0, qabul_qilinmagan: 250 }] },
}) as unknown as RahbarPanel;
const ob = (o: Partial<BugunObyekt>) => ({ obyekt_id: 1, shartnoma_id: null, f2: null, f3: null, tolangan: null, qarz: null, smeta: null, fakt: null, shartnoma_summa: null, ...o }) as BugunObyekt;

describe('bugungi pul', () => {
  it('kassa/bank hisoblari yig‘indisi; hisob yo‘q bo‘lsa null (0 emas)', () => {
    expect(pulQoldigi([q('5010', 10), q('5110', 20.5), q('4010', 999)])).toBe(30.5);
    expect(pulQoldigi([q('4010', 999)])).toBeNull();
  });
  it('manba yo‘q — «—» va sababi, 0 yo‘q', () => {
    render(<PulBugunKorinishi pul={null} sabab="Kassa va bank bo‘yicha provodka kiritilmagan." />);
    expect(screen.getByTestId('pul-kassa').textContent).toContain('—');
    expect(screen.getByTestId('pul-7kun').textContent).toContain('—');
    expect(screen.getByTestId('pul-7kun').textContent).toContain('muddati saqlanmaydi');
  });
});

describe('qarz qatorlari', () => {
  it('shartnoma to‘lovi obyektga taqsimlanmaydi, alohida ko‘rinadi', () => {
    expect(shartnomaDarajasidagiTolov(panel(400), 1)).toBe(300);
    expect(shartnomaDarajasidagiTolov(panel(100), 1)).toBeNull();
    expect(shartnomaDarajasidagiTolov(panel(null), 1)).toBeNull();
    expect([obyektKutilmoqda(panel(0), 1), obyektKutilmoqda(panel(0), 2)]).toEqual([250, null]);
  });
  it('avans qabul qilingan F-2 dan; eski serverda tasdiqlangandan', () => {
    const f2 = { soni: 1, oxirgi_oy: null, qqs_bilan: 500 };
    const tolangan = { soni: 1, summa: 700, oxirgi_sana: null };
    const yangi = ob({ f2: { ...f2, qabul_qqs: 200 }, tolangan });
    const eski = ob({ f2, tolangan });
    expect([yopilmaganAvans(yangi, [yangi]), yopilmaganAvans(eski, [eski])]).toEqual([500, 200]);
  });
  it('umumiy shartnomaning BIR XIL summasi portfel jamida bir marta', () => {
    const t = { soni: 1, summa: 100, oxirgi_sana: null };
    const j = portfelJami([ob({ shartnoma_id: 4, tolangan: t, qarz: 50 }), ob({ obyekt_id: 2, shartnoma_id: 4, tolangan: t, qarz: 50 })]);
    expect([j.tolangan.summa, j.qarz.summa]).toEqual([100, 50]);
  });
});

it('bajarilish: ustamali / shartnoma (QQSsiz); tasdiq kutayotgan F-2 havolasi', () => {
  expect(bajarilishFoizi(49, 1000)).toBe(4.9);
  expect(bajarilishFoizi(undefined, 1000)).toBeNull();
  expect(kartaHavolasi({ manba_jadval: 't2_akt', manba_id: 5, obyekt_id: 3 })).toBe('/admin/f2-tarix?obyekt=3');
});
