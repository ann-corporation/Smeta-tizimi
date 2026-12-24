import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NarxTarixiOyna, xulosaGap } from './NarxTarixiOyna';
import { narxMateriallari, narxXulosa, type NarxKirim } from '../../lib/xarid-narx/hisob';
import { xaridNarxTekshir } from '../../api/t2-xarid-narx';
import { keshArgs, keshAsl, keshFunksiyaYoqmi, keshRpcmi } from '../../../functions/_shared/kesh-rpc';

// Faqat o'ylab topilgan sonlar. Kutilgan qiymatlar qo'lda hisoblangan.
let id = 0;
const k = (sana: string, narx: number | null, taminotchi: string | null, nomi = 'Sement M400', birligi = 'tn', nds: 'siz' | 'nomalum' = 'siz'): NarxKirim => ({ id: ++id, sana, nomi, birligi, miqdor: 1, narx, taminotchi, nds });
const Q = [k('2027-01-10', 100, 'Alfa'), k('2027-01-20', 200, 'Alfa'), k('2027-03-05', 180, 'Alfa'), k('2027-03-08', 162, 'Beta', 'sement m400', 'tn', 'nomalum'), k('2027-03-09', null, 'Gamma'), k('2027-02-01', 50, 'Alfa', 'Gisht', 'dona')];
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('oylik mediana, foiz va arzon ta’minotchi (qo‘lda hisob: 150 dan 171 gacha = +14%)', () => {
  const m = narxMateriallari(Q); expect(m.map((x) => [x.birligi, x.narxli])).toEqual([['tn', 4], ['dona', 1]]);
  const x = narxXulosa(m[0]);
  expect(x.oylar).toEqual(['2027-01', '2027-02', '2027-03']); expect(x.qiymatlar).toEqual([150, null, 171]); expect(x.foiz).toBeCloseTo(14, 9);
  expect(x.arzon).toEqual({ nom: 'Beta', narx: 162 }); expect(x.ndsNomalum).toBe(1);
  expect(xulosaGap(x)).toBe('Narx 14% oshdi, hozir eng arzon ta’minotchi — Beta, 162 so‘m.');
});
it('taxmin yo‘q: bitta oy, bitta ta’minotchi, teng narx', () => {
  expect(xulosaGap(narxXulosa(narxMateriallari([Q[5]])[0]))).toMatch(/^Hali bitta oyda olingan.*bitta ta’minotchidan/);
  const teng = narxXulosa(narxMateriallari([k('2027-01-01', 10, 'Alfa'), k('2027-02-01', 10, 'Beta')])[0]); expect([teng.foiz, teng.arzon]).toEqual([0, null]); expect(xulosaGap(teng)).toBe('Narx deyarli o‘zgarmagan, ta’minotchilar narxi teng.');
  // 90 kundan eski ta'minotchi «hozir arzon» emas
  expect(narxXulosa(narxMateriallari([k('2027-01-01', 5, 'Eski'), k('2027-06-01', 10, 'Alfa')])[0])).toMatchObject({ arzon: null, taminotchiSoni: 1 });
});
it('javob shakli: {ok:true} yoki buzuq qator — xato', () => {
  for (const x of [null, { ok: true }, { ok: true, dan: '2027-01-01', kirimlar: {} }, { ok: true, dan: '2027-01-01', kirimlar: [null] }]) expect(() => xaridNarxTekshir(x)).toThrow();
});
it('gateway: faqat kompaniya; aktor mijozdan olinmaydi; eski bazada — FUNKSIYA_YOQ', () => {
  const R = 't2_kesh_pul_xarid_narx_v1'; expect(keshRpcmi(R)).toBe(true); expect(keshAsl(R as never)).toBe('t2_sklad_harakat');
  expect(keshArgs(R as never, { kompaniya_id: 5, p_actor_id: 9 })).toEqual({ ok: true, args: { p_kompaniya_id: 5 }, kompaniyaId: 5 });
  expect(keshArgs(R as never, {})).toMatchObject({ ok: false }); expect(keshFunksiyaYoqmi(R as never, 404, 'PGRST202')).toBe(true);
});
const montaj = (javob: unknown, status = 200, sorov: { nomi: string; birligi: string | null } | null = { nomi: 'Sement M400', birligi: 'tn' }) => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(javob, { status })));
  render(<QueryClientProvider client={new QueryClient()}><NarxTarixiOyna kompaniyaId={Math.floor(Math.random() * 1e9) + 1} sorov={sorov} yop={() => undefined} /></QueryClientProvider>);
};
it('oyna: bitta chizma va bitta xulosa; boshqa materialga o‘tiladi', async () => {
  montaj({ ok: true, natija: { ok: true, dan: '2026-04-01', jami: 6, kirimlar: Q } });
  expect((await screen.findByTestId('narx-xulosa')).textContent).toMatch(/14% oshdi/); expect(screen.getAllByRole('img')).toHaveLength(1); expect(screen.queryByTestId('smeta-chizigi')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Boshqa material' })); fireEvent.click(screen.getByRole('button', { name: /Gisht/ })); expect(screen.getByRole('heading', { name: 'Gisht' })).toBeTruthy();
});
it('funksiya bazada yo‘q — sababi aytiladi', async () => { montaj({ ok: false, code: 'FUNKSIYA_YOQ' }, 501); expect((await screen.findByRole('alert')).textContent).toMatch(/hali yoqilmagan/); });
