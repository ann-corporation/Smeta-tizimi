import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const m = vi.hoisted(() => ({ royxat: vi.fn(), ol: vi.fn(), manba: vi.fn(), tolov: vi.fn(), yarat: vi.fn(), tuzat: vi.fn(), holat: vi.fn(), dalil: vi.fn(), summa: vi.fn(), fayl: vi.fn(), toast: vi.fn() }));
vi.mock('../../api/t2-pretenziya', () => ({ pretenziyalarOl: m.royxat, pretenziyaOl: m.ol, pretenziyaManbaOl: m.manba, aktTolovlariOl: m.tolov, pretenziyaYarat: m.yarat, pretenziyaTuzat: m.tuzat, pretenziyaHolat: m.holat, pretenziyaDalil: m.dalil, pretenziyaSumma: m.summa }));
vi.mock('../../api/t2-shartnoma-hujjat', () => ({ shartnomaFaylYukla: m.fayl }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
import { ShartnomaPretenziya } from './ShartnomaPretenziya';
import { PretenziyaMuddat } from './PretenziyaMuddat';
import { dalilMalumot, type PretenziyaQator, type PretenziyaRoyxat } from '../../lib/pretenziya/model';
import { manbaNamuna, tafsilNamuna } from '../../lib/pretenziya/namuna.fixture';

const Q = (id: number, p: Partial<PretenziyaQator> = {}): PretenziyaQator => ({ id, shartnomaId: 9, shartnomaRaqam: 'T-9', obyekt: null, yonalish: 'bizdan', mavzu: 'sifat', tomon: 'ООО Т', raqam: null, matn: 'Брак', sana: '2026-12-10', javobMuddati: null, holat: 'ochiq', natija: null, javobSana: null, masul: null, kechikkan: false, yaqin: false, dalilSoni: 0, talab: null, talabQqs: null, qabul: null, qabulQqs: null, ...p });
const R = (p: Partial<PretenziyaRoyxat> = {}): PretenziyaRoyxat => ({ bugun: '2026-12-30', soni: 1, yopiqSoni: 0, kesilgan: false, summaKorinadi: true, yozish: true, qatorlar: [Q(7)], jami: [], ...p });
const ok = <T,>(data: T) => ({ ok: true as const, data });
beforeEach(() => { m.royxat.mockResolvedValue(ok(R())); m.ol.mockResolvedValue(ok(tafsilNamuna())); m.manba.mockResolvedValue(ok(manbaNamuna())); m.tolov.mockResolvedValue(ok({ akt: new Map(), subAkt: new Map(), bogsiz: 0 }));
  for (const k of ['yarat', 'tuzat', 'holat', 'dalil', 'summa'] as const) m[k].mockResolvedValue({ ok: true, id: 8, versiya: 3 }); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const chiz = (p: Partial<Parameters<typeof ShartnomaPretenziya>[0]> = {}) => render(<ShartnomaPretenziya kompaniyaId={1} shartnomaId={9} bugun="2026-12-30" ochiqId={7} {...p} />);
const bos = (nom: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nom }));
const yoz = (nom: string | RegExp, v: string) => fireEvent.change(screen.getByLabelText(nom), { target: { value: v } });

describe('pretenziyalar reestri', () => {
  it('yopiq bo‘lsa so‘rov yo‘q; ochilganda bir marta', async () => {
    chiz({ ochiqId: null }); expect(m.royxat).not.toHaveBeenCalled();
    const d = screen.getByTestId('shartnoma-pretenziya') as HTMLDetailsElement; d.open = true; fireEvent(d, new Event('toggle'));
    await screen.findByTestId('pretenziya-qator'); expect(m.royxat).toHaveBeenCalledTimes(1); expect(m.royxat).toHaveBeenCalledWith(1, 9);
  });
  it('jami: QQS siz va QQS bilan summalar alohida, umumiysi yo‘q; noma‘lum soni alohida; hammasi noma‘lum — raqam yo‘q; yo‘nalishlar qo‘shilmaydi', async () => {
    m.royxat.mockResolvedValue(ok(R({ jami: [{ yonalish: 'bizdan', holat: 'ochiq', soni: 4, talab: { siz: 1500, bilan: 1120 }, talabNomalum: 2, qabul: { siz: null, bilan: 560 }, qabulNomalum: 3 }, { yonalish: 'bizga', holat: 'ochiq', soni: 1, talab: { siz: null, bilan: null }, talabNomalum: 1, qabul: { siz: null, bilan: null }, qabulNomalum: 1 }] })));
    chiz(); const a = await screen.findByTestId('jami-bizdan-ochiq'), b = screen.getByTestId('jami-bizga-ochiq');
    expect(a.textContent).toMatch(/Javob kutilmoqda · 4.*1.500.*\(QQS siz\).*1.120.*\(QQS bilan\).*yana 2 tasida summa noma‘lum.*tan olingan: 560.*\(QQS bilan\)/); expect(a.textContent).not.toMatch(/2.620/); expect(b.textContent).toBe('Javob berishimiz kerak · 1summa noma‘lum');
    expect(screen.getByTestId('pretenziya-jami').textContent).toContain('qarz, to‘lov va buxgalteriya hisobiga kirmaydi');
  });
  it('moliya huquqi yo‘q: ro‘yxat, jami va kartada summa ham, «noma‘lum» ham yozilmaydi', async () => {
    m.royxat.mockResolvedValue(ok(R({ summaKorinadi: false, qatorlar: [Q(7), Q(8)], jami: [{ yonalish: 'bizdan', holat: 'ochiq', soni: 2, talab: { siz: null, bilan: null }, talabNomalum: 0, qabul: { siz: null, bilan: null }, qabulNomalum: 0 }] })));
    m.ol.mockResolvedValue(ok(tafsilNamuna({}, { summaKorinadi: false, summaYozish: false })));
    chiz(); expect((await screen.findByTestId('summa-yashirin')).textContent).toContain('moliya huquqi'); expect(screen.getByTestId('shartnoma-pretenziya').textContent).not.toContain('summa noma‘lum');
    expect(screen.queryByRole('button', { name: 'Summani yozish' })).toBeNull(); expect(m.tolov).not.toHaveBeenCalled();
  });
  it('muddat: o‘tgan, yaqin va belgilanmagan ajratiladi; javob berilganida belgi yo‘q', async () => {
    m.royxat.mockResolvedValue(ok(R({ soni: 5, kesilgan: true, qatorlar: [Q(1, { kechikkan: true, javobMuddati: '2026-12-20' }), Q(2, { yaqin: true, javobMuddati: '2026-12-31' }), Q(3), Q(4, { holat: 'javob_berildi', javobMuddati: '2026-12-01' })] })));
    chiz({ ochiqId: 99 }); const b = await screen.findAllByTestId('muddat'); expect(b).toHaveLength(3);
    expect(b[0].textContent).toContain('javob muddati o‘tgan'); expect(b[0].className).toContain('danger'); expect(b[1].className).toContain('warn'); expect(b[2].textContent).toBe('javob muddati belgilanmagan');
    expect(screen.getByText('1 ta muddati o‘tgan')).toBeTruthy(); expect(screen.getByText('Oxirgi 4 tasi ko‘rsatildi, jami 5 ta.')).toBeTruthy();
  });
  it('reestr serverda yo‘q — sababi aytiladi, «yozilmagan» deyilmaydi', async () => {
    m.royxat.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }); chiz();
    expect((await screen.findByRole('alert')).textContent).toBe('Pretenziyalar reestri serverda hali yoqilmagan.'); expect(screen.queryByText(/pretenziya yozilmagan/)).toBeNull(); expect(screen.queryByRole('button', { name: 'Pretenziya qo‘shish' })).toBeNull();
  });
  it('yangi qoralama: yagona qarshi tomon oldindan; xatodan keyin qayta bosish — o‘sha operation_id', async () => {
    const onOzgardi = vi.fn(); m.yarat.mockResolvedValueOnce({ ok: false, code: 'SERVER', error: 'x' }); m.royxat.mockResolvedValue(ok(R({ qatorlar: [], soni: 0 })));
    chiz({ ochiqId: null, onOzgardi }); const d = screen.getByTestId('shartnoma-pretenziya') as HTMLDetailsElement; d.open = true; fireEvent(d, new Event('toggle'));
    fireEvent.click(await screen.findByRole('button', { name: 'Pretenziya qo‘shish' })); await screen.findByTestId('pretenziya-forma');
    expect((screen.getByLabelText('Qarshi tomon') as HTMLSelectElement).value).toBe('ООО Субподряд'); expect(screen.queryByLabelText('Topshirilgan sana')).toBeNull(); expect(screen.queryByRole('option', { name: /ООО Мы/ })).toBeNull();
    bos('Qoralamani saqlash'); expect(m.yarat).not.toHaveBeenCalled(); expect(m.toast).toHaveBeenLastCalledWith('Pretenziya mavzusini tanlang.', 'danger');
    yoz('Mavzu', 'sifat'); yoz(/^Nima buzilgan/, 'Брак бетона'); bos('Qoralamani saqlash'); await waitFor(() => expect(m.toast).toHaveBeenLastCalledWith('x', 'danger')); bos('Qoralamani saqlash');
    await waitFor(() => expect(m.yarat).toHaveBeenCalledTimes(2)); const [a, b] = m.yarat.mock.calls.map((c) => c[0]); expect(a.operationId).toBe(b.operationId);
    expect(b).toMatchObject({ kompaniyaId: 1, shartnomaId: 9, malumot: { yonalish: 'bizdan', mavzu: 'sifat', tomon_nom: 'ООО Субподряд', tomon_rol: 'Subpudratchi', matn: 'Брак бетона', sana: null } });
    await waitFor(() => expect(m.ol).toHaveBeenCalledWith(1, 8)); expect(onOzgardi).toHaveBeenCalled();
  });
  it('shartnomada faqat o‘zimiz yozilgan: shakl ochilmaydi, sababi aytiladi', async () => {
    const s = manbaNamuna().shartnomalar[0]; m.manba.mockResolvedValue(ok(manbaNamuna({ shartnomalar: [{ ...s, tomonlar: [s.tomonlar[0]] }] }))); chiz({ ochiqId: 99 });
    fireEvent.click(await screen.findByRole('button', { name: 'Pretenziya qo‘shish' })); await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringContaining('qarshi tomon yozilmagan'), 'warn')); expect(screen.queryByTestId('pretenziya-forma')).toBeNull();
  });
  it('kelgan pretenziya: kelgan sana shart', async () => {
    chiz({ ochiqId: 99 }); fireEvent.click(await screen.findByRole('button', { name: 'Pretenziya qo‘shish' })); await screen.findByTestId('pretenziya-forma');
    fireEvent.click(screen.getByLabelText('Bizga kelgan')); yoz('Mavzu', 'tolov_kechikishi'); yoz(/^Nima buzilgan/, 'Просрочка'); bos('Kelgan pretenziyani saqlash'); expect(m.toast).toHaveBeenLastCalledWith('Sanani kiriting.', 'danger');
    yoz('Kelgan sana', '2026-12-28'); bos('Kelgan pretenziyani saqlash'); await waitFor(() => expect(m.yarat).toHaveBeenCalled()); expect(m.yarat.mock.calls[0][0].malumot).toMatchObject({ yonalish: 'bizga', sana: '2026-12-28' });
  });
});

