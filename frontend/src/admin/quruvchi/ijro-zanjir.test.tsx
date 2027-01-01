/** Fakt → yashirin ish akti → topshirish to'plami: ekranlar. Sintetik ma'lumot, tarmoq yo'q. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ComponentProps, ReactNode } from 'react';

const m = vi.hoisted(() => ({ qoralama: vi.fn(), toldir: vi.fn(), coverage: vi.fn(), meta: vi.fn(), aosr: vi.fn(), hajm: vi.fn(), toast: vi.fn(), yuklab: vi.fn(), token: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../umumiy/kontekst/useRuxsat', () => ({ useRuxsat: () => true }));
vi.mock('../../umumiy/kontekst/FaqatOqish', () => ({ useFaqatOqish: () => false }));
vi.mock('../../api/t2-slichitelniy-asos', async (asl) => ({ ...await asl<object>(), aosrQoralamalarYarat: m.qoralama }));
vi.mock('../../api/t2-aosr-hajm', async (asl) => ({ ...await asl<object>(), bogHajmToldir: m.toldir, aosrBogHajmQatiy: m.hajm, eskiHajmOl: async () => new Map() }));
vi.mock('../../lib/construction-document-control/export/download-helper', () => ({ downloadBlob: m.yuklab }));
vi.mock('../../api/t2-token', async (asl) => ({ ...await asl<object>(), tokenSarfla: m.token }));
vi.mock('../../api/t2-aosr', async (asl) => ({ ...await asl<object>(), sbAosrCoverageOl: m.coverage, sbQatorMetaOl: m.meta }));
vi.mock('../../api/t2-ijro', async (asl) => ({ ...await asl<object>(), sbAosrV2Ol: m.aosr }));
vi.mock('../../api/obyekt-imzochi', () => ({ obyektImzochilarOl: async () => ({ ok: false }) }));
vi.mock('../../lib/pto-markazi/obyekt-zakazchik', () => ({ obyektZakazchikNomi: async () => null }));

import { IjroKorinish } from './korinishlar';
import { TopshirishKorinish } from './TopshirishKorinish';
import { AktKeyingiQadam } from './AktKeyingiQadam';

const ichida = (x: ReactNode) => render(<MemoryRouter>{x}</MemoryRouter>);
beforeEach(() => { for (const f of Object.values(m)) f.mockReset(); });
afterEach(cleanup);

const q = (qator_id: number, fakt_hajm: number, p: object = {}) => ({ qator_id, kod: `K${qator_id}`, nom: `Ish ${qator_id}`, birlik: 'м3', kat: null, fakt_hajm, yashirin: true, akt_bor: true, akt_holat: 'tasdiqlangan', ...p });
const HAJM = new Map([[101, new Map<number, number | null>([[1, 10]])], [102, new Map<number, number | null>([[2, null]])], [103, new Map<number, number | null>([[3, null]])], [104, new Map<number, number | null>([[4, 9]])]]);
const BOG = new Map([...HAJM].map(([a, x]) => [a, [...x.keys()]]));
const META = [1, 2, 3, 4].map((id) => ({ id, ota_id: null, tartib: id, tur: 'bl', nom: `Ish ${id}` }));
/* 1: fakt 16 / akt 10 → kam 6 · 2: hajmsiz, imzosiz akt · 3: hajmsiz, imzolangan akt · 4: fakt 7 / akt 9 → ortiq */
const QAMROV = [q(1, 16), q(2, 5), q(3, 5), q(4, 7)];

