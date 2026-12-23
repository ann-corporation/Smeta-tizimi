// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { daraxtFiltr, daraxtObyektlari, daraxtQur, ierarxiyaKeshTozala, ierarxiyaOl, obyektGuruhla, razdelTekis, ierarxiyaBoglariOl, ierarxiyaEskirdi, type IerarxiyaManba } from '../../lib/obyekt-ierarxiya';
import { iyerarxiyaTekshir } from '../../api/t2-iyerarxiya';
import { obyektlarEskirdi } from '../../api/obyektlar-kesh-belgi';
import { suhbatGuruhla } from '../../qobiq/suhbat-guruh';
import { boshQismlari } from '../../qobiq/bosh';
import { IyerarxiyaRoyxat } from './IyerarxiyaRoyxat';
import { useJadvalGuruhlari } from './iyerarxiya-holat';
import { IyerarxiyaTanlagich } from './IyerarxiyaTanlagich';
import { yolMatni } from './useIyerarxiya';

const m: IerarxiyaManba = {
  loyihalar: [{ id: 1, nom: 'Loyiha A' }, { id: 2, nom: 'Loyiha B' }],
  shartnomalar: [{ id: 10, nom: 'Bosh pudrat', raqam: '13', loyiha_id: 1 }, { id: 11, nom: 'Obodonlashtirish', raqam: '18', loyiha_id: 2 }],
  boglar: [{ obyekt_id: 100, shartnoma_id: 10 }, { obyekt_id: 102, shartnoma_id: 11 }],
  razdellar: new Map([[100, [{ id: 7, nom: 'Poydevor', ota_id: null }, { id: 8, nom: 'Qazish', ota_id: 7 }]]]),
};
const obyektlar = [
  { id: 100, nom: 'Bino', loyiha_id: 1 }, { id: 101, nom: 'Maydon', loyiha_id: 1 }, { id: 102, nom: 'Ko‘l', loyiha_id: null }, { id: 103, nom: 'Yangi', loyiha_id: null },
];
const xom = (x: Record<string, unknown> = {}) => ({
  ok: true, loyihalar: [{ id: 1, nom: 'Loyiha A' }], shartnomalar: [{ id: 10, nom: 'Bosh pudrat', raqam: '13', loyiha_id: 1 }],
  obyektlar: [{ id: 100, nom: 'Bino', loyiha_id: 1, shartnoma_id: 10 }, { id: 103, nom: 'Yangi', loyiha_id: null, shartnoma_id: null }], qoshimcha: [],
  razdellar: { 100: [{ id: 7, nom: 'Poydevor', ota_id: null }] }, korinadi: { loyiha: true, shartnoma: true, razdel: true }, ...x,
});
let sorovlar: { yol: string; tana: Record<string, unknown> }[] = [];
let keshJavob: () => Response;
beforeEach(() => {
  sorovlar = []; localStorage.clear(); ierarxiyaKeshTozala();
  keshJavob = () => Response.json({ ok: true, natija: xom() });
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: RequestInit) => {
    const yol = String(u); const tana = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
    sorovlar.push({ yol, tana });
    if (yol.includes('/api/kesh')) return keshJavob();
    const nom = `${yol} ${JSON.stringify(tana)}`;
    if (nom.includes('t2_shartnoma_bog_kompaniya')) return Response.json({ ok: true, qatorlar: [{ obyekt_id: 100, shartnoma_id: 10 }] });
    if (nom.includes('t2_shartnoma')) return Response.json({ ok: true, qatorlar: [{ id: 10, nom: 'Bosh pudrat', raqam: '13', loyiha_id: 1 }] });
    if (nom.includes('t2_loyiha_royxat')) return Response.json({ ok: true, qatorlar: [{ id: 1, nom: 'Loyiha A' }] });
    return Response.json({ ok: true, qatorlar: [] });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Daraxt modeli', () => {
  it('hech bir obyekt yo‘qolmaydi: bog‘lanmaganlar oxirgi «loyihasiz»/«shartnomasiz» guruhda', () => {
    const d = daraxtQur(obyektlar, m);
    expect(daraxtObyektlari(d).map((o) => o.id).sort()).toEqual([100, 101, 102, 103]);
    expect(d.map((l) => [l.id, l.soni])).toEqual([[1, 2], [2, 1], [null, 1]]);       // 102 loyihasini shartnomasidan oladi
    expect(d[0].shartnomalar.map((s) => s.nom)).toEqual(['№13 Bosh pudrat', null]);
  });
  it('bog‘lanish o‘qilmagan yoki ruxsat yo‘q qavat «yo‘q» deb ko‘rsatilmaydi', () => {
    expect(daraxtQur(obyektlar, null)).toMatchObject([{ yashirin: true, soni: 4, shartnomalar: [{ yashirin: true }] }]);
    const d = daraxtQur(obyektlar, { ...m, shartnomalar: [], boglar: [], korinadi: { loyiha: true, shartnoma: false } });
    expect(d.every((l) => l.shartnomalar.every((s) => s.yashirin))).toBe(true);
    expect(yolMatni(obyektlar[0], { ...m, boglar: [], korinadi: { loyiha: true, shartnoma: false } })).toBe('Loyiha A');
    expect(obyektGuruhla([obyektlar[0]], { ...m, boglar: [], korinadi: { loyiha: true, shartnoma: false } })[0].shartnoma).toBeNull();
  });
  it('loyiha_id siz berilgan obyekt: bog‘lanishdan topiladi, topilmasa «Loyihasiz» deyilmaydi', () => {
    const o = [{ id: 101, nom: 'Maydon' }];
    expect(daraxtQur(o, { ...m, obyektLoyiha: new Map([[101, 1]]) })[0]).toMatchObject({ id: 1, nom: 'Loyiha A' });
    expect(daraxtQur(o, { ...m, obyektLoyiha: new Map([[101, null]]) })[0].nom).toBeNull();
    expect(yolMatni(o[0], m)).toBe('Loyihasi aniqlanmagan › Shartnomasiz');
  });
  it('qidiruv to‘rt qavat bo‘yicha, lotin/kirill farqsiz', () => {
    const d = daraxtQur(obyektlar, m);
    const idlar = (q: string) => daraxtObyektlari(daraxtFiltr(d, q)).map((o) => o.id);
    expect(idlar('loyiha a')).toEqual([100, 101]);
    expect(idlar('№18')).toEqual([102]);
    expect(idlar('бино')).toEqual([100]);
    expect(idlar('пойдевор')).toEqual([100]);
    expect(daraxtFiltr(d, 'poydevor')[0].shartnomalar[0].obyektlar[0].razdellar.map((r) => r.id)).toEqual([7]);
    expect(idlar('yo‘q narsa')).toEqual([]);
  });
  it('razdel chuqurligi; ota zanjiri aylanma bo‘lsa ham qator yo‘qolmaydi', () => {
    expect(razdelTekis(m.razdellar!.get(100)!).map((x) => [x.r.id, x.daraja])).toEqual([[7, 0], [8, 1]]);
    expect(razdelTekis([{ id: 1, nom: 'a', ota_id: 2 }, { id: 2, nom: 'b', ota_id: 1 }])).toHaveLength(2);
  });
});

