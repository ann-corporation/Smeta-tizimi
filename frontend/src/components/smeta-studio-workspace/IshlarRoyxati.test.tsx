import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { emptyDoc, type EstimateDoc } from '../../lib/smeta-studio/model';
import type { StudioCommand } from '../../lib/smeta-studio/commands';
import type { AiIsh, AiKatalog } from '../../lib/smeta-ai/worker';
import type { OtkazilganSatr, RoyxatIshi, RoyxatNatija, RoyxatQatori } from '../../lib/smeta-royxat/turlar';
import { xotiraOl } from '../../lib/smeta-ai/norm-xotira';

const m = vi.hoisted(() => ({ fayldan: vi.fn(), matndan: vi.fn(), mosla: vi.fn(), qosh: vi.fn() }));
vi.mock('../../i18n/til', () => ({ t: (s: string, p?: Record<string, string | number>) => p ? s.replace(/\{(\w+)\}/g, (_m, k: string) => String(p[k])) : s }));
vi.mock('../../api/t2-asl-fayl', () => ({ aslFaylSaqla: vi.fn(async () => ({ ok: true })) }));
vi.mock('../../hujjat-maydoni/DiskdanTanlash', () => ({ DiskdanTanlashTugma: () => null }));
vi.mock('../../lib/smeta-royxat/oqish', () => ({ royxatFayldan: m.fayldan, royxatMatndan: m.matndan }));
vi.mock('../../lib/smeta-royxat/moslash', async asl => ({
  ...(await asl<object>()), royxatMosla: m.mosla, royxatQoshish: m.qosh,
  normaTanla: (q: RoyxatQatori, workId: string | null) => {
    const n = q.niyat.nomzodlar.find(x => x.id === workId);
    return { ...q, niyat: { ...q.niyat, tanlangan: n ? { workId: n.id, kod: n.kod, nom: n.nom, birlik: n.birlik, sabab: 'qo‘lda tanlandi', qolda: true } : null } };
  },
  hajmQoy: (q: RoyxatQatori, v: string) => ({ ...q, niyat: { ...q.niyat, hajmIfoda: v, hajm: v ? { qiymat: v, ifoda: v } : null } }),
}));
import IshlarRoyxati from './IshlarRoyxati';

const ish = (id: string, nom: string, o: Partial<RoyxatIshi> = {}): RoyxatIshi => ({ id, raqam: null, bolim: 'Devorlar', nom, birlik: 'м3', hajm: '5', kod: null, izoh: null,
  manba: { fayl: 'royxat.xlsx', tur: 'excel', varaq: 'Varaq1', qator: Number(id.replace(/\D/g, '')) || 1 }, ogoh: [], ...o });
const natija = (ishlar: RoyxatIshi[], o: Partial<RoyxatNatija> = {}): RoyxatNatija => ({ ishlar, otkazilgan: [], skanSahifalar: [], xato: null, ...o });
const nomzod = (id: string, nom: string, ishonch?: number) => ({ id, kod: `Е8-1-${id}`, nom, birlik: 'М3', ...(ishonch != null ? { ishonch } : {}) });
function qator(i: RoyxatIshi, o: Partial<AiIsh> = {}, qoshimchalar: AiIsh[] = []): RoyxatQatori {
  const n = nomzod(i.id, `НОРМА ${i.id}`, 0.91);
  return { ish: i, chiqarilgan: false, qoshimchalar, niyat: { id: i.id, bolim: i.bolim, tavsif: i.nom, qidiruv: [i.nom], birlik: 'м3', hajmIfoda: i.hajm, hajmIzoh: null, material: null, holat: 'TAYYOR',
    nomzodlar: [n, nomzod(`${i.id}b`, 'БОШҚА', 0.4)], tanlangan: { workId: n.id, kod: n.kod, nom: n.nom, birlik: 'М3', sabab: 'nom bo‘yicha' }, hajm: i.hajm ? { qiymat: i.hajm, ifoda: i.hajm } : null, hajmXato: null, ...o } };
}
const katalog = { manifest: { revision: 'rev' }, tableLabel: () => null, load: async () => {}, unit: () => null, detail: () => null,
  search: () => ({ rows: [{ id: 'q1', code: 'Е9-9-9', name: 'ҚЎЛДА ТОПИЛГАН', unitCode: null, collection: null, section: null, subsection: null, tableCode: null }], total: 1 }) } as unknown as AiKatalog;
