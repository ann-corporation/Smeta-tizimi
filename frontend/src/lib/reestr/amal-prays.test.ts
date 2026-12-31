/** «prays.narx» amali: nomzod, oldindan ko'rish (eski → yangi), tasdiqsiz yozilmaydi, qolgan maydonlar o'zgarmaydi. Sintetik ma'lumot. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ ol: vi.fn(), saqla: vi.fn() }));
vi.mock('../../api/t2-yetkazuvchi', () => ({ praysOl: m.ol, praysSaqla: m.saqla }));
import { AMAL_MAP } from './amal';
import { IJROCHILAR_TOMONLAR } from './amal-ijro-tomonlar';
import { amalKeshTozala, amalTopish, bajar, holatAsync, javobQabul, korinish, narxAjrat, narxJavob, sessiyaBosh, type AmalKontekst } from './amal-motor';

const ctx: AmalKontekst = { kompaniyaId: 7, obyektId: null, obyektlar: [], shartnomalar: [], permissions: ['supply.offer'], superadmin: false, bugun: new Date(2026, 11, 28) };
const amal = AMAL_MAP.get('prays.narx')!;
const ij = IJROCHILAR_TOMONLAR['prays.narx'];
const Q = (id: number, nom: string, narx: number | null) => ({ id, nom, birlik: 'т', narx, qqs_foiz: 12, zaxira: 40, yetkazish: 'franko' });
beforeEach(() => { amalKeshTozala(); m.ol.mockReset().mockResolvedValue({ ok: true, qatorlar: [Q(1, 'Цемент М400', 900), Q(2, 'Qum', 100), Q(3, 'Armatura d12', null), Q(4, 'Shag‘al', 50)] }); m.saqla.mockReset().mockResolvedValue({ ok: true, soni: 1 }); });

describe('prays.narx', () => {
  it.each(['Sement M400 prays narxini 1200 ga o‘zgartir', 'изменить цену в прайсе на цемент М400 1200', 'update price list item sement m400 1200'])('buyruq taniladi: %s', (s) => {
    const x = amalTopish(s);
    expect(x?.tur === 'aniq' && x.amal.kalit).toBe('prays.narx');
  });
  it('oldindan ko‘rish eski va yangi narxni aytadi; tasdiqsiz yozilmaydi; faqat narx o‘zgaradi', async () => {
    const s = sessiyaBosh(amal, 'Sement M400 prays narxini 1200 ga o‘zgartir', ctx, '11111111-1111-4111-8111-111111111111');
    expect((await holatAsync(amal, s, ctx, ij)).tur).toBe('tayyor');
    const k = korinish(amal, s, ctx, ij).matn.replace(/[\s\u00a0\u202f]/g, '');
    expect(k).toContain('hozir900so‘m'); expect(k).toContain('Yanginarx:1200so‘m');
    await expect(bajar(amal, s, { karta: false, ikkinchi: false }, ctx, ij)).rejects.toThrow();
    expect(m.saqla).not.toHaveBeenCalled();
    expect((await bajar(amal, s, { karta: true, ikkinchi: false }, ctx, ij)).ok).toBe(true);
    expect(m.saqla).toHaveBeenCalledWith(7, [{ nom: 'Цемент М400', birlik: 'т', narx: 1200, qqs_foiz: 12, zaxira: 40, yetkazish: 'franko' }], s.id);
  });
  it.each([
    ['Sement prays narxini 1200 ga o‘zgartir', 1200], ['narxini 900 dan 1200 ga', 1200], ['narxini 1 150 000 ga', 1_150_000], ['narxini 1,5 mln so‘m qil', 1_500_000], ['narxini 985 ming so‘m', 985_000],
    ['цена на цемент 1200 сум', 1200], ['изменить цену до 1200', 1200], ['narxini 12,50 ga', 12.5],
    ['Sement narxini 985,000 ga', null], ['Sement narxini 1.150 ga', null], ['Armatura 12 mm prays narxini o‘zgartir', null], ['изменить цену арматура 12', null],
    ['Armatura 12 120 000 so‘m', null], ['Armatura 12 1200 ga', null], ['Sement M400 narxini o‘zgartir', null], ['narxini 5 ga yoki 7 ga', null], ['12 gacha arzon', null],
    ['Sement narxini 2 mln 500 ming so‘m qil', null], ['narxini 2 mln va 500 ming so‘m qil', null], ['narxini ikki million 500 ming so‘m qil', null], ['Armatura 12 ga narxini o‘zgartir', null], ['Armatura 12 ga prays narxini 1200 ga o‘zgartir', null],
    ['Sement narxini 500 so‘mga oshir', null], ['Sement narxini 500 so‘mga ko‘tar', null], ['Sement narxini 1200 ga tushir', null], ['narxini 10 foizga oshir', null], ['увеличить цену на цемент на 500 сум', null], ['снизить цену до 1200', null], ['narxini 5% ga', null],
    ['Sement narxiga 500 so‘m qo‘sh', null], ['Sement narxidan 500 so‘m ayir', null], ['Sementni 500 so‘mga qimmat qil', null], ['цемент дороже на 500 сум', null], ['цемент дешевле на 500 сум', null],
    ['Truba 32 ga prays 1200', null], ['Qo‘shimcha armatura narxini 1200 ga o‘zgartir', 1200], ['добавка для бетона цена 1200 сум', 1200],
    ['Tushirgich narxini 1200 ga', null], ['Oshxona plitasi narxini 1200 ga o‘zgartir', 1200], ['narxini 2 mln so‘m qil', 2_000_000],
  ])('narx taxmin qilinmaydi: %s → %s', (s, n) => { expect(narxAjrat(s)).toBe(n); });
  it('savolga javob: butun yozuv bitta narx; «985,000» qaytariladi', async () => {
    expect([narxJavob('1 150 000 so‘m'), narxJavob('985 ming'), narxJavob('1200'), narxJavob('985,000'), narxJavob('12 mm 1200'), narxJavob('Armatura 12')]).toEqual([1_150_000, 985_000, 1200, null, null, null]);
    const s = sessiyaBosh(amal, 'Armatura d12 prays narxini o‘zgartir', ctx);
    expect(await holatAsync(amal, s, ctx, ij)).toMatchObject({ tur: 'savol', param: 'narx' });
    const j = javobQabul(amal, s, '985,000', ctx); expect(j.ok).toBe(false); expect(!j.ok && j.matn).toContain('ming yoki o‘nli');
    expect(javobQabul(amal, s, '985000', ctx).ok).toBe(true); expect(s.params.narx).toBe(985_000);
  });
  it('nom aytilmagan — tasodifiy mahsulot taklif qilinmaydi; narx aytilmagan — so‘raladi; ruxsatsiz — yo‘q', async () => {
    expect((await holatAsync(amal, sessiyaBosh(amal, 'prays narxini o‘zgartir', ctx), ctx, ij)).tur).toBe('topilmadi');
    expect(await holatAsync(amal, sessiyaBosh(amal, 'qum prays narxini o‘zgartir', ctx), ctx, ij)).toMatchObject({ tur: 'savol', param: 'narx' });
    const yoq = { ...ctx, permissions: ['fakt.read'] };
    expect((await holatAsync(amal, sessiyaBosh(amal, 'qum prays narxini 5 qil', yoq), yoq, ij)).tur).toBe('ruxsatYoq');
  });
});
