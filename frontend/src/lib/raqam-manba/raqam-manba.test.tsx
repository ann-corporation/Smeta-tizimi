/** Bitta raqam: bir xil kirish — har ekranda aynan bir xil son. Faqat sintetik ma'lumot. */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { rahbarPanelTozala } from '../../api/t2-rahbar-panel';
import { RahbarKartalar, ObyektlarMatritsa, PulOqimi } from '../../components/rahbar-panel/RahbarMarkaz';
import { MoliyaUstunlari } from '../../components/rahbar-panel/RahbarGrafiklar';
import { KopikKorinishi } from '../../components/pul-va-zarar/Kopik';
import { BuyurtmachiQarziKorinishi } from './BuyurtmachiQarzi';
import {
  avans, daromad, manbaNomi, obyektQarzi, qarz, raqamliPanel, shartnomaFoizi, shartnomaQarzi, smetaShartnomadanKatta, topshirilmagan,
} from './index';

afterEach(cleanup);
const paket = (q: number) => ({ qqs_bilan: q, qqs: 0, ustamali: q, ustamasiz: q, kesim: {}, soat: {}, subpudratchilar: [] });
const xom = (tolangan: number | null, qabul: number | null | 'yoq') => ({
  ok: true,
  kartalar: {
    portfel: { shartnoma_qqs_bilan: 8000, shartnoma_soni: 1, smeta: paket(9000) },
    bajarildi: { davr: paket(7000), jami: paket(7000), akt_soni: 2, foiz_smeta: 77.8, foiz_shartnoma: 87.5, reestr: null },
    tolandi: { davr: tolangan, jami: tolangan, yozuv_soni: tolangan == null ? 0 : 1, manbalar_yoq: [] },
    debitor: { qiymat: tolangan == null ? null : 7000 - tolangan, hujjatlangan: 7000, tolangan, yosh: null, asos: 'f2_tasdiqlangan', manbalar_yoq: [] },
    kreditor: { qiymat: null, manbalar_yoq: ['sklad_kirim', '1c_prixod'] },
    rentabellik: { daromad: 6250, tannarx: null, marja: null, foiz: null, manbalar_yoq: ['xarajat'] },
  },
  pul_oqimi: { oylar: [], prognoz: { kun: 90, qoralama_f2: 10, tolanmagan_f2: tolangan == null ? null : 7000 - tolangan, kutilayotgan: null, majburiyatlar: null, manbalar_yoq: [] } },
  obyektlar: [{
    obyekt_id: 1, nom: 'Sintetik A', holat: 'faol', loyiha_id: null, loyiha_nom: null, shartnoma: null, smeta: paket(9000), fakt: paket(7500), f2: paket(7000),
    f2_qoralama: { qqs_bilan: null, ustamali: null, soni: 0 }, f3: null, tolangan, tolangan_foiz: null, qarz: tolangan == null ? null : 7000 - tolangan, marja_foiz: null,
    bajarilish: { fakt: null, f2: null, f3: null }, signal: { soni: 0, kritik: 0, eng_kop: null },
  }],
  diqqat: [{ kod: 'fakt_topshirilmagan', obyekt_id: 1, nom: 'Sintetik A', summa_tasir: 500.01, soni: null }],
  tasdiq_kutmoqda: [], signal_guruh: [],
  shartnomalar: [{ id: 7, raqam: 'S-7', nom: null, qqs_bilan: 8000, obyektlar: [1], f2_qqs_bilan: 7000, tolangan }],
  ...(qabul === 'yoq' ? {} : {
    qabul: {
      versiya: 1,
      jami: { tasdiqlangan: 7000, qabul, qabul_qilinmagan: qabul == null ? null : 7000 - qabul, yuborilgan: 0, akt_soni: 2, qabul_soni: 1, yosh: { k0_30: 0, k30_60: 0, k60: 0 } },
      obyektlar: [{ obyekt_id: 1, qabul, qabul_qilinmagan: qabul == null ? null : 7000 - qabul, akt_soni: 2, qabul_soni: 1 }],
    },
  }),
});
const panel = (tolangan: number | null, qabul: number | null | 'yoq') => rahbarPanelTozala(xom(tolangan, qabul) as unknown as Record<string, unknown>);
const moliya = { ulangan: true, jami_tolangan: 1000, jami_xarajat: 0, jami_debitor: 999999 } as unknown as Parameters<typeof MoliyaUstunlari>[0]['moliya'];
const matn = (id: string) => screen.getByTestId(id).textContent!.replace(/[\s ]/g, '');