describe('Bitta o‘qish', () => {
  it('bitta so‘rov, natija keshda; obyekt o‘zgarsa qayta o‘qiladi', async () => {
    const a = await ierarxiyaOl(5); await ierarxiyaOl(5);
    expect(sorovlar).toHaveLength(1);
    expect(sorovlar[0].tana).toEqual({ rpc: 't2_kesh_iyerarxiya_v1', kompaniya_id: 5 });
    expect(a?.razdellar?.get(100)?.[0].nom).toBe('Poydevor');
    obyektlarEskirdi(); await ierarxiyaOl(5);
    expect(sorovlar).toHaveLength(2);
  });
  it('funksiya bazada yo‘q — eski o‘qishlar ishlaydi va yangi eshik qayta so‘ralmaydi', async () => {
    keshJavob = () => Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' }, { status: 501 });
    const a = await ierarxiyaOl(5); await ierarxiyaOl(6);
    expect(a).toMatchObject({ boglar: [{ obyekt_id: 100, shartnoma_id: 10 }] }); expect(a?.razdellar).toBeUndefined();
    expect(sorovlar.filter((s) => s.yol.includes('/api/kesh'))).toHaveLength(1);
  });
  it('funksiya yo‘qligi ma’lumot o‘zgarganda ham unutilmaydi (qayta bekor chaqiruv yo‘q)', async () => {
    keshJavob = () => Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'yo‘q' }, { status: 501 });
    await ierarxiyaOl(5); ierarxiyaEskirdi(); await ierarxiyaOl(5);
    expect(sorovlar.filter((s) => s.yol.includes('/api/kesh'))).toHaveLength(1);
  });
  it('razdelsiz ekran og‘ir daraxtni so‘ramaydi; to‘liq daraxt keshda bo‘lsa yangi so‘rov yo‘q', async () => {
    await ierarxiyaBoglariOl(5);
    expect(sorovlar.length).toBeGreaterThan(0); expect(sorovlar.some((s) => s.yol.includes('/api/kesh'))).toBe(false);
    await ierarxiyaOl(6); const n = sorovlar.length; await ierarxiyaBoglariOl(6);
    expect(sorovlar).toHaveLength(n);
  });
  it('yopiq tanlagich daraxtni o‘qimaydi, ochilganda o‘qiydi', async () => {
    render(<IyerarxiyaTanlagich obyektlar={obyektlar} kompaniyaId={5} qiymat={100} onTanla={() => {}} yorliq="Obyekt" />);
    await waitFor(() => expect(screen.getByLabelText('Obyekt').textContent).toContain('Loyiha A'));
    expect(sorovlar.some((s) => s.yol.includes('/api/kesh'))).toBe(false);
    fireEvent.click(screen.getByLabelText('Obyekt'));
    await waitFor(() => expect(sorovlar.filter((s) => s.yol.includes('/api/kesh'))).toHaveLength(1));
  });
  it('faqat {ok:true} kelgan javob — bo‘sh daraxt emas, xato; ro‘yxat eski yo‘lda chiqadi', async () => {
    for (const x of [{ ok: true }, xom({ razdellar: [] }), xom({ razdellar: { 1: {} } }), xom({ obyektlar: null }), xom({ korinadi: {} }), null, []]) expect(() => iyerarxiyaTekshir(x)).toThrow('kutilgan shaklda emas');
    keshJavob = () => Response.json({ ok: true });
    expect((await ierarxiyaOl(5))?.loyihalar).toHaveLength(1);
  });
});