describe('pretenziya kartasi', () => {
  const karta = async (...a: Parameters<typeof tafsilNamuna>) => { m.ol.mockResolvedValue(ok(tafsilNamuna(...a))); chiz(); return screen.findByTestId('pretenziya-karta'); };
  it('qoralama: topshirilgan sana qo‘lda; kelajak va muddatdan keyingi sana rad etiladi; tizim yubormasligi yozilgan', async () => {
    await karta({ holat: 'qoralama', sana: null }); bos('Topshirildi deb belgilash'); const f = await screen.findByTestId('amal-forma'); expect(f.textContent).toContain('Tizim xatni yubormaydi');
    bos('Saqlash'); expect(m.toast).toHaveBeenLastCalledWith('Sanani kiriting.', 'danger'); yoz('Topshirilgan sana', '2026-12-31'); bos('Saqlash'); expect(m.toast).toHaveBeenLastCalledWith('Sana kelajakda bo‘lishi mumkin emas.', 'danger');
    yoz('Topshirilgan sana', '2026-12-25'); bos('Saqlash'); expect(m.toast).toHaveBeenLastCalledWith('Javob muddati pretenziya sanasidan oldin.', 'danger'); expect(m.holat).not.toHaveBeenCalled();
    yoz('Javob muddati', '2027-01-10'); bos('Saqlash'); await waitFor(() => expect(m.holat).toHaveBeenCalledTimes(1));
    expect(m.holat.mock.calls[0][0]).toMatchObject({ id: 7, versiya: 2, amal: 'topshir', malumot: { sana: '2026-12-25', javob_muddati: '2027-01-10', raqam: '12' }, sabab: null });
  });
  it('javob: natija shart; yozilgan javobni tuzatish — sabab bilan', async () => {
    await karta(); bos('Javobni yozish'); await screen.findByTestId('amal-forma'); bos('Saqlash'); expect(m.toast).toHaveBeenLastCalledWith('Javob natijasini tanlang.', 'danger');
    yoz('Javob natijasi', 'qisman'); yoz('Javob sanasi', '2026-12-09'); bos('Saqlash'); expect(m.toast).toHaveBeenLastCalledWith('Javob sanasi pretenziya sanasidan oldin.', 'danger');
    yoz('Javob sanasi', '2026-12-15'); bos('Saqlash'); await waitFor(() => expect(m.holat).toHaveBeenCalledTimes(1)); expect(m.holat.mock.calls[0][0]).toMatchObject({ amal: 'javob', malumot: { natija: 'qisman', sana: '2026-12-15' }, sabab: null });
    cleanup(); m.holat.mockClear(); await karta({ holat: 'javob_berildi', natija: 'qisman', javobSana: '2026-12-15' }); bos('Javobni tuzatish'); await screen.findByTestId('amal-forma'); bos('Saqlash'); expect(m.holat).not.toHaveBeenCalled(); expect(m.toast).toHaveBeenLastCalledWith('Sababini yozing (kamida 3 belgi).', 'danger');
  });
  it('yopilgan: faqat qayta ochish; ruxsatsiz: birorta amal yo‘q; bekor: xat loyihasi ham yo‘q', async () => {
    await karta({ holat: 'yopildi' }, { yozish: true }); expect(screen.getByRole('button', { name: 'Qayta ochish' })).toBeTruthy(); for (const n of ['Tuzatish', 'Bekor qilish', 'Dalil qo‘shish', 'Summani yozish']) expect(screen.queryByRole('button', { name: n })).toBeNull();
    cleanup(); await karta({}, { yozish: false, summaYozish: false }); for (const n of ['Javobni yozish', 'Tuzatish', 'Bekor qilish', 'Dalil qo‘shish', 'Summani yozish']) expect(screen.queryByRole('button', { name: n })).toBeNull();
    cleanup(); m.ol.mockResolvedValue(ok(tafsilNamuna({ holat: 'bekor' }))); chiz({ onXat: vi.fn() }); await screen.findByTestId('pretenziya-karta'); expect(screen.queryByRole('button', { name: 'Xat loyihasi' })).toBeNull();
  });
  it('xat loyihasi qayddan to‘ladi, hech narsa yozilmaydi', async () => {
    const onXat = vi.fn(); chiz({ onXat }); await screen.findByTestId('pretenziya-karta'); bos('Xat loyihasi');
    expect(onXat).toHaveBeenCalledWith({ id: 7, tomonNom: 'ООО Субподряд', maydon: { prRaqam: '12', prSana: '2026-12-10', buzilish: 'Нарушен срок работ', talab: 'Устранить отставание', javobSana: '2026-12-20' } }); expect(m.holat).not.toHaveBeenCalled();
  });
  it('shartnoma bekor qilingan: ochiq pretenziya tuzatiladi, javobi yoziladi; yangisi ochilmaydi', async () => {
    const s = manbaNamuna().shartnomalar[0]; m.manba.mockResolvedValue(ok(manbaNamuna({ shartnomalar: [{ ...s, bekor: true, obyektlar: [] }] }))); await karta();
    bos('Tuzatish'); const f = await screen.findByTestId('pretenziya-forma'); expect((within(f).getByLabelText('Obyekt (ixtiyoriy)') as HTMLSelectElement).selectedOptions[0].textContent).toBe('O-5'); // uzilgan obyekt «butun shartnoma» ga aylanmaydi
    yoz(/^Nima buzilgan/, 'Исправленный текст'); yoz('Tuzatish sababi', 'опечатка'); bos('Tuzatishni saqlash'); await waitFor(() => expect(m.tuzat).toHaveBeenCalledTimes(1)); expect(m.tuzat.mock.calls[0][0].malumot).toMatchObject({ obyekt_id: 5, matn: 'Исправленный текст' });
    await waitFor(() => expect(screen.queryByTestId('pretenziya-forma')).toBeNull()); bos('Javobni yozish'); await screen.findByTestId('amal-forma'); bos('Orqaga');
    m.toast.mockClear(); bos('Pretenziya qo‘shish'); await waitFor(() => expect(m.toast).toHaveBeenCalledWith('Shartnoma bekor qilingan: unga yangi pretenziya yozilmaydi.', 'warn')); expect(screen.queryByTestId('pretenziya-forma')).toBeNull();
  });
  it('shartnoma manbada kelmasa: shakl yo‘q, lekin tugmalar ham yo‘qolmaydi', async () => {
    m.manba.mockResolvedValue(ok(manbaNamuna({ shartnomalar: [] }))); await karta(); bos('Tuzatish'); await waitFor(() => expect(m.toast).toHaveBeenCalled());
    expect(screen.queryByTestId('pretenziya-forma')).toBeNull(); for (const n of ['Tuzatish', 'Javobni yozish', 'Bekor qilish']) expect(screen.getByRole('button', { name: n })).toBeTruthy();
  });
  it('boshqa obyekt: karta — sababi aytiladi; dalil — «boshqa obyekt», olib bo‘lmaydi; ro‘yxatda soni', async () => {
    m.royxat.mockResolvedValue(ok(R({ qatorlar: [], soni: 0, yopiqSoni: 2 }))); await karta({}, { dalillar: [{ id: 1, tur: 'akt', manbaId: 4, malumot: dalilMalumot({ yopiq: true }) }, { id: 2, tur: 'foto', manbaId: 5, malumot: dalilMalumot({ sana: '2026-12-02' }) }] });
    const q = screen.getAllByTestId('dalil'); expect(q[0].textContent).toBe('boshqa obyekt'); expect(within(q[1]).getByRole('button', { name: 'Olish' })).toBeTruthy();
    expect(screen.getByTestId('pretenziya-yopiq').textContent).toContain('Yana 2 ta pretenziya'); expect(screen.queryByText(/pretenziya yozilmagan/)).toBeNull();
    cleanup(); m.ol.mockResolvedValue({ ok: false, code: 'DOIRA_YOQ', error: 'x' }); chiz(); expect(await screen.findByText('Bu obyekt sizga biriktirilmagan.')).toBeTruthy();
  });
  it('fayl yuklandi, biriktirish yiqildi — fayl yo‘qolmagani aytiladi; saqlashdan keyin manba qayta o‘qiladi', async () => {
    m.fayl.mockResolvedValue({ ok: true, documentId: 77 }); m.dalil.mockResolvedValueOnce({ ok: false, code: 'SERVER', error: 'uzildi' }); await karta();
    const yukla = () => fireEvent.change(screen.getByLabelText('Fayl yuklash'), { target: { files: [new File(['x'], 'javob.pdf')] } });
    yukla(); await waitFor(() => expect(m.toast).toHaveBeenLastCalledWith(expect.stringContaining('dalilga biriktirilmadi'), 'warn'));
    bos('Javobni yozish'); await screen.findByTestId('amal-forma'); bos('Orqaga'); expect(m.manba).toHaveBeenCalledTimes(1);
    yukla(); await waitFor(() => expect(m.dalil).toHaveBeenCalledTimes(2)); await waitFor(() => expect(m.ol).toHaveBeenCalledTimes(2));
    bos('Javobni yozish'); await screen.findByTestId('amal-forma'); expect(m.manba).toHaveBeenCalledTimes(2);   // yangi fayl javob fayli tanlovida chiqadi
    m.fayl.mockRejectedValueOnce(new Error('tarmoq')); yukla(); await waitFor(() => expect(m.toast).toHaveBeenLastCalledWith('javob.pdf: tarmoq', 'danger')); expect(screen.getByLabelText('Fayl yuklash')).toHaveProperty('disabled', false);
  });
  it('eskirgan versiya: xabar va qayta o‘qish', async () => {
    m.holat.mockResolvedValue({ ok: false, code: 'STALE_VERSION', error: 'x' }); await karta(); bos('Bekor qilish'); await screen.findByTestId('amal-forma'); yoz('Sababi', 'ошибка'); bos('Saqlash'); await waitFor(() => expect(m.ol).toHaveBeenCalledTimes(2)); expect(m.toast.mock.calls[0][0]).toContain('shu orada o‘zgargan');
  });

  it('summa: noma‘lum — 0 emas; asos shart; tan olingan summa faqat javobdan keyin; o‘zgartirish sabab bilan', async () => {
    await karta(); expect(screen.getByTestId('summa-talab').textContent).toContain('noma‘lum'); expect(screen.getByTestId('summa-talab').textContent).not.toMatch(/\d/); expect(within(screen.getByTestId('summa-qabul')).queryByRole('button')).toBeNull(); expect(screen.getByTestId('pretenziya-summa').textContent).toContain('tizim jarimani hisoblamaydi');
    bos('Summani yozish'); bos('Summani saqlash'); expect(m.toast).toHaveBeenLastCalledWith('Summani musbat son bilan yozing.', 'danger'); yoz(/^Talab summasi/, '1500000');
    const qqs = within(screen.getByRole('radiogroup', { name: 'Summada QQS' })).getAllByRole('radio') as HTMLInputElement[]; expect(qqs.map((x) => x.checked)).toEqual([false, false]); for (const x of qqs) expect(x.closest('label')!.className).toContain('min-h-[44px]');
    bos('Summani saqlash'); expect(m.toast).toHaveBeenLastCalledWith('Summa QQS bilanmi yoki QQS sizmi — tanlang.', 'danger'); fireEvent.click(screen.getByLabelText('QQS siz')); bos('Summani saqlash'); expect(m.toast).toHaveBeenLastCalledWith(expect.stringContaining('Summa asosini'), 'danger');
    yoz(/^Asosi/, 'п. 7.2'); bos('Summani saqlash'); await waitFor(() => expect(m.summa).toHaveBeenCalledTimes(1)); expect(m.summa.mock.calls[0][0]).toMatchObject({ versiya: 2, tur: 'talab', summa: 1500000, qqs: 'siz', asos: 'п. 7.2', sabab: null });
    cleanup(); m.summa.mockClear(); await karta({ talabSumma: 100, talabQqs: 'bilan', talabAsos: 'п. 7.2', natija: 'qisman', holat: 'javob_berildi' }); expect(within(screen.getByTestId('summa-qabul')).getByRole('button')).toBeTruthy();
    expect(screen.getByTestId('summa-talab').textContent).toContain('(QQS bilan)'); bos('O‘zgartirish'); expect((screen.getByLabelText('QQS bilan') as HTMLInputElement).checked).toBe(true); bos('«Noma‘lum» qilish'); expect(m.summa).not.toHaveBeenCalled(); yoz('O‘zgartirish sababi', 'ошибка'); bos('«Noma‘lum» qilish'); await waitFor(() => expect(m.summa).toHaveBeenCalled()); expect(m.summa.mock.calls[0][0]).toMatchObject({ summa: null, qqs: null, asos: null, sabab: 'ошибка' });
  });

  it('dalillar: bekor yozuv va topilmagan manba aytiladi; aktga bog‘lanmagan to‘lov bo‘lsa «to‘lanmagan» isbotlanmaydi', async () => {
    m.tolov.mockResolvedValue(ok({ akt: new Map([[4, { holat: 'tolov_yoq', f3: 112, tolangan: 0 }]]), subAkt: new Map(), bogsiz: 2 }));
    await karta({}, { dalillar: [{ id: 1, tur: 'prostoy', manbaId: 11, malumot: dalilMalumot({ sana: '2026-12-02', soat: 3.5, amalda: false }) }, { id: 2, tur: 'akt', manbaId: 4, malumot: dalilMalumot({ raqam: '4', oy: '2026-11-01' }) }, { id: 3, tur: 'foto', manbaId: 5, malumot: null }] });
    const q = screen.getAllByTestId('dalil').map((x) => x.textContent); expect(q[0]).toContain('3,5 soat'); expect(q[0]).toContain('yozuv keyin bekor qilingan'); expect(q[2]).toContain('yozuv topilmadi');
    expect((await screen.findByTestId('akt-tolov')).textContent).toBe('Aktga bog‘langan to‘lov yozilmagan · shartnomada aktga bog‘lanmagan 2 ta to‘lov bor, akt to‘langan bo‘lishi mumkin');
    fireEvent.click(within(screen.getAllByTestId('dalil')[0]).getByRole('button', { name: 'Olish' })); bos('Dalilni olish'); expect(m.dalil).not.toHaveBeenCalled(); yoz('Olish sababi', 'лишнее'); bos('Dalilni olish'); await waitFor(() => expect(m.dalil).toHaveBeenCalled()); expect(m.dalil.mock.calls[0][0]).toMatchObject({ id: 7, olish: [1], sabab: 'лишнее' });
  });
  it('dalil tanlash: ruxsatsiz tur — «ruxsat yo‘q», bo‘sh tur — 0; biriktirilgani qayta chiqmaydi', async () => {
    m.manba.mockResolvedValue(ok(manbaNamuna({ dalillar: { ...manbaNamuna().dalillar, akt: [], prostoy: [{ id: 11, malumot: dalilMalumot({ soat: 1 }) }, { id: 12, malumot: dalilMalumot({ soat: 2 }) }] } })));
    await karta({}, { dalillar: [{ id: 1, tur: 'prostoy', manbaId: 11, malumot: dalilMalumot({ soat: 1 }) }] }); bos('Dalil qo‘shish');
    expect((await screen.findByTestId('nomzod-foto')).textContent).toContain('ko‘rishga ruxsat yo‘q'); expect(screen.getByTestId('nomzod-akt').querySelector('summary')!.textContent).toMatch(/· 0$/);
    const q = within(screen.getByTestId('nomzod-prostoy')).getAllByRole('checkbox', { hidden: true }); expect(q).toHaveLength(1); fireEvent.click(q[0]); bos(/^Biriktirish/); await waitFor(() => expect(m.dalil).toHaveBeenCalled()); expect(m.dalil.mock.calls[0][0].qosh).toEqual([{ tur: 'prostoy', id: 12 }]);
  });
});

