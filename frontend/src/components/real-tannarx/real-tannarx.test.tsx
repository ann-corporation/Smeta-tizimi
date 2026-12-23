import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { narxTarixiOl, tannarxObyektOl, tannarxOl } from '../../api/t2-real-tannarx';
import { narxAsosi } from '../../lib/real-tannarx/narx';
import { BUGUN, kuz, obyektA, obyektNamuna, tannarxNamuna, tarixNamuna } from '../../lib/real-tannarx/namuna.fixture';
import { dalilNamuna, f2Namuna, m29Namuna, taminotNamuna } from '../../lib/real-tannarx/server.fixture';
import { DalilRoyxati, TarixTanasi, YetkazuvchiTanasi } from './Narxlar';
import { QolganObyekt, QolganTanasi, TurdiObyekt, TurdiTanasi, YopilganObyekt } from './NarxTannarx';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const chiz = (x: ReactElement) => render(<MemoryRouter>{x}</MemoryRouter>);
const matn = (id: string) => screen.getByTestId(id).textContent!.replace(/\s/g, ' ');
const manba = { loyihalar: [{ id: 1, nom: 'Loyiha 1' }], shartnomalar: [{ id: 5, nom: null, raqam: 'S-1', loyiha_id: 1 }], boglar: [{ obyekt_id: 1, shartnoma_id: 5 }] };

describe('ekran', () => {
  it('avval javob; loyiha, shartnoma, obyekt; obyekt bosiladi', () => {
    const f = vi.fn(); chiz(<TurdiTanasi xom={tannarxNamuna()} manba={manba} onTanla={f} />);
    expect(screen.getAllByRole('heading')[0].textContent!.replace(/\s/g, ' ')).toContain('kamida 9 605 so‘m'); expect(matn('tannarx-xulosa')).toContain('1 ta kirimning narxi noma’lum');
    expect(matn('tannarx-daraxt')).toMatch(/Loyiha 1.*Shartnoma №S-1.*Obyekt A.*Shartnomasiz.*Obyekt B/); fireEvent.click(screen.getByRole('button', { name: /Obyekt A/ })); expect(f).toHaveBeenCalledWith(1);
  });
  it('yil, chorak, oy almashadi; noma’lum davr nol emas; material razdeli bo‘yicha', () => {
    chiz(<TurdiObyekt o={obyektA()} d={obyektNamuna()} />); expect(matn('tannarx-davr')).toMatch(/2024.*2025.*2026/);
    fireEvent.click(screen.getByRole('button', { name: 'Chorak' })); expect(within(screen.getByTestId('tannarx-davr')).getAllByRole('listitem').pop()!.textContent).toContain('noma’lum');
    expect(screen.getAllByTestId('tannarx-razdel').map((x) => x.querySelector('h3')!.textContent)).toEqual(['Poydevor', 'Karkas', 'Smetada topilmadi']); expect(matn('tannarx-xulosa')).toContain('Beton (+575 so‘m)');
  });
  it('qolgan ish: smetada, bugun, farq; hisoblanmagan obyekt aytiladi', () => {
    chiz(<QolganTanasi xom={tannarxNamuna()} manba={null} onTanla={() => {}} />); expect(matn('tannarx-xulosa')).toMatch(/800 so‘m qimmatroq.*Smetada 2 000 so‘m, bugungi narxda 2 800 so‘m.*5 600 so‘m.*1 ta obyektda/); expect(matn('tannarx-daraxt')).toContain('hisoblanmagan');
  });
  it('PROGNOZ alohida turadi va faqat oy tanlanganda chiqadi', () => {
    const a = tarixNamuna(); a.kuzatuvlar.push(kuz(60, 'kp', '2026-10-01', 'Beton', 'м3', 68), kuz(61, 'kp', '2026-11-01', 'Beton', 'м3', 69), kuz(62, 'kp', '2026-12-01', 'Beton', 'м3', 70));
    chiz(<QolganObyekt d={obyektNamuna()} asos={narxAsosi(a)} bugun={BUGUN} />); expect(screen.queryByTestId('prognoz-natija')).toBeNull();
    fireEvent.change(screen.getByLabelText(/qaysi oyda tugaydi/), { target: { value: '2027-06' } }); expect(matn('prognoz-natija')).toMatch(/920 so‘m.*120 so‘m/); expect(matn('prognoz')).toContain('Bu fakt emas'); expect(matn('tannarx-xulosa')).not.toContain('920');
  });
  it('yopilgan qatorlar: arzoni va foydasiga yopilgani dalili bilan, M-29 alohida', () => {
    chiz(<YopilganObyekt d={obyektNamuna()} f2={f2Namuna()} m29={m29Namuna()} />); expect(matn('tannarx-xulosa')).toMatch(/500 so‘m yo‘qotildi.*50 so‘m yutildi.*1 ta qatorda/);
    expect(matn('arzon-qatorlar')).toMatch(/Beton.*Poydevor.*akt №2.*yopilgan 50 so‘m, o‘sha paytda 60 so‘m.*Zavod A/); expect(matn('m29')).toContain('600');
  });
  it('narx tarixi: qidiruv, chizma va manbalar', () => {
    chiz(<TarixTanasi a={narxAsosi(tarixNamuna())} />); fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'beton' } }); expect(within(screen.getByTestId('resurslar')).getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Beton/ })); expect(screen.getByTestId('smeta-chizigi')).toBeTruthy();
    for (const x of ['44% qimmatladi', 'Ombor kirimi', 'Tijorat taklifi', 'Katalog', 'QQS holati noma’lum']) expect(matn('resurs-tarixi')).toContain(x);
  });
  it('yetkazib beruvchi: solishtirish kam bo‘lsa ayb qo‘yilmaydi, dalil ochiladi', () => {
    chiz(<YetkazuvchiTanasi n={taminotNamuna()} bugun={BUGUN} dalil={(x) => <DalilRoyxati d={dalilNamuna(x.kalit)} />} />); expect(matn('tannarx-xulosa')).toContain('solishtirib bo‘lmaydi'); fireEvent.click(screen.getByRole('button', { name: /Zavod A/ })); expect(matn('yetkazuvchi-dalil')).toMatch(/u 70 so‘m, boshqalar 65 so‘m/);
  });
});

describe('server javobi chegarada tekshiriladi', () => {
  const javob = (j: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(j, { status })));
  it.each([[tannarxOl], [(k: number) => tannarxObyektOl(k, 1)], [narxTarixiOl]] as [(k: number) => Promise<unknown>][])('faqat { ok: true } kelsa xato, bo‘sh ro‘yxat emas %#', async (ol) => {
    javob({ ok: true }); await expect(ol(701)).rejects.toMatchObject({ code: 'SHAKL' }); javob({ ok: true, natija: { ok: true } }); await expect(ol(702)).rejects.toMatchObject({ code: 'SHAKL' });
    javob({ ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' }, 501); await expect(ol(703)).rejects.toMatchObject({ code: 'FUNKSIYA_YOQ' });
  });
  it('to‘g‘ri javob o‘tadi', async () => { javob({ ok: true, natija: { ok: true, ...tannarxNamuna() } }); expect((await tannarxOl(704)).obyektlar).toHaveLength(2); });
});