describe('IjroKorinish — akt hajmi', () => {
  type P = ComponentProps<typeof IjroKorinish>;
  const tayyor = {
    ok: true, qamrov: QAMROV, aosrBog: BOG, lab: [], labYoq: null, aosrHajm: HAJM, meta: META, faolIshlar: new Map(META.map((x) => [x.id, { nom: x.nom }])),
    aosrlar: [101, 102, 103, 104].map((id) => ({ id, raqam: String(id), holat: id === 102 ? 'yangi' : 'tasdiqlangan', tur: 'aosr', materiallar_soni: 0 })),
  } as unknown as P['tayyor'];
  const sifat = { ijro: { ok: true, data: { sxemalar: [], geodez: [] }, tashlandi: 0 }, nazorat: { ok: true, data: { yozuvlar: [], karantin: [] }, tashlandi: 0 } } as unknown as P['tayyorSifat'];
  const och = () => ichida(<IjroKorinish kompaniyaId={1} obyektId={7} tayyor={tayyor} tayyorSifat={sifat} />);
  const karta = (nom: string) => screen.getAllByTestId('ijro-qator').find((x) => x.textContent!.includes(nom))!;

  it('sonlar va har ish holati ko‘rinadi', () => {
    och();
    expect(['hajm-kam', 'hajm-ortiq', 'hajm-nomalum'].map((id) => within(screen.getByTestId(id)).getByText(/^\d+$/).textContent)).toEqual(['1', '1', '2']);
    expect(karta('Ish 1').textContent).toContain('Fakt o‘sgan: 6 м3 ga akt yo‘q (akt 10, fakt 16)');
    expect(karta('Ish 4').textContent).toContain('Fakt akt hajmidan 2 м3 kam (akt 9, fakt 7)');
    expect(karta('Ish 4').textContent).toContain('Akt o‘zi o‘zgartirilmaydi. Tekshiring: № 104');
    expect(within(karta('Ish 4')).queryByTestId('qolgan-hajm-akt')).toBeNull();
  });
  it('eski akt hajmi bir marta tasdiqlangan: qayta so‘ralmaydi, qolgani ko‘rinadi', () => {
    ichida(<IjroKorinish kompaniyaId={1} obyektId={7} tayyor={{ ...tayyor, eskiHajm: new Map([[3, [{ hajm: 2, aktlar: [103] }]]]) } as unknown as P['tayyor']} tayyorSifat={sifat} />);
    expect(karta('Ish 3').textContent).toContain('Fakt o‘sgan: 3 м3 ga akt yo‘q (akt 2, fakt 5)');
    expect(within(karta('Ish 3')).getByTestId('oldingi-tasdiq').textContent).toContain('Shundan 2 м3');
    expect(within(karta('Ish 3')).queryByTestId('oldingi-hajm')).toBeNull();
    expect(within(karta('Ish 3')).getByTestId('qolgan-hajm-akt')).toBeTruthy();
  });
  it('PPR holati: har ishda belgi, soni va «faqat shular»; o‘qilmasa «yo‘q» deyilmaydi', () => {
    const ppr = { id: 1, tur: 'ppr', nom: 'P', raqam: '1', reviziya: null, holat: 'tasdiqlangan', amalBoshi: '2026-01-01', amalTugash: null, ishlar: [1, 2] };
    const reja = { ok: true, data: { pprlar: [ppr, { ...ppr, id: 2, holat: 'qoralama', amalBoshi: null, ishlar: [3] }], nuqtalar: [] }, tashlandi: 0 } as unknown as P['tayyorReja'];
    ichida(<IjroKorinish kompaniyaId={1} obyektId={7} tayyor={tayyor} tayyorSifat={sifat} tayyorReja={reja} />);
    expect(screen.getByTestId('ijro-pprsiz').textContent).toContain('Tasdiqlangan PPR yoki texnologik kartasi yo‘q: 2');
    expect(karta('Ish 1').textContent).toContain('PPR / texkarta tasdiqlangan');
    fireEvent.click(within(screen.getByTestId('ijro-pprsiz')).getByRole('button'));
    expect(screen.getAllByTestId('ijro-qator').map((x) => /PPR \/ texkarta [a-z‘]+/.exec(x.textContent!)?.[0]).sort()).toEqual(['PPR / texkarta tasdiqlanmagan', 'PPR / texkarta yo‘q']);
    cleanup();
    ichida(<IjroKorinish kompaniyaId={1} obyektId={7} tayyor={tayyor} tayyorSifat={sifat} tayyorReja={{ ok: false, yoq: true, sabab: 'x' }} />);
    expect(screen.queryByTestId('ijro-pprsiz')).toBeNull();
    expect(screen.queryByText('PPR / texkarta yo‘q')).toBeNull();
  });
  it('bir bosishda faqat shu ishga qolgan hajm qoralamasi; server rad etsa sababi odam tilida', async () => {
    m.qoralama.mockResolvedValueOnce({ ok: true, yaratildi: [{ qator_id: 1, aosr_id: 9, raqam: 'A-0009', hajm: 6 }], otkazildi: [] }).mockResolvedValueOnce({ ok: true, yaratildi: [], otkazildi: [{ qator_id: 1, sabab: 'oldingi_hajm_nomalum' }] });
    och();
    const b = within(karta('Ish 1')).getByTestId('qolgan-hajm-akt');
    fireEvent.click(b);
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Qolgan hajmga akt qoralamasi tayyor: № A-0009', 'ok'));
    expect(m.qoralama).toHaveBeenCalledWith(1, 7, [1], expect.any(String));
    fireEvent.click(b);
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Avval oldingi akt hajmini yozing', 'warn'));
  });
  it('hajmi noma’lum: qoralama tugmasi yo‘q; imzosiz aktga hajm yoziladi, imzolanganiga yozilmaydi', async () => {
    m.toldir.mockResolvedValue({ ok: true });
    och();
    expect(within(karta('Ish 2')).queryByTestId('qolgan-hajm-akt')).toBeNull();
    const forma = within(karta('Ish 2')).getByTestId('akt-hajm-toldir');
    fireEvent.click(within(forma).getByRole('button'));
    expect(m.toldir).not.toHaveBeenCalled(); // bo'sh qiymat 0 deb yozilmaydi
    fireEvent.change(within(forma).getByRole('textbox'), { target: { value: '4,5' } });
    fireEvent.click(within(forma).getByRole('button'));
    await waitFor(() => expect(m.toldir).toHaveBeenCalledWith(1, 102, 2, 4.5));
    expect(within(karta('Ish 3')).queryByTestId('akt-hajm-toldir')).toBeNull();
    expect(within(karta('Ish 3')).getByTestId('akt-hajm-imzolangan').textContent).toContain('imzolangan');
  });
  it('imzolangan akt hajmsiz — boshi berk emas: oldingi hajm kiritilib tasdiqlanadi; server natural birlik so‘rasa forma almashadi', async () => {
    m.qoralama.mockResolvedValueOnce({ ok: true, yaratildi: [], otkazildi: [{ qator_id: 3, sabab: 'oldingi_hajm_nomalum', maydon: 'oldingi_natural', birlik: 'шт', jami: 40, aktlar: [{ id: 103, raqam: '103', holat: 'tasdiqlangan' }], taklif: 16 }] })
      .mockResolvedValueOnce({ ok: true, yaratildi: [{ qator_id: 3, aosr_id: 9, raqam: 'A-0009', hajm: 3 }], otkazildi: [] });
    och();
    const forma = () => within(within(karta('Ish 3')).getByTestId('oldingi-hajm'));
    const tugma = () => forma().getByRole('button') as HTMLButtonElement;
    expect(within(karta('Ish 2')).queryByTestId('oldingi-hajm')).toBeNull(); // imzosiz akt o'ziga yoziladi
    expect(tugma().disabled).toBe(true);
    for (const x of ['0', '-1', 'abc', '6']) { fireEvent.change(forma().getByRole('textbox'), { target: { value: x } }); expect(tugma().disabled, x).toBe(true); } // jami 5
    fireEvent.change(forma().getByRole('textbox'), { target: { value: '2,5' } }); fireEvent.click(tugma());
    await waitFor(() => expect(m.qoralama).toHaveBeenCalledWith(1, 7, [3], expect.any(String), { 3: { oldingi_hajm: 2.5 } }));
    await waitFor(() => expect(forma().getByText(/taxminan 16 шт/)).toBeTruthy());
    fireEvent.change(forma().getByRole('textbox'), { target: { value: '15' } }); fireEvent.click(tugma());
    await waitFor(() => expect(m.qoralama).toHaveBeenLastCalledWith(1, 7, [3], expect.any(String), { 3: { oldingi_natural: 15 } }));
    await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Qolgan hajmga akt qoralamasi tayyor: № A-0009', 'ok'));
  });
});

