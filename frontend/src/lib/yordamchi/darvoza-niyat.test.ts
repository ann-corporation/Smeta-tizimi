import { describe, expect, it } from 'vitest';
import { NAV_SAHIFALAR } from '../nav/navReestr';
import { sozlar, sozMosligi } from './matn';
import { niyatAniqla } from './niyat';
import { sahifaIboralari } from './sahifa-qidiruv';
import { SAHIFA_SINONIM } from './sinonim';

const HAMMA = NAV_SAHIFALAR.map((s) => ({ yol: s.yol, nom: s.nom, guruh: s.guruh.nom }));
const DARVOZASIZ = HAMMA.filter((s) => s.yol !== '/admin/darvoza');
const och = (matn: string, sahifalar = HAMMA) => { const n = niyatAniqla(matn, { sahifalar, obyektlar: [], bugun: new Date(2026, 11, 23) }); return n.tur === 'navigatsiya' ? n.sahifa.yol : n.tur; };

describe('«Darvoza» ovozli/yozma navigatsiyasi', () => {
  it.each(['darvozani och', 'darvoza jurnalini och', 'qorovul jurnalini och', 'открой проходную', 'открой журнал охраны', 'open site gate', 'open gate log'])('%s -> Darvoza', (m) => {
    expect(och(m)).toBe('/admin/darvoza');
  });
  it('boshqa sahifalarning birorta iborasini o‘ziga tortib olmaydi (natija Darvoza yo‘q paytdagidek)', () => {
    const farq: string[] = [];
    // Sahifa faqat bitta iborasining HAMMA so'zi so'rovda bo'lsa nomzod bo'ladi — sekin solishtirish shularga kifoya.
    const meniki = sahifaIboralari('/admin/darvoza', 'Darvoza');
    const nomzod = (matn: string) => { const t = sozlar(matn); return meniki.some((ib) => ib.every((w) => t.some((x) => sozMosligi(x, w) > 0))); };
    expect(nomzod('darvoza jurnalini och')).toBe(true);
    for (const s of DARVOZASIZ) {
      const x = SAHIFA_SINONIM[s.yol]; if (!x) continue;
      const iboralar = [`${s.nom} och`, ...(x.uz ?? []).map((i) => `${i} och`), ...x.ru.map((i) => `открой ${i}`), ...x.en.map((i) => `open ${i}`)];
      for (const i of iboralar.filter(nomzod)) { const bor = och(i); const yoq = och(i, DARVOZASIZ); if (bor !== yoq) farq.push(`${i}: ${yoq} -> ${bor}`); }
    }
    expect(farq).toEqual([]);
  });
});