let sorovlar: Array<{ url: string; amal?: string; body?: { tanlovlar?: unknown[] } }> = [];
let n = 0;
beforeEach(() => {
  n++; localStorage.clear(); sessionStorage.clear(); sorovlar = [];
  Object.values(m).forEach(f => f.mockReset());
  m.qosh.mockImplementation(async (_d: EstimateDoc, qs: RoyxatQatori[]) => ({ qoshildi: qs.map(q => q.niyat.id), otkazildi: [],
    commands: qs.map(q => ({ type: 'ADD_OCCURRENCE', occurrenceId: `occ-${q.ish.id}`, sectionId: 's' })) }));
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => { const body = init?.body ? JSON.parse(String(init.body)) : undefined; sorovlar.push({ url: String(url), amal: body?.amal, body }); return Response.json({ ok: true, yozildi: 1 }); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

/** Studio o‘rnida: bitta BATCH = bitta undo qadami. */
function Sahna({ command, fayl }: { command?: (c: StudioCommand) => boolean; fayl?: File }) {
  const [ochiq, setOchiq] = useState(true);
  const [doc, setDoc] = useState(() => emptyDoc(`d${n}`));
  return <><button onClick={() => setOchiq(o => !o)}>almashtir</button><button onClick={() => setDoc(emptyDoc(`d${n}`))}>undo</button>
    {ochiq && <IshlarRoyxati doc={doc} katalog={katalog} kompaniyaId={7} newId={() => 'x'} onClose={() => setOchiq(false)} fayl={fayl}
      command={c => { if (command && !command(c)) return false; if (c.type === 'BATCH') setDoc(d => ({ ...d, occurrences: Object.fromEntries(c.commands.flatMap(x => x.type === 'ADD_OCCURRENCE' ? [[x.occurrenceId, { id: x.occurrenceId, sectionId: 's', source: { code: 'Е8-1-1', name: 'НОРМА' } }]] : [])) as unknown as EstimateDoc['occurrences'] })); return true; }}/>}</>;
}
function qoy() { fireEvent.change(screen.getByLabelText(/Yoki jadvaldan nusxa/), { target: { value: 'matn' } }); fireEvent.click(screen.getByRole('button', { name: 'Matnni o‘qish' })); }
const hajmHa = () => fireEvent.click(screen.getByRole('button', { name: /^Hamma hajm to‘g‘ri o‘qilgan/ }));
async function och(qatorlar: RoyxatQatori[], o: Partial<RoyxatNatija> = {}, command?: (c: StudioCommand) => boolean, hajm = true) {
  m.matndan.mockReturnValue(natija(qatorlar.map(q => q.ish), o)); m.mosla.mockResolvedValue(qatorlar);
  render(<StrictMode><Sahna command={command}/></StrictMode>);
  qoy();
  if (qatorlar.length) await screen.findByRole('checkbox', { name: `Smetaga olinadi: ${qatorlar[0].ish.nom}` });
  if (qatorlar.length && hajm) hajmHa();
}
const chip = (nom: string) => within(screen.getByRole('group', { name: 'Holat bo‘yicha saralash' })).getByRole('button', { name: nom });

it('faqat TAYYOR qatorlarni bitta BATCH bilan qo‘shadi, qolganini sababi bilan qoldiradi; pullik AI amali chaqirilmaydi', async () => {
  const command = vi.fn(() => true);
  const qosh = { ...qator(ish('r1', 'Styajka')).niyat, id: 'r1+', tavsif: 'Styajka', koeffitsientlar: [{ nom: 'Изменение толщины', qiymat: '-2', qollanish: 'ALL' as const, asos: '20 mm → 10 mm' }] };
  const tayyor = qator(ish('r1', 'Styajka'), {}, [qosh]);
  await och([tayyor, qator(ish('r2', 'Devor terish'), { taxmin: 'M-100 deb olindi' }), qator(ish('r3', 'Nomsiz ish'), { tanlangan: null, nomzodlar: [] }), qator(ish('r4', 'Suvoq', { hajm: null }))], {}, command);
  expect(chip('Jami 4')).toBeTruthy(); expect(chip('Tayyor 1')).toBeTruthy(); expect(chip('Tasdiq kerak 1')).toBeTruthy(); expect(chip('Norma topilmadi 1')).toBeTruthy(); expect(chip('Hajm yo‘q 1')).toBeTruthy();
  expect(screen.getByRole('list', { name: 'Qalinlik qo‘shimchalari' }).textContent).toContain('× -2 20 mm → 10 mm');
  expect(screen.getAllByText(/91%/).length).toBeGreaterThan(0);

  fireEvent.click(screen.getByRole('button', { name: 'Smetaga qo‘shish (1)' }));
  await screen.findByText(/1 ta ish smetaga qo‘shildi/);
  expect(command).toHaveBeenCalledTimes(1);
  expect(command).toHaveBeenCalledWith({ type: 'BATCH', label: 'Ishlar ro‘yxatidan qo‘shish', commands: [expect.objectContaining({ type: 'ADD_OCCURRENCE' })] });
  expect(m.qosh.mock.calls[0][1].map((q: RoyxatQatori) => q.ish.id)).toEqual(['r1']);
  expect(screen.getByText(/tasdiq kerak 1, norma topilmadi 1, hajm yo‘q 1/)).toBeTruthy();
  expect(screen.queryByRole('checkbox', { name: /Styajka/ })).toBeNull();
  // Tizim o‘zi topgan norma o‘rgatilmaydi: xato bo‘lsa, keyingi smetalarda o‘zini kuchaytirardi.
  expect(Object.keys(xotiraOl(7).k)).toHaveLength(0);
  expect(sorovlar.filter(s => s.url.includes('smeta-ai'))).toEqual([]);

  // Foydalanuvchi alohida tasdiqlagan juft o‘rgatiladi; tajriba so‘rovi model chaqirmaydi.
  fireEvent.click(screen.getByRole('button', { name: 'Ha, to‘g‘ri: Devor terish' }));
  fireEvent.click(screen.getByRole('button', { name: 'Smetaga qo‘shish (1)' }));
  await waitFor(() => expect(sorovlar.filter(s => s.url.includes('smeta-ai')).map(s => s.amal)).toEqual(['tajriba_yoz']));
  expect(sorovlar.find(s => s.amal === 'tajriba_yoz')!.body!.tanlovlar).toHaveLength(1);
  expect(Object.keys(xotiraOl(7).k)).toHaveLength(1);
  expect(sorovlar.filter(s => /ai|agent|parse/.test(s.url) && s.amal !== 'tajriba_yoz')).toEqual([]);
});

it('birga tasdiq faqat ro‘yxatda ko‘rsatilgan taxminlarga tegadi; belgisi olingani alohida savolga o‘tadi', async () => {
  await och([qator(ish('r1', 'Bir'), { taxmin: 'A' }), qator(ish('r2', 'Ikki'), { taxmin: 'B' }), qator(ish('r3', 'Uch', { hajm: null }), { taxmin: 'C' }), qator(ish('r6', 'Olti'), { taxmin: 'F' }),
    // Ishonchsiz norma va noaniq hajm birga tasdiqlanmaydi.
    { ...qator(ish('r4', 'Tort'), { taxmin: 'D' }), yakka: true }, { ...qator(ish('r5', 'Besh', { ogoh: ['KOPAYTMA'], kopaytma: { matn: '100 м2', koef: 100 } }), { taxmin: 'E' }), yakka: true }]);
  fireEvent.click(screen.getByRole('button', { name: 'Ha, to‘g‘ri: Bir' }));
  expect(chip('Tayyor 1')).toBeTruthy();
  const karta = screen.getByText('Bu normalar yaqin, lekin har birida izoh bor. Bir ishmi?').closest('article')!;
  expect(within(karta).queryByRole('checkbox', { name: /Tort|Besh|Bir/ })).toBeNull();
  fireEvent.click(within(karta).getByRole('checkbox', { name: /^Olti/ }));
  fireEvent.click(within(karta).getByRole('checkbox', { name: /^Uch/ }));
  fireEvent.click(within(karta).getByRole('button', { name: 'Belgilangan normalar to‘g‘ri (1)' }));
  expect(screen.queryByText('Bu normalar yaqin, lekin har birida izoh bor. Bir ishmi?')).toBeNull();
  expect(screen.getByRole('button', { name: 'Ha, to‘g‘ri: Olti' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Smetaga qo‘shish (2)' })).toBeTruthy();
  fireEvent.click(chip('Hajm yo‘q 1'));
  // Hajm yozilganda qator filtrdan sakrab ketmaydi, taxmini esa hali tasdiqlanmagan.
  fireEvent.change(screen.getByRole('textbox', { name: 'Hajm: Uch' }), { target: { value: '7' } });
  expect((screen.getByRole('textbox', { name: 'Hajm: Uch' }) as HTMLInputElement).value).toBe('7');
  expect(screen.getByText('= 7 м3')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Ha, to‘g‘ri: Uch' })).toBeTruthy();
});

it('norma almashtiriladi, katalogdan qo‘lda topiladi, qator chiqarib qo‘yiladi', async () => {
  await och([qator(ish('r1', 'Bir')), qator(ish('r2', 'Ikki'))]);
  const tanlov = screen.getByRole('combobox', { name: 'Normativ ish: Bir' }) as HTMLSelectElement;
  fireEvent.change(tanlov, { target: { value: 'r1b' } });
  expect(tanlov.value).toBe('r1b');
  const kod = screen.getAllByLabelText('Norma kodi yoki nomi')[0];
  fireEvent.change(kod, { target: { value: 'Е9' } }); fireEvent.keyDown(kod, { key: 'Enter' });
  fireEvent.click(await screen.findByRole('button', { name: /Е9-9-9 · ҚЎЛДА ТОПИЛГАН/ }));
  expect(tanlov.value).toBe('q1');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Smetaga olinadi: Ikki' }));
  expect(chip('Chiqarib qo‘yilgan 1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Smetaga qo‘shish (1)' }));
  await waitFor(() => expect(m.qosh.mock.calls[0][1].map((q: RoyxatQatori) => q.niyat.tanlangan!.workId)).toEqual(['q1']));
  await waitFor(() => expect(sorovlar.find(s => s.amal === 'tajriba_yoz')!.body!.tanlovlar).toEqual([expect.objectContaining({ kod: 'Е9-9-9', manba: 'qolda' })]));
});

it('birlik almashganda faqat shu qator qayta moslanadi va yozilgan formula saqlanadi', async () => {
  await och([qator(ish('r1', 'Bir')), qator(ish('r2', 'Ikki'))]);
  fireEvent.change(screen.getByRole('textbox', { name: 'Hajm: Bir' }), { target: { value: '9' } });
  m.mosla.mockImplementation(async (ishlar: RoyxatIshi[]) => ishlar.map(i => qator(i, { birlik: 'м2' })));
  fireEvent.change(screen.getByRole('combobox', { name: 'Birlik: Bir' }), { target: { value: 'м2' } });
  await waitFor(() => expect((screen.getByRole('combobox', { name: 'Birlik: Bir' }) as HTMLSelectElement).value).toBe('м2'));
  expect(m.mosla.mock.lastCall![0].map((i: RoyxatIshi) => [i.id, i.birlik, i.birlikTanlangan])).toEqual([['r1', 'м3', 'м2']]);
  expect(screen.getByText('= 9 м2')).toBeTruthy();
  expect(screen.getAllByRole('checkbox').map(x => x.getAttribute('aria-label'))).toEqual(['Smetaga olinadi: Bir', 'Smetaga olinadi: Ikki']);
});

it('qo‘shilayotganda qator qulflanadi, qayta moslanayotgan qator eski norma bilan qo‘shilmaydi', async () => {
  await och([qator(ish('r1', 'Bir')), qator(ish('r2', 'Ikki'))]);
  m.mosla.mockImplementation(async () => { throw new Error('uzildi'); });
  fireEvent.change(screen.getByRole('combobox', { name: 'Birlik: Bir' }), { target: { value: 'м2' } });
  expect(await screen.findByRole('button', { name: 'Smetaga qo‘shish (1)' })).toBeTruthy();
  await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
  const maydon = (nom: string) => screen.getByRole('textbox', { name: `Hajm: ${nom}` }).closest('fieldset')!.disabled;
  expect([maydon('Bir'), maydon('Ikki')]).toEqual([true, false]);
  let boshat = () => {};
  m.qosh.mockImplementation((_d: EstimateDoc, qs: RoyxatQatori[]) => new Promise(r => { boshat = () => r({ qoshildi: qs.map(q => q.niyat.id), otkazildi: [], commands: qs.map(q => ({ type: 'ADD_OCCURRENCE', occurrenceId: `occ-${q.ish.id}`, sectionId: 's' })) }); }));
  fireEvent.click(screen.getByRole('button', { name: 'Smetaga qo‘shish (1)' }));
  await waitFor(() => expect(maydon('Ikki')).toBe(true));
  expect(m.qosh.mock.lastCall![1].map((q: RoyxatQatori) => q.ish.id)).toEqual(['r2']);
  boshat();
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Hajm: Ikki' })).toBeNull());
});

it('olinmagan satrlar sababi bilan ko‘rinadi va bittasi hujjatdagi o‘rniga ish bo‘lib qaytadi', async () => {
  const satr: OtkazilganSatr = { matn: 'Qoliplash ishlari', sabab: 'TANILMADI', manba: { fayl: 'royxat.xlsx', tur: 'excel', varaq: 'Varaq1', qator: 2 } };
  await och([qator(ish('r1', 'Bir')), qator(ish('r3', 'Uch'))], { otkazilgan: [satr], skanSahifalar: [4] });
  expect(screen.getByText(/Bu sahifalar rasm.*: 4\./)).toBeTruthy();
  const boks = screen.getByText('Ish deb olinmagan satrlar (1)').closest('details')!;
  boks.open = true; fireEvent(boks, new Event('toggle'));
  expect((await screen.findByText('Qoliplash ishlari')).textContent).toContain('tanilmadi');
  m.matndan.mockReturnValue(natija([])); m.mosla.mockImplementation(async (ishlar: RoyxatIshi[]) => ishlar.map(i => qator(i)));
  fireEvent.click(screen.getByRole('button', { name: 'Bu ish: Qoliplash ishlari' }));
  await screen.findByRole('checkbox', { name: 'Smetaga olinadi: Qoliplash ishlari' });
  expect(screen.getAllByRole('checkbox').map(x => x.getAttribute('aria-label'))).toEqual(['Smetaga olinadi: Bir', 'Smetaga olinadi: Qoliplash ishlari', 'Smetaga olinadi: Uch']);
  expect(chip('Hajm yo‘q 1')).toBeTruthy();
  expect(screen.queryByText(/Ish deb olinmagan satrlar/)).toBeNull();
});

it('ishga o‘xshagan satr yig‘ilmagan holda so‘raladi; «Ish emas» uni sababi bilan pastga tushiradi', async () => {
  const satr: OtkazilganSatr = { matn: 'Oboy 60', sabab: 'IZOH', oxshash: true, manba: { fayl: 'royxat.xlsx', tur: 'excel', varaq: 'Varaq1', qator: 2 } };
  await och([qator(ish('r1', 'Bir'))], { otkazilgan: [satr] });
  expect(screen.getByText(/1 ta satr ishga o‘xshaydi/)).toBeTruthy();
  expect(screen.getByText('Oboy 60')).toBeTruthy();
  expect(screen.queryByText(/Ish deb olinmagan satrlar/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Ish emas: Oboy 60' }));
  expect(screen.queryByText(/ishga o‘xshaydi/)).toBeNull();
  expect(screen.getByText('Ish deb olinmagan satrlar (1)')).toBeTruthy();
});

it('oyna yopilib ochilganda (va sahifa yangilanganda) tuzatishlar saqlanadi; undo qilingan ishlar ro‘yxatga qaytadi', async () => {
  await och([qator(ish('r1', 'Bir')), qator(ish('r2', 'Ikki', { hajm: null }))]);
  fireEvent.change(screen.getByRole('textbox', { name: 'Hajm: Ikki' }), { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: 'Yopish' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(JSON.parse(sessionStorage.getItem(`smeta-royxat:v1:7:d${n}:rev`)!).qatorlar[1].niyat.hajm.qiymat).toBe('3');
  fireEvent.click(screen.getByText('almashtir'));
  expect((screen.getByRole('textbox', { name: 'Hajm: Ikki' }) as HTMLInputElement).value).toBe('3');
  expect(m.mosla.mock.calls.every(c => c[0].length === 2)).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Smetaga qo‘shish (2)' }));
  await screen.findByText('Ro‘yxatdagi hamma ish smetaga o‘tdi.');
  fireEvent.click(screen.getByText('undo'));
  fireEvent.click(await screen.findByRole('button', { name: 'Ro‘yxatga qaytarish' }));
  expect(screen.getByRole('button', { name: 'Smetaga qo‘shish (2)' })).toBeTruthy();
});

it('skaner PDF: nima qilish kerakligi aytiladi; tarmoq xatosida hech narsa yo‘qolmaydi', async () => {
  m.fayldan.mockResolvedValue(natija([], { xato: 'MATN_QATLAMI_YOQ', skanSahifalar: [1] }));
  render(<Sahna/>);
  const pdf = new File(['x'], 'skan.pdf');
  fireEvent.change(screen.getByLabelText('Ishlar ro‘yxati fayli'), { target: { files: [pdf] } });
  expect((await screen.findByRole('alert')).textContent).toMatch(/rasm \(skaner qilingan\).*Excel yoki Word/);
  const q = qator(ish('r1', 'Bir'));
  m.matndan.mockReturnValue(natija([q.ish])); m.mosla.mockRejectedValueOnce(new Error('x')).mockResolvedValue([q]);
  qoy();
  fireEvent.click(await screen.findByRole('button', { name: 'Qayta urinish' }));
  await screen.findByRole('checkbox', { name: 'Smetaga olinadi: Bir' });
  hajmHa();
  m.qosh.mockRejectedValueOnce(new Error('NETWORK'));
  fireEvent.click(screen.getByRole('button', { name: 'Smetaga qo‘shish (1)' }));
  await screen.findByText(/hech narsa qo‘shilmadi/);
  expect(screen.getByRole('checkbox', { name: 'Smetaga olinadi: Bir' })).toBeTruthy();
  m.qosh.mockResolvedValueOnce({ commands: [], qoshildi: [], otkazildi: [{ id: 'r1', sabab: 'Norma birligi yoki masshtabi isbotlanmagan' }] });
  fireEvent.click(screen.getByRole('button', { name: 'Smetaga qo‘shish (1)' }));
  await screen.findByText('Norma birligi yoki masshtabi isbotlanmagan');
  expect(sorovlar.filter(s => s.url.includes('smeta-ai'))).toEqual([]);
});

it('suhbatdan kelgan fayl darhol o‘qiladi, lekin tuzatilgan ro‘yxat ustiga so‘ramay yozilmaydi', async () => {
  const q = qator(ish('r1', 'Bir'));
  m.fayldan.mockResolvedValue(natija([q.ish])); m.mosla.mockResolvedValue([q]);
  render(<Sahna fayl={new File(['x'], 'royxat.xlsx')}/>);
  await screen.findByRole('checkbox', { name: 'Smetaga olinadi: Bir' });
  fireEvent.click(screen.getByText('almashtir')); fireEvent.click(screen.getByText('almashtir'));
  expect(m.fayldan).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/hozirgisi \(1 ta ish/)).toBeTruthy();
  expect(screen.getByRole('button', { name: '«royxat.xlsx» faylini o‘qish' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Hozirgi ro‘yxatga qaytish' }));
  expect(screen.getByRole('checkbox', { name: 'Smetaga olinadi: Bir' })).toBeTruthy();
});

it('katta ro‘yxat bo‘laklab ko‘rsatiladi, sanoq esa hammasi bo‘yicha', async () => {
  await och(Array.from({ length: 160 }, (_, i) => ({ ...qator(ish(`r${i + 1}`, `Ish ${i + 1}`)), yakkaTasdiq: true as const })));
  expect(chip('Tayyor 160')).toBeTruthy();
  expect(screen.getAllByRole('checkbox')).toHaveLength(150);
  fireEvent.click(screen.getByRole('button', { name: 'Yana ko‘rsatish (10 ta qoldi)' }));
  expect(screen.getAllByRole('checkbox')).toHaveLength(160);
  fireEvent.click(screen.getByRole('button', { name: 'Smetaga qo‘shish (160)' }));
  await waitFor(() => expect(sorovlar.filter(s => s.amal === 'tajriba_yoz').map(s => s.body!.tanlovlar!.length)).toEqual([60, 60, 40]));
});

it('hajm bir marta, ustun bo‘yicha solishtiriladi: usiz hech narsa smetaga o‘tmaydi, norma savoli alohida qoladi', async () => {
  const asl = (hajm: string, birlik = '100 м3') => ({ asl: { hajm, birlik, ustun: 'Кол-во' }, birlik });
  await och([qator(ish('r1', 'Bir', asl('3,4')), { hajm: { qiymat: '340', ifoda: '3.4*100' } }), qator(ish('r2', 'Ikki', asl('0,5')), { hajm: { qiymat: '50', ifoda: '0.5*100' } }), qator(ish('r3', 'Uch', asl('12', 'м3')), { taxmin: 'M-100', hajm: { qiymat: '12', ifoda: '12' } })], {}, undefined, false);
  expect((screen.getByRole('button', { name: 'Smetaga qo‘shish (0)' }) as HTMLButtonElement).disabled).toBe(true);
  const savol = screen.getByRole('region', { name: 'Birga hal qilinadigan savollar' });
  expect(savol.textContent).toContain('«Кол-во» · birlik «100 м3» = м3 × 100 · 2 qator');
  expect(savol.textContent).toContain('3,4 100 м3 → 340 м3');
  fireEvent.click(within(savol).getByRole('button', { name: 'To‘g‘ri: «Кол-во» 100 м3' }));
  expect(screen.getByRole('button', { name: 'Smetaga qo‘shish (2)' })).toBeTruthy();
  fireEvent.click(within(savol).getByRole('button', { name: 'Hamma hajm to‘g‘ri o‘qilgan (1)' }));
  expect(screen.queryByRole('region', { name: 'Birga hal qilinadigan savollar' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Smetaga qo‘shish (2)' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Ha, to‘g‘ri: Uch' }));
  expect(screen.getByRole('button', { name: 'Smetaga qo‘shish (3)' })).toBeTruthy();
});

it('uzun ustun savolida hamma qator ko‘rinmaguncha javob tugmasi chiqmaydi', async () => {
  const onlik = (n: number) => ({ ogoh: ['HAJM_NOANIQ' as const], hajmSavoli: { tur: 'ONLIK' as const, javoblar: [{ nom: 'Kasr', hajm: `${n}.5` }, { nom: 'Ming', hajm: `${n}500` }] } });
  await och([qator(ish('r9', 'Oddiy ish')), ...Array.from({ length: 8 }, (_, i) => qator(ish(`r${i + 1}`, `Ish ${'abdefghi'[i]}`, onlik(i + 1))))]);
  expect(screen.queryByRole('button', { name: 'Kasr (8)' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Qolgan 2 qatorni ham ko‘rish' }));
  expect(screen.getByRole('button', { name: 'Kasr (8)' })).toBeTruthy();
});

it('ustun savoliga bitta javob hamma qatorga o‘z qiymatini qo‘yadi; jami va qismlaridan belgilangani olinadi; bitta norma birga tasdiqlanadi', async () => {
  const ust = (a: string, b: string) => ({ ogoh: ['HAJM_NOANIQ' as const], hajmSavoli: { tur: 'USTUN' as const, javoblar: [{ nom: 'По смете', hajm: a }, { nom: 'Факт', hajm: b }] } });
  const bir = { tanlangan: { workId: 'n9', kod: 'Е9-1', nom: 'NORMA', birlik: 'М3', sabab: 'yaqin', taxmin: true } };
  await och([qator(ish('r1', 'Bir', ust('5', '7'))), qator(ish('r2', 'Ikki', ust('6', '8'))), qator(ish('r3', 'Jami', { ogoh: ['ICHIDA'], ichidaGuruh: 'g' })), qator(ish('r4', 'Qism', { ogoh: ['ICHIDA'], ichidaGuruh: 'g', hajm: '2' })),
    qator(ish('r5', '1-qavat suvoq'), bir), qator(ish('r6', '2-qavat suvoq'), bir)]);
  fireEvent.click(screen.getByRole('button', { name: 'Факт (2)' }));
  expect([screen.getByText('= 7 м3'), screen.getByText('= 8 м3')]).toHaveLength(2);
  const olish = screen.getByRole('button', { name: 'Belgilanganlari olinsin (0 / 2)' }) as HTMLButtonElement;
  expect(olish.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: /^Jami/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Belgilanganlari olinsin (1 / 2)' }));
  expect(chip('Chiqarib qo‘yilgan 1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Shu norma to‘g‘ri: Е9-1' }));
  expect(screen.getByRole('button', { name: 'Smetaga qo‘shish (5)' })).toBeTruthy();
});