describe('kompaniya bo‘yicha javob muddatlari', () => {
  const chizM = (onOch = vi.fn()) => { render(<PretenziyaMuddat kompaniyaId={1} yangila={0} onOch={onOch} />); return onOch; };
  it('faqat o‘tgan va yaqinlari; bosilsa shartnoma va pretenziya ochiladi', async () => {
    m.royxat.mockResolvedValue(ok(R({ qatorlar: [Q(1, { kechikkan: true, javobMuddati: '2026-12-20' }), Q(2)] }))); const f = chizM(); const q = await screen.findAllByTestId('pretenziya-qator'); expect(q).toHaveLength(1); expect(m.royxat).toHaveBeenCalledWith(1, null); fireEvent.click(q[0]); expect(f).toHaveBeenCalledWith({ shartnomaId: 9, id: 1 });
  });
  it('Hujjat aylanishidagi ko‘rinish: javob kutilayotgan hammasi, kesilgani aytiladi', async () => {
    m.royxat.mockResolvedValue(ok(R({ soni: 201, kesilgan: true, qatorlar: [Q(1, { kechikkan: true, javobMuddati: '2026-12-20' }), Q(2)] }))); render(<PretenziyaMuddat kompaniyaId={1} hammasi onOch={vi.fn()} />);
    expect(await screen.findAllByTestId('pretenziya-qator')).toHaveLength(2); expect(screen.getByRole('heading').textContent).toBe('Javob kutilayotgan pretenziyalar · 201'); expect(screen.getByText('2 tasi ko‘rsatildi, jami 201 ta.')).toBeTruthy();
  });
  it('yo‘q yoki reestr yoqilmagan — chiqmaydi; o‘qib bo‘lmasa — aytiladi', async () => {
    m.royxat.mockResolvedValue({ ok: false, code: 'FUNKSIYA_YOQ', error: 'x' }); chizM(); await waitFor(() => expect(m.royxat).toHaveBeenCalled()); await Promise.resolve(); expect(screen.queryByTestId('pretenziya-muddat-xato')).toBeNull(); expect(screen.queryByTestId('pretenziya-muddat')).toBeNull(); cleanup();
    m.royxat.mockResolvedValue({ ok: false, code: 'TARMOQ', error: 'x' }); chizM(); expect(await screen.findByTestId('pretenziya-muddat-xato')).toBeTruthy();
  });
});
