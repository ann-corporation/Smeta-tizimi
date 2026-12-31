import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('../../umumiy/ui/Toast', () => ({ toast: vi.fn() }));
import { TaminotZanjirTortma } from './TaminotZanjirTortma';

// Faqat sintetik ma'lumot.
const kirim = (o: Record<string, unknown> = {}) => ({
  kirim_id: 101, sana: '2026-11-02', nomi: 'Бетон В25', birligi: 'м3', obyomi: 10, narx: 125000.5, summa: 1250005, postavshik: 'Sintetik', manba: 'ombor_prixod_v1', faol: true,
  raqam: '06', raqam_manba: 'kirim', faktura_kalit: 'nom:sintetik#6', faktura: { id: 300, raqam: '6', sana: '2026-11-01', kontragent: 'Sintetik', inn: null, summa: 1400000, holat: 'faol', manba: 'raqam' },
  shartnoma_id: 400, shartnoma_manba: 'taraf_nomi', obyekt_id: 10, obyekt_manba: 'ombor', ...o,
});
const QATOR = { akt_qator_id: 950, akt_id: 900, akt_raqam: '3', oy: '2026-11-01', akt_holat: 'tasdiqlangan', obyekt_id: 10, qator_id: 800, kod: 'С101', nom: 'Бетон В25', birlik: 'м3', kat: 'МАТ', hajm: 10, narx: 140000, summa: 1400000 };
const TOLIQ = {
  ok: true, qator: QATOR, ruxsat: { ombor: true, moliya: true, narx: true, f2_narx: true },
  kirimlar: [], nomzodlar: [kirim()],
  shartnomalar: [], tolovlar: [],
};

