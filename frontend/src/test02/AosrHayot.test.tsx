/** AOSR akt hayoti (sintetik ma'lumot): sof qoidalar, `{ok:true}` javoblari, tasdiqlash/o'tkazish/nusxa oqimlari. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AosrV2 } from '../api/t2-ijro';
import { aktSoni, aktSvodi, imzoHolati, qoralamaSababi } from '../lib/aosr-hayot';
import { aosrHodisalar, aosrKochir, aosrNusxa, aosrTasdiqla } from '../api/t2-aosr-hayot';
import { AosrHayotBlok, AosrQoralamaPanel } from './AosrHayot';
import { AosrToliqlik } from './AosrToliqlik';

const akt = (x: Partial<AosrV2>) => ({ id: 1, obyekt_id: 3, obyekt: 'Obyekt A', tur: 'aosr', raqam: '1', ish_nomi: 'Ish', ish_tavsifi: 'Tavsif', holat: 'yangi', versiya: 2,
  sana: '2026-05-01', izoh: null, pdf_url: null, komissiya: [], boglangan_ish_soni: 1, protokol_soni: 0, skan_bor: false, qoralama_sabab: null, ...x }) as unknown as AosrV2;

const sorovlar: Record<string, unknown>[] = [];
let javob: unknown = { ok: true };
beforeEach(() => {
  sorovlar.length = 0; javob = { ok: true };
  vi.stubGlobal('fetch', vi.fn(async (_u: string, o: RequestInit) => {
    sorovlar.push(JSON.parse(String(o.body)));
    return new Response(JSON.stringify(javob), { headers: { 'Content-Type': 'application/json' } });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('sof qoidalar', () => {
  it('server sababi ustun; eski serverda faqat izoh va avtomatik raqam', () => {
    expect(qoralamaSababi(akt({ qoralama_sabab: 'smeta_sarlavha' }))).toBe('smeta_sarlavha');
    expect(qoralamaSababi(akt({ qoralama_sabab: null, raqam: 'A-0001' }))).toBeNull();
    expect(qoralamaSababi(akt({ qoralama_sabab: undefined, raqam: 'A-0001' }))).toBe('avto_raqam');
    expect(qoralamaSababi(akt({ qoralama_sabab: undefined, izoh: 'avto: asos' }))).toBe('avto_izoh');
    expect(qoralamaSababi(akt({ qoralama_sabab: undefined, raqam: 'A-0001', holat: 'qogoz' }))).toBeNull();
    expect(qoralamaSababi(akt({ qoralama_sabab: undefined, raqam: 'A-0001', qoralama_belgi: false }))).toBeNull();
  });
  it('«imzolangan» faqat skan bilan', () => {
    expect(imzoHolati(akt({ holat: 'qogoz', skan_bor: true }))).toBe('imzolangan');
    expect(imzoHolati(akt({ holat: 'tasdiqlangan', skan_bor: false }))).toBe('skan_yoq');
    expect(imzoHolati(akt({ holat: 'qogoz', skan_bor: undefined }))).toBe('tekshirilmagan');
    expect(imzoHolati(akt({ holat: 'yangi', skan_bor: true }))).toBe('belgisiz');
  });
  it('svod: qoralama alohida, bekor hisobda yo‘q', () => {
    const q = [akt({ id: 1, holat: 'qogoz', skan_bor: true }), akt({ id: 2, holat: 'qogoz', sana: null, ish_tavsifi: ' ' }),
      akt({ id: 3, qoralama_sabab: 'avto_raqam', sana: null }), akt({ id: 4, holat: 'bekor' }), akt({ id: 5, obyekt_id: 4, obyekt: 'Obyekt B' })];
    expect(aktSoni(q)).toEqual({ haqiqiy: 3, qoralama: 1, matnsiz: 1, sanasiz: 1, imzolangan: 1, skanYoq: 1 });
    expect(aktSvodi(q).obyektlar.map((o) => [o.obyekt, o.haqiqiy, o.qoralama])).toEqual([['Obyekt A', 2, 1], ['Obyekt B', 1, 0]]);
  });
});

describe('server javobi tekshiriladi', () => {
  it('yolg‘iz {ok:true} muvaffaqiyat emas', async () => {
    await expect(aosrTasdiqla(1, [1])).rejects.toThrow('noto‘g‘ri');
    await expect(aosrKochir({ kompaniyaId: 1, aosrId: 1, obyektId: 4, sabab: 's' })).rejects.toThrow('noto‘g‘ri');
    await expect(aosrNusxa(1, 1, [{ obyekt_id: 4 }])).rejects.toThrow('noto‘g‘ri');
    await expect(aosrHodisalar(1, 1)).rejects.toThrow('noto‘g‘ri');
  });
  it('server xatosi matni bilan qaytadi', async () => {
    javob = { ok: true, natija: { ok: false, code: 'RAQAM_BAND', error: 'raqam band' } };
    await expect(aosrKochir({ kompaniyaId: 1, aosrId: 1, obyektId: 4, sabab: 's' })).rejects.toThrow('raqam band');
  });
});

describe('qoralama paneli va to‘liqlik', () => {
  it('och → hammasi → tasdiqlash: faqat qoralamalar yuboriladi', async () => {
    javob = { ok: true, natija: { ok: true, aosr_ids: [2], otkazildi: [] } };
    const yangila = vi.fn();
    render(<AosrQoralamaPanel kompaniyaId={9} aktlar={[akt({ id: 1 }), akt({ id: 2, qoralama_sabab: 'avto_raqam' })]} onOch={() => {}} onYangila={yangila} />);
    fireEvent.click(screen.getByTestId('aosr-qoralama-och'));
    fireEvent.click(screen.getByTestId('aosr-qoralama-hammasi'));
    fireEvent.click(screen.getByTestId('aosr-qoralama-tasdiqla'));
    await waitFor(() => expect(yangila).toHaveBeenCalled());
    expect(sorovlar[0]).toMatchObject({ amal: 'aosr_tasdiqla_v1', kompaniya_id: 9, aosr_ids: [2], qoralama: false, dry_run: false });
  });
  it('server yangilanmagan — tasdiqlash yopiq, sababi ko‘rinadi', () => {
    render(<AosrQoralamaPanel kompaniyaId={9} aktlar={[akt({ raqam: 'A-0001', qoralama_sabab: undefined, skan_bor: undefined })]} onOch={() => {}} onYangila={() => {}} />);
    fireEvent.click(screen.getByTestId('aosr-qoralama-och'));
    fireEvent.click(screen.getByTestId('aosr-qoralama-hammasi'));
    expect((screen.getByTestId('aosr-qoralama-tasdiqla') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('aosr-hayot-yoq')).toBeTruthy();
  });
  it('to‘liqlik sonida qoralama yo‘q, alohida ko‘rsatiladi', () => {
    render(<AosrToliqlik kompaniyaId={9} obyektId={3} aktlar={[akt({ id: 1 }), akt({ id: 2, qoralama_sabab: 'avto_raqam' })]} onOch={() => {}} onYangila={() => {}} amallar={() => null} />);
    expect(screen.getByTestId('aosr-toliq-soni').textContent).toContain('/ 1');
    expect(screen.getByTestId('aosr-toliq-qoralama').textContent).toContain('+1');
  });
});

describe('akt bloki', () => {
  const obyektlar = [{ id: 3, nom: 'Obyekt A' }, { id: 4, nom: 'Obyekt B' }];
  it('o‘tkazish: sababsiz yopiq; sabab bilan versiya yuboriladi', async () => {
    javob = { ok: true, natija: { ok: true, aosr_id: 1, obyekt_id: 4, raqam: '1' } };
    const tayyor = vi.fn();
    render(<AosrHayotBlok kompaniyaId={9} akt={akt({})} obyektlar={obyektlar} onTayyor={tayyor} />);
    fireEvent.click(screen.getByTestId('aosr-kochir-och'));
    fireEvent.change(screen.getByTestId('aosr-kochir-obyekt'), { target: { value: '4' } });
    expect((screen.getByTestId('aosr-kochir-saqla') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('aosr-kochir-sabab'), { target: { value: 'boshqa smeta' } });
    fireEvent.click(screen.getByTestId('aosr-kochir-saqla'));
    await waitFor(() => expect(tayyor).toHaveBeenCalled());
    expect(sorovlar[0]).toMatchObject({ amal: 'aosr_kochir_v1', aosr_id: 1, obyekt_id: 4, sabab: 'boshqa smeta', kutilgan_versiya: 2 });
  });
  it('nusxa: miqdor tahrirlanadi, sana va imzochi yuborilmaydi', async () => {
    const tayyor = vi.fn();
    javob = { ok: true, qatorlar: [akt({ id: 7, obyekt_id: 4, raqam: '5' })], natija: { ok: true, yaratildi: [{ obyekt_id: 4, aosr_id: 8 }], otkazildi: [] } };
    render(<AosrHayotBlok kompaniyaId={9} akt={akt({ materiallar_json: [{ nomi: 'Material', soni: 10, birlik: 'm2' }] })} obyektlar={obyektlar} onTayyor={tayyor} />);
    fireEvent.click(screen.getByTestId('aosr-nusxa-och'));
    fireEvent.click(await screen.findByTestId('aosr-nusxa-obyekt-4'));
    fireEvent.change(screen.getByLabelText('Material: miqdor'), { target: { value: '7,5' } });
    fireEvent.click(screen.getByTestId('aosr-nusxa-saqla'));
    await waitFor(() => expect(tayyor).toHaveBeenCalled());
    expect(sorovlar.at(-1)).toMatchObject({ amal: 'aosr_nusxa_v1', manba_aosr_id: 1, nusxalar: [{ obyekt_id: 4, raqam: '6', ish_tavsifi: 'Tavsif', materiallar: [{ nomi: 'Material', soni: 7.5, birlik: 'm2' }] }] });
    expect(JSON.stringify(sorovlar.at(-1))).not.toMatch(/sana|komissiya|pdf/);
  });
});
