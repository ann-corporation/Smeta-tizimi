/** Egasi 2026-12-31: prorab va PTO ga to'lov va qarz yopiq, smeta va F-2 ochiq. Yopiq son 0 bo'lib ko'rinmasin: aks holda butun F3 «qarz» bo'lib chiqadi. */
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { strFromU8, unzipSync } from 'fflate';
import { shartnomaSvodi, svodJami, type SvodShartnoma } from '../../lib/nakopitelniy-svod';
import { ikkiTomon } from '../../lib/moliya/ikki-tomon';
import { loyihaChizigi } from '../../lib/shartnoma-zanjir-korinish';
import { tolovHolatiSvoddan } from '../../lib/zanjir/tolovHolati';
import { shartnomaSvodXlsx } from '../../lib/nakopitelniy-vedomost-export';
import { IkkiTomon } from './IkkiTomon';
import { ShartnomaZanjir } from './ShartnomaZanjir';
import { ShartnomaQuvur } from '../nakopitelniy/ShartnomaQuvur';
import { GrafikPulOqimi } from '../grafik/GrafikPulOqimi';
import { cashflowHisobla, grafikHisobla, grafikMalumot } from '../../lib/grafik/reja';

vi.mock('../../lib/raqam-manba/useRaqamPanel', () => ({ useRaqamPanel: () => ({ p: null }) }));

const sh = (yopiq: boolean): SvodShartnoma => ({
  id: 1, loyiha_id: 1, raqam: 'T-1', nom: 'Sinov', asosiy: true, holat: 'faol', jami_nds_bilan: 1_000_000, obyektlar: [{ id: 10, nom: 'A' }], ds: [],
  f2: [{ akt_id: 5, obyekt_id: 10, oy: '2026-01-01', raqam: '1', hujjat_jami: 400_000 }],
  f3: [{ id: 7, manba: 'sotuv', raqam: '1', sotuv_sana: '2026-01-31', sotuv_summa: 777_000, nds_foiz: 12, davr_boshi: '2026-01-01', davr_oxiri: '2026-01-31', holat: 'imzolangan', bajarilgan_f2_summa: null, izoh: null, versiya: 1 }],
  ...(yopiq ? { tolovlar: [], tolov_yopiq: true } : { tolovlar: [{ id: 9, sana: '2026-02-01', summa: 300_000, tur: 'tolov' as const, izoh: null }] }),
});
const ochiq = shartnomaSvodi(sh(false)), yopiq = shartnomaSvodi(sh(true));
const html = (x: React.ReactElement) => renderToStaticMarkup(<MemoryRouter>{x}</MemoryRouter>).replace(/[\u00a0\u202f]/g, ' ');
const pul = (x: number | null) => (x == null ? '—' : String(x / 100));

describe('to‘lovlar yopiq (tolov_yopiq)', () => {
  it('hisob: to‘lov va qoldiq null; shartnoma, F2, F3 avvalgidek', () => {
    expect([ochiq.tolov, ochiq.qoldiq]).toEqual([30_000_000, 47_700_000]);
    expect([yopiq.tolov, yopiq.qoldiq]).toEqual([null, null]);
    expect([yopiq.joriy.summa, yopiq.f2, yopiq.f3, yopiq.f3Foiz]).toEqual([ochiq.joriy.summa, ochiq.f2, ochiq.f3, ochiq.f3Foiz]);
  });
  it('jami, ikki tomon, loyiha chizig‘i va zanjir qadami ham noma’lum: qisman yig‘indi yo‘q', () => {
    const j = svodJami([ochiq, yopiq]); expect([j.tolov, j.qoldiq, j.f3]).toEqual([null, null, 2 * ochiq.f3]);
    const b = ikkiTomon([yopiq]).buyurtmachi; expect([b.tushum, b.qarz, b.ortiqcha, b.avans, b.f3]).toEqual([null, null, null, null, 777_000]);
    const c = loyihaChizigi([ochiq, yopiq]); expect([c.tolov, c.tolovUlush, c.f3]).toEqual([null, 0, 1_554_000]);
    expect(tolovHolatiSvoddan([sh(true)], 10)).toBeNull(); expect(tolovHolatiSvoddan([sh(false)], 10)?.qarz).toBe(477_000);
  });
  it('ekranlar: «yopiq» yozadi, qarz deb F3 ni ko‘rsatmaydi', () => {
    for (const x of [html(<ShartnomaZanjir sv={yopiq} />), html(<ShartnomaQuvur shartnoma={100_000_000} f2={yopiq.f2} f3={yopiq.f3} tolov={yopiq.tolov} qoldiq={yopiq.qoldiq} pul={pul} />)]) {
      expect(x).toContain('sizga yopiq'); expect(x).not.toMatch(/to‘lanmagan|qarz yo‘q|mijoz qarzi|to‘lov yozuvi/);
    }
    const i = html(<IkkiTomon svodlar={[yopiq]} />); expect(i).toContain('Sizga yopiq'); expect(i.split('data-testid="b-qarz"')[1].split('</div>')[0]).not.toContain('777');
    expect(html(<ShartnomaZanjir sv={ochiq} />)).toContain('to‘lanmagan'); expect(html(<IkkiTomon svodlar={[ochiq]} />)).not.toContain('Sizga yopiq');
  });
  it('Excel svod: to‘lov va saldo bo‘sh, sababi yozilgan', () => {
    const matn = (x: boolean) => Object.entries(unzipSync(shartnomaSvodXlsx([sh(x)]).bytes)).filter(([k]) => /sharedStrings|sheet1/.test(k)).map(([, v]) => strFromU8(v)).join('');
    expect(matn(true)).toContain('Оплата и сальдо не показаны'); expect(matn(true)).not.toContain('задолженность заказчика');
    expect(matn(false)).toContain('задолженность заказчика'); expect(matn(false)).toContain('300000');
  });
  it('obyekt grafigi: reja va F-2 qoladi, to‘lov va qarz ustuni olinadi', () => {
    const xom = (q: object) => grafikMalumot({ ok: true, bugun: '2030-04-30', obyekt: { id: 1, nom: 'S' }, shartnoma_sana: '2030-03-04', sozlama: [], razdellar: [], paket_smeta: null, paket_fakt: null,
      f2_oylik: [{ oy: '2030-03-01', qqs_bilan: 555, soni: 1, f3_qqs_bilan: null, nomalum: 0 }], tolov_oylik: [], ...q })!;
    const chiz = (q: object) => { const m = xom(q); return html(<GrafikPulOqimi malumot={m} cf={cashflowHisobla(m, grafikHisobla(m))} />); };
    const y = chiz({ tolov_yashirin: true, pul_yashirin: false }), o = chiz({ tolov_oylik: [{ oy: '2030-03-01', summa: 222 }] });
    expect(y).toContain('data-testid="tolov-yopiq"'); expect(y).toContain('555'); expect(y).not.toMatch(/To‘langan|to‘lanmagan/);
    expect(o).toMatch(/To‘langan/); expect(o).toContain('222'); expect(o).toContain('333'); expect(o).not.toContain('tolov-yopiq');
    expect(chiz({ pul_yashirin: true, tolov_yashirin: true })).toContain('pul-oqimi-yopiq');
  });
});
