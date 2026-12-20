import { describe, expect, it } from 'vitest';
import { imzochiMatni, obyektImzoHolati, obyektImzoNomlari, profildanImzoOz, profildanImzoSukut, shartnomaImzoNomlari, shartnomaRahbarlari } from './obyekt-imzochi';
import type { ImzochiYozuv, ObyektImzochi } from '../api/obyekt-imzochi';

const yz = (o: Partial<ImzochiYozuv>): ImzochiYozuv => ({ daraja: 'obyekt', razdel_id: null, tashkilot: null, lavozim: null, fio: null, manba: 'ozi', tomon_kompaniya_id: 1, yangilangan_at: null, ...o });
const rol = (r: ObyektImzochi['rol'], effektiv: ImzochiYozuv | null): ObyektImzochi => ({ rol: r, effektiv, qatlamlar: { loyiha: null, obyekt: null, razdel: null }, yozish: { loyiha: false, obyekt: false, razdel: false } });

describe('obyekt imzochilari resolveri', () => {
  it('imzochiMatni: bo‘shlar tashlanadi, hammasi bo‘sh — null', () => {
    expect(imzochiMatni({ tashkilot: 'ABC MChJ', lavozim: ' ', fio: 'Aliyev A.' })).toBe('ABC MChJ, Aliyev A.');
    expect(imzochiMatni({ tashkilot: ' ', lavozim: null, fio: '' })).toBeNull();
    expect(imzochiMatni(null)).toBeNull();
  });

  it('ustunlik: obyekt/meros yozuvi > shartnoma tashkiloti > bo‘sh', () => {
    const n = obyektImzoNomlari({
      imzochilar: [rol('zakazchik', yz({ daraja: 'loyiha', tashkilot: 'Buyurtma MChJ', fio: 'Valiyev V.' })), rol('texnadzor', null)],
      shartnoma: { zakazchik: 'Shartnomadagi zakazchik', pudratchi: 'Shartnomadagi pudratchi', texnadzor: 'Nazorat MChJ' },
    });
    expect(n.zakazchik).toBe('Buyurtma MChJ, Valiyev V.');
    expect(n.pudratchi).toBe('Shartnomadagi pudratchi');
    expect(n.texnadzor).toBe('Nazorat MChJ');
    expect(n.subpudratchi).toBeUndefined();
  });

  it('tuzuvchi/tekshiruvchi faqat kompaniya sukutidan; kompaniyadagi eski tomon nomlari e‘tiborga olinmaydi', () => {
    const n = obyektImzoNomlari({ kompaniya: { zakazchik: 'ESKI', tuzuvchi: 'PTO Karimov', tekshiruvchi: ' ' } });
    expect(n).toEqual({ tuzuvchi: 'PTO Karimov' });
  });

  it('shartnoma tomoni + rahbar; o‘z tomonimizda profil rahbari; reestr hammasidan ustun', () => {
    const oz = { tashkilot: 'Biz MChJ', rahbar: 'Karimov K.', lavozim: 'Direktor' };
    const h = obyektImzoHolati({
      imzochilar: [rol('texnadzor', yz({ tashkilot: 'Nazorat', fio: 'Reestr R.' }))],
      shartnoma: { zakazchik: 'Z MChJ', pudratchi: 'Biz MChJ', texnadzor: 'Boshqa' },
      rahbarlar: { zakazchik: 'Valiyev V.', texnadzor: 'Shartnoma T.' }, oz, ozTomon: 'pudratchi',
    });
    expect(h.zakazchik).toEqual({ matn: 'Z MChJ, Valiyev V.', manba: 'shartnoma' });
    expect(h.pudratchi).toEqual({ matn: 'Biz MChJ, Direktor, Karimov K.', manba: 'shartnoma' });
    expect(h.texnadzor).toEqual({ matn: 'Nazorat, Reestr R.', manba: 'registr' });
  });

  it('shartnoma ham, reestr ham yo‘q: faqat o‘z tomonimiz profildan, boshqalari bo‘sh', () => {
    const h = obyektImzoHolati({ oz: { tashkilot: 'Biz MChJ', rahbar: 'Karimov K.' }, ozTomon: 'pudratchi' });
    expect(h).toEqual({ pudratchi: { matn: 'Biz MChJ, Karimov K.', manba: 'profil' } });
    expect(obyektImzoHolati({ oz: null, ozTomon: 'pudratchi' })).toEqual({});
  });

  it('profildanImzoOz/Sukut: yangi maydonlar bo‘lmasa ham ishlaydi', () => {
    expect(profildanImzoOz({ nom: 'B', toliq_nom: null, rahbar: ' Karimov K. ' })).toMatchObject({ tashkilot: 'B', rahbar: 'Karimov K.', lavozim: null });
    expect(profildanImzoSukut(profildanImzoOz({ nom: 'B', rahbar: 'Karimov K.', rahbar_lavozimi: 'Direktor', bosh_hisobchi: 'Hisobchi H.' })))
      .toEqual({ tuzuvchi: 'Direktor, Karimov K.', tekshiruvchi: 'Hisobchi H.' });
    expect(profildanImzoSukut(profildanImzoOz({ nom: 'B' }))).toBeNull();
  });

  it('shartnomaRahbarlari: rekvizit > kontragent (id, INN, nom)', () => {
    const l = { loyihalar: [], rollar: [], turlar: [], obyektlar: [{ id: 5, nom: 'O', loyiha_id: null, asosiy_shartnoma_id: 9 }],
      shartnomalar: [{ id: 9, loyiha_id: null, raqam: '1', nom: null, turi: null, asosiy: true, holat: 'faol', summa_bez_nds: null, nds: null, jami_nds_bilan: null, izoh: null, versiya: 1, obyektlar: [5],
        tomonlar: [{ rol: 'Buyurtmachi', nom: 'Z MChJ', inn: '111', kontragent_id: null }, { rol: 'Pudratchi', nom: 'P MChJ', inn: null, rekvizit: { rahbar: 'Rekvizit R.' } }] }] };
    const k = [{ id: 1, inn: '111', nom: 'Boshqa nom', rahbar: 'Valiyev V.' }, { id: 2, inn: null, nom: 'p mchj', rahbar: 'Kontragent K.' }];
    expect(shartnomaRahbarlari(l, 5, k)).toEqual({ zakazchik: 'Valiyev V.', pudratchi: 'Rekvizit R.' });
    expect(shartnomaRahbarlari(l, 5, null)).toEqual({ pudratchi: 'Rekvizit R.' });
  });

  it('shartnomaImzoNomlari: liniya yo‘q — bo‘sh', () => {
    expect(shartnomaImzoNomlari(null, 1)).toEqual({});
    const l = { loyihalar: [], rollar: [], turlar: [], obyektlar: [{ id: 5, nom: 'O', loyiha_id: null, asosiy_shartnoma_id: 9 }],
      shartnomalar: [{ id: 9, loyiha_id: null, raqam: '1', nom: null, turi: null, asosiy: true, holat: 'faol', summa_bez_nds: null, nds: null, jami_nds_bilan: null, izoh: null, versiya: 1, obyektlar: [5],
        tomonlar: [{ rol: 'Buyurtmachi', nom: 'Z MChJ', inn: null }, { rol: 'Pudratchi', nom: 'P MChJ', inn: null }] }] };
    expect(shartnomaImzoNomlari(l, 5)).toMatchObject({ zakazchik: 'Z MChJ', pudratchi: 'P MChJ' });
  });
});