describe('IyerarxiyaRoyxat', () => {
  it('yopish va ochish eslab qolinadi; razdel tugmasi obyekt ostida ochiladi', () => {
    const razdel = vi.fn(); const d = daraxtQur(obyektlar, m);
    const chiz = () => render(<IyerarxiyaRoyxat daraxt={d} joy="sinov" onTanla={() => {}} onRazdel={(o, r) => razdel(o.id, r)} />);
    chiz();
    expect(screen.getByText('Loyihasiz')).toBeTruthy(); expect(screen.getByText('Shartnomasiz')).toBeTruthy();
    fireEvent.click(screen.getByTestId('daraxt-razdel-och-100')); fireEvent.click(screen.getByTestId('daraxt-razdel-8'));
    expect(razdel).toHaveBeenCalledWith(100, 8);
    fireEvent.click(screen.getByTestId('daraxt-och-l:1'));
    expect(screen.queryByTestId('daraxt-obyekt-100')).toBeNull();
    cleanup(); chiz();
    expect(screen.queryByTestId('daraxt-obyekt-100')).toBeNull(); expect(screen.getByTestId('daraxt-obyekt-102')).toBeTruthy();
  });
  it('ko‘p obyektda loyihalar yopiq, tanlangan obyektniki ochiq', () => {
    const kop = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, nom: `Ob ${i + 1}`, loyiha_id: i < 10 ? 1 : 2 }));
    render(<IyerarxiyaRoyxat daraxt={daraxtQur(kop, { ...m, boglar: [] })} joy="kop" tanlangan={15} />);
    expect(screen.getByTestId('daraxt-och-l:1').getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('daraxt-obyekt-15').getAttribute('aria-current')).toBe('true');
  });
  it('jadval guruhlari qatorlarning o‘z saralashini saqlaydi va hech bir qatorni tashlamaydi', () => {
    let g: ReturnType<typeof useJadvalGuruhlari<(typeof obyektlar)[number], { o: number }>> = [];
    const Sinov = () => { g = useJadvalGuruhlari(daraxtQur(obyektlar, m), [{ o: 103 }, { o: 101 }, { o: 100 }, { o: 102 }], (q) => q.o, 'j'); return null; };
    render(<Sinov />);
    expect(g.map((x) => [x.loyiha, x.qatorlar.map((q) => q.o)])).toEqual([['Loyiha A', [100]], ['Loyiha A', [101]], ['Loyiha B', [102]], ['Loyihasiz', [103]]]);
  });
});