let javoblar: Record<string, { status: number; body: unknown }>;
let yuborilgan: Record<string, unknown>[];
beforeEach(() => {
  yuborilgan = [];
  javoblar = { qator: { status: 200, body: TOLIQ }, navbat: { status: 200, body: { ok: true } }, fakturalar: { status: 200, body: { ok: true } }, yoz: { status: 200, body: { ok: true, takror: false, bog_id: 1 } } };
  vi.stubGlobal('fetch', vi.fn(async (_u: unknown, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    yuborilgan.push(b);
    const j = javoblar[String(b.amal)];
    return Response.json(j.body, { status: j.status });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const ochish = () => render(<TaminotZanjirTortma kompaniyaId={1} aktQatorId={950} obyektId={10} obyektNom="Obyekt A" onClose={vi.fn()} />);

describe('TaminotZanjirTortma', () => {
  it('bir bosishda zanjir: yetishmaydi ro‘yxati, nomzod va bog‘lash (operation_id bilan)', async () => {
    ochish();
    const y = await screen.findByTestId('zanjir-yetishmaydi');
    expect(y.textContent).toMatch(/1 ta mos kirim/);
    const n = screen.getByTestId('zanjir-nomzodlar');
    fireEvent.click(within(n).getByRole('button', { name: /Bog/ }));
    await waitFor(() => expect(yuborilgan.some((b) => b.amal === 'yoz')).toBe(true));
    const w = yuborilgan.find((b) => b.amal === 'yoz')!;
    expect(w).toMatchObject({ tur: 'bog', kompaniya_id: 1, yuk: { chap_tur: 'akt_qator', chap_id: 950, ong_tur: 'kirim', ong_id: 101 } });
    expect(String(w.operation_id)).toMatch(/^[0-9a-f-]{36}$/);
    expect(w).not.toHaveProperty('actor_id');
  });

  it('bog‘langan kirim: hajm, summa, manba va narx farqi ko‘rinadi', async () => {
    javoblar.qator.body = { ...TOLIQ, kirimlar: [kirim({ bog_id: 5 })], nomzodlar: [] };
    ochish();
    const k = await screen.findByTestId('zanjir-kirim-101');
    expect(k.textContent).toMatch(/qo‘lda bog‘langan/);
    expect(screen.getByTestId('zanjir-narx-farq').textContent).toMatch(/14[\s\u00a0,.]?999/);
  });

  it('narx ruxsati yo‘q: «noma’lum» emas «ko‘rinmaydi», «narx yo‘q» deb ayblanmaydi', async () => {
    javoblar.qator.body = { ...TOLIQ, ruxsat: { ombor: true, moliya: true, narx: false }, kirimlar: [kirim({ bog_id: 5, narx: null, summa: null })], nomzodlar: [] };
    ochish();
    const k = await screen.findByTestId('zanjir-kirim-101');
    expect(k.textContent).toMatch(/ko‘rinmaydi/);
    const y = screen.getByTestId('zanjir-yetishmaydi').textContent!;
    expect(y).toMatch(/Xarid narxini ko‘rish ruxsati yo‘q/);
    expect(y).not.toMatch(/narx kiritilmagan/);
  });

  it('F-2 pulini ko‘rish ruxsati yo‘q: hajm bor, narx va summa «ko‘rinmaydi»', async () => {
    javoblar.qator.body = { ...TOLIQ, qator: { ...QATOR, narx: null, summa: null }, ruxsat: { ombor: true, moliya: false, narx: false, f2_narx: false }, shartnomalar: null, tolovlar: null };
    ochish();
    const q = (await screen.findByText(/Narx \(ustamasiz\)/)).parentElement!;
    expect(q.textContent!.match(/ko‘rinmaydi/g)).toHaveLength(2);
    expect(q.textContent).not.toMatch(/noma’lum/);
  });

  it('qisman qaytarilgan kirim: qolgani va qaytarilgani; bekor kirimda raqam so‘ralmaydi', async () => {
    javoblar.qator.body = { ...TOLIQ, kirimlar: [kirim({ bog_id: 5, obyomi: 6, qaytarilgan: 4 }), kirim({ kirim_id: 102, bog_id: 6, faol: false, raqam: null })], nomzodlar: [] };
    ochish();
    expect((await screen.findByTestId('zanjir-kirim-101')).textContent).toMatch(/Yetkazuvchiga qaytarildi: 4/);
    const b = screen.getByTestId('zanjir-kirim-102');
    expect(b.textContent).toMatch(/bekor qilingan yoki to‘liq qaytarilgan/);
    expect(within(b).queryByRole('textbox')).toBeNull();
  });

  it('migratsiya qo‘llanmagan (501) — sababi ko‘rinadi, hech narsa yozilmaydi', async () => {
    javoblar.qator = { status: 501, body: { ok: false, code: 'ZANJIR_RPC_YOQ' } };
    ochish();
    expect((await screen.findByTestId('zanjir-xato')).textContent).toMatch(/hali yoqilmagan/);
    expect(yuborilgan.every((b) => b.amal !== 'yoz')).toBe(true);
  });

  it('{ok:true} yolg‘iz javob — sahifa yiqilmaydi, «kutilmagan javob»', async () => {
    javoblar.qator.body = { ok: true };
    ochish();
    expect((await screen.findByTestId('zanjir-xato')).textContent).toMatch(/kutilmagan javob/);
  });

  it('raqamsiz kirimlar navbati: soni va summasi; {ok:true} yolg‘iz — xato xabari', async () => {
    javoblar.navbat.body = { ok: true, limit: 100, ruxsat: { narx: true }, jami: { soni: 2, summa: 120000, narxsiz_soni: 1 }, manbalar: [], qatorlar: [{ kirim_id: 102, nomi: 'Qum', obyomi: 4, birligi: 'м3', summa: 120000 }] };
    ochish();
    await screen.findByTestId('zanjir-yetishmaydi');
    fireEvent.click(screen.getByRole('tab', { name: /Raqamsiz/ }));
    const j = await screen.findByTestId('zanjir-navbat-jami');
    expect(j.textContent).toMatch(/2 ta/);
    expect(j.textContent).toMatch(/120[\s\u00a0,.]?000/);
    fireEvent.change(screen.getByLabelText('Faktura raqami'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Saqlash' }));
    await waitFor(() => expect(yuborilgan.find((b) => b.amal === 'yoz')).toMatchObject({ tur: 'raqam', yuk: { kirim_id: 102, raqam: '12' } }));
  });

  it('fakturalar: belgisizi jamiga kirmaydi va belgilash tugmasi bor; {ok:true} yolg‘iz — xato', async () => {
    javoblar.fakturalar.body = { ok: true };
    ochish();
    await screen.findByTestId('zanjir-yetishmaydi');
    fireEvent.click(screen.getByRole('tab', { name: /Fakturalar/ }));
    expect((await screen.findByTestId('zanjir-xato')).textContent).toMatch(/kutilmagan javob/);
  });

  it('fakturalar ro‘yxati va teg', async () => {
    javoblar.fakturalar.body = { ok: true, limit: 200, ruxsat: { narx: true }, jami: { soni: 0, summa: null, belgisiz_soni: 1, belgisiz_summa: 2500 }, fakturalar: [
      { kalit: 'nom:sintetik#6', raqam: '06', variantlar: ['06', '6'], kirim_soni: 2, kirim_summa: 2500, yozuv_soni: 2, obyekt_manba: 'belgisiz', obyekt_id: null },
    ] };
    ochish();
    await screen.findByTestId('zanjir-yetishmaydi');
    fireEvent.click(screen.getByRole('tab', { name: /Fakturalar/ }));
    const jami = await screen.findByTestId('zanjir-faktura-jami');
    expect(jami.textContent).toMatch(/jamiga kirmaydi/);
    expect(screen.getByTestId('zanjir-faktura').textContent).toMatch(/2 marta yozilgan/);
    fireEvent.click(screen.getByRole('button', { name: 'Shu obyektga belgilash' }));
    await waitFor(() => expect(yuborilgan.find((b) => b.amal === 'yoz')).toMatchObject({ tur: 'teg', yuk: { kalit: 'nom:sintetik#6', obyekt_id: 10, tegishli: true } }));
  });
});