describe('raqam-manba', () => {
  it('qarz = qabul qilingan F-2 − to‘lovlar; qabul qilinmagani alohida; hamma tanlovchi bir xil', () => {
    const p = panel(1000, 4000);
    expect(qarz(p)).toMatchObject({ qiymat: 3000, asos: 'qabul', hujjat: 4000, qabulQilinmagan: 3000 });
    expect(obyektQarzi(p, p.obyektlar[0])).toBe(3000);
    expect(shartnomaQarzi(p, 7)).toBe(3000);
    expect(shartnomaQarzi(p, 99)).toBeNull();
    const r = raqamliPanel(p);
    expect([r.kartalar.debitor.qiymat, r.obyektlar[0].qarz, r.pul_oqimi.prognoz.tolanmagan_f2, r.pul_oqimi.prognoz.kutilayotgan]).toEqual([3000, 3000, 3000, 3010]);
    expect(raqamliPanel(r)).toEqual(r);
    expect(qarz(r).qiymat).toBe(3000);
  });
  it('to‘lov qabuldan ko‘p — avans; to‘lov kiritilmagan yoki qabul noma’lum — null (0 emas)', () => {
    expect(avans(panel(5000, 4000))).toBe(1000);
    expect(avans(panel(1000, 4000))).toBe(0);
    expect(qarz(panel(null, 4000)).qiymat).toBeNull();
    expect(avans(panel(1000, null))).toBeNull();
    expect(shartnomaQarzi(panel(1000, null), 7)).toBeNull();
  });
  it('server `qabul` bermasa — avvalgi son va ta’rif asosi «tasdiqlangan»', () => {
    const p = panel(1000, 'yoq');
    expect(qarz(p)).toMatchObject({ qiymat: 6000, asos: 'tasdiqlangan', qabulQilinmagan: null });
    expect(raqamliPanel(p).kartalar.debitor.qiymat).toBe(6000);
  });
  it('bir xil kirish — karta, matritsa, prognoz, moliya chizmasi, ko‘prik va Qarzdorlik bir xil sonni ko‘rsatadi', () => {
    const p = raqamliPanel(panel(1000, 4000));
    render(<MemoryRouter><RahbarKartalar p={p} /><ObyektlarMatritsa p={p} /><PulOqimi p={p} />
      <MoliyaUstunlari moliya={moliya} qarz={qarz(p).qiymat} />
      <KopikKorinishi n={{ joylar: [] } as never} b={null} q={qarz(p)} />
      <BuyurtmachiQarziKorinishi p={p} /></MemoryRouter>);
    const son = (3000).toLocaleString('ru-RU').replace(/[\s ]/g, '');
    expect(matn('obyekt-matritsa')).toContain(son);
    expect(matn('prognoz')).toContain(son);
    expect(matn('buyurtmachi-qarzi-qiymat')).toContain(son);
    expect(screen.getAllByTestId('rahbar-karta')[4].textContent!.replace(/[\s ]/g, '')).toContain(son);
    expect(document.body.textContent).not.toContain('999');
    for (const x of screen.getAllByTestId('qabul-qilinmagan')) expect(x.textContent!.replace(/[\s ]/g, '')).toContain(son);
    expect(screen.getAllByTestId('qanday').length).toBeGreaterThanOrEqual(3);
  });
  it('bajarilish %, daromad, 2 tiyin qoidasi, smeta > shartnoma, manba nomlari', () => {
    expect(shartnomaFoizi(49, 1000)).toBe(4.9);
    expect(shartnomaFoizi(null, 1000)).toBeNull();
    expect(shartnomaFoizi(49, 0)).toBeNull();
    expect(daromad(panel(1000, 4000))).toBe(6250);
    expect(topshirilmagan(100.014, 50.006)).toBe(50);
    expect(smetaShartnomadanKatta(panel(1000, 4000))).toEqual({ soni: 1, farq: 1000 });
    expect(raqamliPanel(panel(1000, 4000)).diqqat[0].summa_tasir).toBe(500);
    expect(['sklad_kirim', '1c_prixod'].map(manbaNomi).join(' ')).not.toMatch(/sklad_kirim|1c_prixod/);
  });
});