describe('IyerarxiyaTanlagich', () => {
  it('yo‘lni ko‘rsatadi, qidiradi, tanlaydi va oxirgisini eslab qoladi', async () => {
    const tanla = vi.fn();
    const v = render(<IyerarxiyaTanlagich obyektlar={obyektlar} kompaniyaId={5} qiymat={100} onTanla={tanla} yorliq="Obyekt" bosBolishi />);
    const tugma = screen.getByLabelText('Obyekt');
    await waitFor(() => expect(tugma.textContent).toContain('Loyiha A › Shartnoma №13 Bosh pudrat'));
    fireEvent.click(tugma);
    fireEvent.change(screen.getByLabelText('Loyiha, shartnoma, obyekt yoki razdel'), { target: { value: 'янги' } });
    fireEvent.click(screen.getByTestId('daraxt-obyekt-103'));
    expect(tanla).toHaveBeenCalledWith(103); expect(screen.queryByTestId('iyerarxiya-tanlagich')).toBeNull();
    fireEvent.click(tugma);
    expect(screen.getByTestId('tanlagich-oxirgi').textContent).toContain('Yangi');
    fireEvent.click(screen.getByTestId('tanlagich-bosh'));
    expect(tanla).toHaveBeenLastCalledWith(null);
    v.unmount();
  });
});

describe('Bosh va suhbatlar bo‘limlari', () => {
  it('suhbatlar guruhlanadi, tartib saqlanadi, hech biri tushib qolmaydi', () => {
    const r = [{ id: 1, turi: 'dm', kompaniya_id: null }, { id: 2, turi: 'guruh', kompaniya_id: 5 }, { id: 3, turi: 'guruh', kompaniya_id: null }, { id: 4, turi: 'dm', kompaniya_id: 5 }];
    expect(suhbatGuruhla(r).map((g) => [g.kod, g.elementlar.map((e) => e.id)])).toEqual([['kompaniya', [2]], ['shaxsiy', [1, 3, 4]]]);
    expect(suhbatGuruhla([])).toEqual([]);
  });
  it('qadalganlar alohida, suhbatlar takrorlanmaydi', () => {
    const o = { tur: 'obyekt' as const, kalit: 'o:1', vaqt: 1, obyekt: {} as never };
    const c = (id: string) => ({ tur: 'chat' as const, kalit: `c:${id}`, vaqt: 1, chat: id });
    const q = boshQismlari([c('a'), o, c('b')], ['c:a', 'o:1']);
    expect(q.qadalgan.map((x) => x.kalit)).toEqual(['c:a', 'o:1']); expect(q.suhbatlar.map((x) => x.kalit)).toEqual(['c:b']);
  });
});