describe('TopshirishKorinish', () => {
  type P = ComponentProps<typeof TopshirishKorinish>;
  const bosh = { ok: true, q: [] };
  const akt = (id: number, p: object = {}) => ({ id, obyekt_id: 7, tur: 'aosr', raqam: String(id), sana: '2026-05-01', ish_nomi: `Akt ${id}`, ish_tavsifi: null, holat: 'tasdiqlangan', skan_bor: true, qoralama_sabab: null, materiallar: null, versiya: 1, ...p });
  const tayyor = (p: object = {}) => ({
    manbalar: { aosr: { ok: true, q: [akt(101), akt(102, { holat: 'yangi', skan_bor: false }), akt(103), akt(104), akt(105, { tur: 'oraliq_qabul' })] }, aosrFayl: bosh, aosrBog: new Map([...BOG, [105, [5]]]),
      lab: bosh, sxema: bosh, geodez: bosh, nazorat: bosh, chizma: bosh, remark: bosh, f2: bosh, f3: bosh, foto: bosh, ruxsat: bosh, jurnal: bosh },
    qamrov: { ok: true, q: [...QAMROV, q(5, 3)] }, meta: [...META, { id: 5, ota_id: null, tartib: 5, tur: 'bl', nom: 'Ish 5' }], aosrHajm: new Map([...HAJM, [105, new Map([[5, 3]])]]), jurnalToliq: null, ...p,
  }) as unknown as P['tayyor'];

  it('hajm holatlari, aktsiz ish va har aktda nima yetishmasligi; oraliq qabul o‘z bo‘limida', () => {
    ichida(<TopshirishKorinish kompaniyaId={1} obyektId={7} obyektNom="Sintetik" tayyor={tayyor()} />);
    const y = screen.getByTestId('yetishmaydi');
    expect(within(y).getAllByRole('listitem')[0].textContent).toContain('Ish 5'); // faqat oraliq qabul akti bor — AOSR yo'q, eng yuqorida
    expect(within(y).getAllByTestId('akt-hajm').map((x) => x.getAttribute('data-holat')).sort()).toEqual(['kam', 'nomalum', 'nomalum', 'ortiq']);
    const aosr = within(screen.getByTestId('bolim-aosr'));
    expect(aosr.getAllByTestId('yozuv')).toHaveLength(4);
    expect(aosr.getAllByTestId('akt-yetishmaydi').map((x) => x.textContent).join('|')).toContain('fakt akt hajmidan ko‘p');
    expect(within(screen.getByTestId('bolim-oraliq')).getAllByTestId('yozuv')).toHaveLength(1);
  });
  it('rasmiy reestr ko‘rinishida akti yo‘q yashirin ish; reestr va to‘plam bepul yuklanadi (egasi 2026-12-31): token so‘ralmaydi', async () => {
    ichida(<TopshirishKorinish kompaniyaId={1} obyektId={7} obyektNom="Sintetik" tayyor={tayyor()} />);
    fireEvent.click(screen.getByTestId('toplam-tugma'));
    expect(screen.getByTestId('reestr-aktsiz').textContent).toContain('K5 Ish 5 — 3 м3');
    fireEvent.click(screen.getByRole('button', { name: 'Reestr (Excel)' }));
    await waitFor(() => expect(m.yuklab).toHaveBeenCalledWith(expect.any(Uint8Array), expect.stringMatching(/\.xlsx$/)));
    expect(m.token).not.toHaveBeenCalled();
    for (const nom of ['Reestr (PDF)', 'To‘plam (ZIP)']) await waitFor(() => expect((screen.getByRole('button', { name: nom }) as HTMLButtonElement).disabled).toBe(false));
  });
  it('bitta bo‘lim ham rolga yopiq bo‘lsa — to‘plam yig‘ilmaydi, yuklash tugmasi umuman chiqmaydi', () => {
    const d = tayyor() as unknown as { manbalar: Record<string, unknown> }; d.manbalar.f2 = { ok: false, sabab: 'Bu amal uchun ruxsatingiz yo‘q' };
    ichida(<TopshirishKorinish kompaniyaId={1} obyektId={7} obyektNom="Sintetik" tayyor={d as unknown as P['tayyor']} />);
    expect((screen.getByTestId('toplam-tugma') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('toplam-tugma'));
    expect(screen.queryByRole('button', { name: 'To‘plam (ZIP)' })).toBeNull();
  });
  it('akt hajmlari o‘qilmasa — hajm haqida hech narsa deyilmaydi', () => {
    ichida(<TopshirishKorinish kompaniyaId={1} obyektId={7} obyektNom="Sintetik" tayyor={tayyor({ aosrHajm: null })} />);
    expect(screen.queryAllByTestId('akt-hajm')).toHaveLength(0);
  });
});

describe('AktKeyingiQadam — fakt saqlangandan keyin', () => {
  const korsat = (ids: number[]) => ichida(<AktKeyingiQadam kompaniyaId={1} obyektId={7} oy="2026-05" qatorIds={ids} />);
  it('aktsiz yashirin ishga mavjud taklif havolasi; material saqlansa — turgan ishi', async () => {
    m.coverage.mockResolvedValue({ ok: true, qatorlar: [q(1, 5, { akt_bor: false }), q(2, 5, { akt_bor: false, yashirin: false }), q(3, 5, { akt_bor: false })] });
    m.meta.mockResolvedValue([...META, { id: 20, ota_id: 1, tartib: 1, tur: 'mat', nom: 'Material' }]);
    korsat([20, 2]);
    const link = await screen.findByRole('link', { name: /AOSR tayyorlash/ });
    expect(link.getAttribute('href')).toBe('/admin/aosr?obyekt=7&oy=2026-05&qator=1&taklif=1');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(m.aosr).not.toHaveBeenCalled(); // akti bor ish yo'q — ortiqcha o'qish ham yo'q
  });
  it('akti bor, fakt oshgan: qolgan hajm bilan to‘liqlik oynasiga', async () => {
    m.coverage.mockResolvedValue({ ok: true, qatorlar: [q(1, 16)] }); m.meta.mockResolvedValue(META);
    m.aosr.mockResolvedValue({ ok: true, qatorlar: [{ id: 101, holat: 'tasdiqlangan', tur: 'aosr', raqam: '101', izoh: null }] }); m.hajm.mockResolvedValue(new Map([[101, new Map([[1, 10]])]]));
    korsat([1]);
    expect((await screen.findByRole('link', { name: /Qolgan hajmga akt/ })).getAttribute('href')).toBe('/admin/maydon?tab=ijro&obyekt=7');
    expect(screen.getByText('6 м3 ga akt yo‘q')).toBeTruthy();
  });
  it('akti to‘liq yoki qamrov o‘qilmadi — hech narsa chiqmaydi', async () => {
    m.coverage.mockResolvedValue({ ok: false }); m.meta.mockResolvedValue(META);
    korsat([1]);
    await waitFor(() => expect(m.coverage).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId('akt-keyingi-qadam')).toBeNull();
  });
});
