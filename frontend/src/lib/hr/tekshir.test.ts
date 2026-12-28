import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { davomatsizmi, muddatiOtganlar, pinflTekshir, tabelBoshliqlari, tabelTekshirNaryadlari } from './tekshir';
import { t13Yoz, yarimJami } from './hujjat/t13';
import type { HrKun, HrXodim } from '../../api/t2-hr';

const kunlar = Array.from({ length: 31 }, (_, i) => ({ sana: `2026-12-${String(i + 1).padStart(2, '0')}`, hafta: 1, tur5: 'ish', tur6: 'ish', nom: null })) as HrKun[];
const x = { kadr_id: 1, ism: 'A', hr_bor: true, grafik: 5, qabul_sana: '2026-12-02', bosh_sana: null, pii: { pinfl: '12345678901234' } } as unknown as HrXodim;

describe('kadr tekshiruvlari', () => {
  it('bo‘shliq: qabuldan oldin, ta’til va bugundan keyin sanalmaydi', () => {
    const r = tabelBoshliqlari([x], kunlar, [{ kadr_id: 1, kunlar: { '3': 'K' } } as never], [{ kadr_id: 1, holat: 'reja', dan: '2026-12-04', gacha: '2026-12-05' } as never], '2026-12-07');
    expect(r).toEqual([{ kadr_id: 1, ism: 'A', kunlar: [2, 6] }]);
  });
  it('muddati o‘tgan va tugayotgan; muddatsiz va bekor kirmaydi', () => {
    const r = muddatiOtganlar([{ kadrId: 1, tur: 'a', amalGacha: '2026-12-01', bekor: false }, { kadrId: 2, tur: 'b', amalGacha: '2027-01-10', bekor: false }, { kadrId: 3, tur: 'c', amalGacha: null, bekor: false }, { kadrId: 4, tur: 'd', amalGacha: '2026-01-01', bekor: true }], '2026-12-27');
    expect(r.map((g) => [g.kadrId, g.otgan])).toEqual([[1, true], [2, false]]);
  });
  it('naryad: faqat shu oyda tugagan qabul qilingan; davomatsiz', () => {
    const n = (holat: string, gacha: string | null) => ({ holat, davr_dan: '2026-12-01', davr_gacha: gacha }) as never;
    expect(tabelTekshirNaryadlari([n('qabul', '2026-12-10'), n('berildi', '2026-12-10'), n('qabul', '2026-11-30'), n('qabul', null)], '2026-12')).toHaveLength(1);
    expect(davomatsizmi([{ soat: 0 } as never])).toBe(true);
    expect(davomatsizmi([{ soat: 8 } as never])).toBe(false);
  });
  it('PINFL: uzunlik va takror', () => {
    expect(pinflTekshir('', null, [x])).toBeNull();
    expect(pinflTekshir('123', null, [x])?.xato).toBe('uzunlik');
    expect(pinflTekshir('12345678901234', null, [x])).toEqual({ xato: 'takror', kim: 'A' });
    expect(pinflTekshir('12345678901234', 1, [x])).toBeNull();
  });
  it('yarim oylik tabel: yig‘indilar belgilardan, namuna yozuvi bor', () => {
    expect(yarimJami({ '1': 'K', '16': 'K', '17': 'O' }, 16, 31)).toMatchObject({ K: 1, O: 1 });
    const k = XLSX.read(t13Yoz({ kompaniyaNom: 'Sinov', rahbar: null, rahbarLavozim: null, oy: '2026-12', kunlar, xodimlar: [{ kadr_id: 1, ism: 'A', lavozim: 'usta' }], tabel: [{ kadr_id: 1, kunlar: { '1': 'K', '20': 'K' } } as never] }), { type: 'array' });
    const m = JSON.stringify(XLSX.utils.sheet_to_json(k.Sheets[k.SheetNames[0]], { header: 1 }));
    for (const s of ['НАМУНА', '1–15', '16–31']) expect(m).toContain(s);
  });
});
