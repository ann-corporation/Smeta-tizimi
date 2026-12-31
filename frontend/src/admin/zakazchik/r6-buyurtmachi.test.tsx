/**
 * r6 buyurtmachi sinovi topilmalari. Sonlar qo'lda hisoblangan; SQL manbasi: t2_zakazchik_bugun_v1 (qarz = asos − to'langan),
 * t2_zakazchik_hajm_v1 / t2_zakazchik_sverka_v1 (20270302150000).
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { zakazchikOylikHisobot } from '../../lib/zakazchik-hisobot';

import { PulHolatiKatak, SmetaShartnoma } from './PulHolati';
import { qarzAvansJami, pulHolati, smetaFarqi } from './pul-holati';
import QatorHajmlari from './QatorHajmlari';
import { SverkaTugma } from './AktSverka';
import type { BugunObyekt } from '../../api/t2-tomon';

const obyekt = (x: Record<string, unknown> = {}) => ({
  aloqa_id: 1, qarshi_kompaniya_id: 9, qarshi_nom: 'Pudratchi A', obyekt_id: 3, obyekt_nom: 'Maktab', shartnoma_id: 5, shartnoma_raqam: '12',
  shartnoma_summa: 9_630_000_000, smeta: { qqs_bilan: 16_400_000_000 }, fakt: null, f2: { soni: 0, qabul_qqs: 0 }, f3: null,
  tolangan: { soni: 1, summa: 1_590_000_000, oxirgi_sana: null }, qarz: -1_590_000_000, ...x,
}) as unknown as BugunObyekt;
const javob = (tana: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(tana), { headers: { 'content-type': 'application/json' } })));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('ishorali pul modeli', () => {
  it('aktsiz to‘lov: manfiy qarz emas, avans; hisob yig‘indisi sarlavhaga teng', () => {
    // 0 (aktlar) − 1 590 000 000 (to'lov) = −1 590 000 000 → avans 1 590 000 000
    expect(pulHolati(obyekt())).toMatchObject({ tur: 'avans', qoldiq: 1_590_000_000, asos: 0, tolangan: 1_590_000_000 });
    render(<PulHolatiKatak o={obyekt()} testId="puli" />);
    const matn = screen.getByTestId('puli').textContent!.replace(/\s/g, ' ');
    expect(matn).toContain('Avans');
    expect(matn).not.toMatch(/[-−]1 590/);
    expect(matn).not.toContain('To‘lashim kerak');
  });

  it('noma’lum qarz — «—», 0 emas', () => {
    expect(pulHolati(obyekt({ qarz: null }))).toMatchObject({ tur: 'nomalum', qoldiq: null, asos: null });
  });

  it('portfel: qarz va avans bir-birini yeb ketmaydi, bir shartnoma bir marta', () => {
    const r = qarzAvansJami([obyekt(), obyekt({ obyekt_id: 4 }), obyekt({ obyekt_id: 7, shartnoma_id: 6, qarz: 300 })]);
    expect(r).toEqual({ qarz: 300, avans: 1_590_000_000, nomalum: 0 });
  });

  it('smeta va shartnoma farqi: 16,40 − 9,63 = 6,77 mlrd; smeta noma’lum bo‘lsa da’vo yo‘q', () => {
    expect(smetaFarqi(obyekt(), [obyekt()])).toEqual({ smeta: 16_400_000_000, shartnoma: 9_630_000_000, farq: 6_770_000_000 });
    expect(smetaFarqi(obyekt({ smeta: null }), [obyekt({ smeta: null })])).toBeNull();
    render(<MemoryRouter><SmetaShartnoma o={obyekt()} barchasi={[obyekt()]} /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Pudratchidan so‘rash' }).getAttribute('href')).toContain('/admin/murojaatlar?yangi=savol&aloqa=1&obyekt=3');
  });
});

describe('oylik Excel', () => {
  it('avans manfiy qarz bo‘lib chiqmaydi: qarz 0, alohida «Аванс» ustuni', async () => {
    const o = obyekt({ smeta: null, f2: null, f3: { soni: 0, summa: 0, oxirgi_sana: null } });
    const { bytes } = await zakazchikOylikHisobot([o], { kompaniya: 'Zamin', sana: '2026-12-28' });
    const z = unzipSync(bytes);
    const xml = strFromU8(z['xl/worksheets/sheet1.xml']);
    expect(strFromU8(z['xl/sharedStrings.xml'] ?? z['xl/worksheets/sheet1.xml'])).toContain('Аванс (с НДС)');
    expect(xml).toMatch(/<f>MAX\(0,[A-Z]+\d+-[A-Z]+\d+\)<\/f><v>1590000000<\/v>/);
    expect(xml).not.toContain('<v>-1590000000</v>');
  });
});

describe('qator hajmlari va akt-sverka', () => {
  const qator = { qator_id: 11, tartib: 1, kod: 'E01', nom: 'Beton quyish', birlik: 'm3', bolim: null, smeta_hajm: 120, oldingi_hajm: 30, joriy_hajm: 20, fakt_hajm: 55, aosr: [77], murojaat: [{ id: 8, turi: 'remark', meniki: true }] };
  const hajm = { ok: true, natija: { ruxsat: { smeta: true, f2: true, fakt: true }, xulosa: { jami: 1, boshlangan: 1, tugagan: 0 }, joriy_akt: { akt_id: 4, raqam: '2', oy: '2026-11-01' }, akt_soni: 2, qatorlar: [qator], offset: 0, limit: 200 } };
  const ekran = () => render(<MemoryRouter><QatorHajmlari kompaniyaId={5} aloqaId={1} obyektId={3} /></MemoryRouter>);

  it('hajmlar narxsiz ko‘rinadi, dalillar bir bosishda ochiladi', async () => {
    javob(hajm);
    ekran();
    await screen.findByText('Beton quyish');
    for (const s of ['120', '30', '20', '55']) expect(screen.getByRole('cell', { name: s })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'AOSR' }).getAttribute('href')).toBe('/admin/taqdimlar?id=77');
    expect(screen.getByRole('link', { name: 'Remark' }).getAttribute('href')).toBe('/admin/murojaatlar?id=8&yonalish=mendan');
    expect(screen.getByTestId('hajm-progress').textContent).toContain('1 ta ishdan 1 tasi boshlangan');
  });

  it('funksiya serverda yo‘q: sababi yoziladi', async () => {
    javob({ ok: false, code: 'FUNKSIYA_YOQ' });
    ekran();
    expect((await screen.findByTestId('hajm-xato')).textContent).toContain('hali yoqilmagan');
  });

  it('faqat {ok:true}: sahifa yiqilmaydi (hajm va sverka)', async () => {
    javob({ ok: true });
    ekran();
    expect((await screen.findByTestId('hajm-xato')).textContent).toContain('Server javobi noto‘g‘ri');
    render(<SverkaTugma kid={5} o={obyekt()} />);
    fireEvent.click(screen.getByTestId('sverka-tugma'));
    expect((await screen.findByRole('alert')).textContent).toContain('Server javobi noto‘g‘ri');
  });

  it('sverka: serverda yo‘q bo‘lsa ham jami hisob (avans) chiqadi', async () => {
    javob({ ok: false, code: 'FUNKSIYA_YOQ' });
    render(<SverkaTugma kid={5} o={obyekt()} />);
    fireEvent.click(screen.getByTestId('sverka-tugma'));
    await screen.findByTestId('sverka-server-yoq');
    expect(screen.getByTestId('sverka-qoldiq').textContent).toContain('Avans');
  });

  const sverka = (x: Record<string, unknown> = {}) => ({ ok: true, natija: { aktlar: [{ akt_id: 4, raqam: '2', oy: '2026-11-01', obyekt_nom: 'Maktab', qqs_bilan: null, taqdim_holat: 'qabul' }], tolovlar: [{ sana: '2026-10-05', summa: null, tur: 'tolov', raqam: '77' }],
    forma3: [], obyekt_soni: 1, shartnoma: { raqam: '12', sana: null }, pudratchi: { nom: 'Pudratchi A', inn: null }, buyurtmachi: { nom: 'Zamin', inn: null }, ...x } });
  const pulsizObyekt = () => obyekt({ shartnoma_summa: null, smeta: null, f2: { soni: 1, qabul_qqs: null }, tolangan: { soni: 1, summa: null, oxirgi_sana: null }, qarz: null });

  it('pul_korinadi=false: akt raqami va sanasi bor, summa «—», jami/qoldiq hisoblanmaydi, bitta izoh', async () => {
    javob(sverka({ pul_korinadi: false }));
    render(<SverkaTugma kid={5} o={pulsizObyekt()} />);
    fireEvent.click(screen.getByTestId('sverka-tugma'));
    await screen.findByText('2026-10-05');
    const matn = screen.getByTestId('akt-sverka').textContent!;
    expect(screen.getAllByTestId('pul-yopiq')).toHaveLength(1);
    expect(screen.queryByTestId('sverka-qoldiq')).toBeNull();
    expect(matn).toContain('2026-11');
    expect(matn).not.toMatch(/ochmagan|ochilmagan|Jami yuborilgan|shundan siz qabul qilgan/);
    expect([...screen.getByTestId('akt-sverka').querySelectorAll('tbody tr')].map((r) => r.lastElementChild!.textContent)).toEqual(['—', '—']);
  });

  it('pul_korinadi yo‘q (eski server): avvalgidek — jami satrlari va qoldiq katagi', async () => {
    javob(sverka({ aktlar: [{ akt_id: 4, raqam: '2', oy: '2026-11-01', obyekt_nom: 'Maktab', qqs_bilan: 500, taqdim_holat: 'qabul' }] }));
    render(<SverkaTugma kid={5} o={obyekt()} />);
    fireEvent.click(screen.getByTestId('sverka-tugma'));
    await screen.findByText('Jami yuborilgan');
    expect(screen.getByTestId('sverka-qoldiq')).toBeTruthy();
    expect(screen.queryByTestId('pul-yopiq')).toBeNull();
  });
});
