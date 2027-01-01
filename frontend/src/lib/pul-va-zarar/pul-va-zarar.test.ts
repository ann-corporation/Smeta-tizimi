import { describe, expect, it } from 'vitest';
import { kunlarSoni, qotganHisobla } from './qotgan';
import { koprik, trendHisobla, zararHisobla } from './zarar';
import { BUGUN, obyektA, obyektB, obyektC, qotganNamuna, zararNamuna } from './namuna.fixture';
import { ayirma2, yigindi2 } from '../hisob-yadro';

const tekis = (s: string | null) => (s ?? '').replace(/\u00a0/g, ' ');

describe('pul qayerda qotgan (docs/PUL_VA_ZARAR.md misoli)', () => {
  it('buyurtmachidan olinmagan 120 + 120 + 112/1,12 = 340; ombor 225; avans jamiga qo‘shilmaydi', () => {
    const n = qotganHisobla(qotganNamuna(), BUGUN);
    expect(n.buyurtmachida).toBe(340); expect(n.ozimizda).toBe(225);
    expect(n.joylar.map((j) => j.summa)).toEqual([120, 120, 100, 225, null]);
    expect(n.joylar[4].qqsBilan).toBe(33.6);
    expect(tekis(n.bosh)).toBe('Buyurtmachidan hali olinmagan pul: 340 so‘m (QQS siz).');
    expect(tekis(n.ikkinchi)).toContain('Subpudratda aktsiz avans: 34 so‘m (QQS bilan).');
  });
  it('F-3 siz F-2 ga kelgan to‘lov olinmagan puldan ayiriladi: 120 dan 44,8 QQS bilan = 40, qoldi 80', () => {
    const x = qotganNamuna(); x.f3siz.oldindan = { ustamali: 40, qqs_bilan: 44.8, soni: 1, nomalum_soni: 0 };
    const eski = qotganHisobla(qotganNamuna(), BUGUN), n = qotganHisobla(x, BUGUN);
    expect(n.joylar[1].summa).toBe(80); expect(n.joylar[1].yalpi).toBe(120); expect(n.buyurtmachida).toBe(300);
    expect(tekis(n.joylar[1].malumot ?? '')).toContain('shundan 40 so‘m buyurtmachidan kelgan (QQS bilan 45 so‘m)');
    expect(n.joylar[1].toliqEmas).toBe(eski.joylar[1].toliqEmas); expect(n.joylar[1].izohlar).toEqual(eski.joylar[1].izohlar); // tushuntirish ogohlantirish emas
    x.f3siz.oldindan = { ustamali: 120, qqs_bilan: 134.4, soni: 1, nomalum_soni: 0 }; expect(qotganHisobla(x, BUGUN).joylar[1].summa).toBe(0);
    x.f3siz.oldindan = { ustamali: 0, qqs_bilan: 0, soni: 0, nomalum_soni: 1 };
    const k = qotganHisobla(x, BUGUN); expect(k.joylar[1].summa).toBe(120); expect(k.joylar[1].toliqEmas).toBe(true); expect(k.joylar[1].izohlar.join()).toContain('ayirilmadi');
  });
  it('har joyda yosh, bitta ish va obyektga olib boradigan havola', () => {
    const n = qotganHisobla(qotganNamuna(), BUGUN);
    expect(n.joylar.map((j) => j.kun)).toEqual([28, 33, 52, 109, 109]);
    expect(n.joylar.map((j) => j.yol)).toEqual(['/admin/f2-tayyorlash?obyekt=1', '/admin/nakopitelniy?obyekt=1', '/admin/qarzdorlik', '/admin/m29?obyekt=1', '/admin/subpudrat']);
    expect(n.birinchi?.yol).toBe('/admin/f2-tayyorlash?obyekt=1');
    const x = qotganNamuna(); x.f2siz.ustamali = 0; x.f2siz.soni = 0; x.f3siz.ustamali = 0; x.f3siz.soni = 0; x.tolanmagan.shartnomalar = [];
    expect(qotganHisobla(x, BUGUN).birinchi?.yol).toBe('/admin/m29?obyekt=1');
  });
  it('narxsiz material — null va izoh, 0 emas; to‘liq emasligi aytiladi', () => {
    const n = qotganHisobla(qotganNamuna(), BUGUN);
    expect(n.joylar[3].top[2].summa).toBeNull(); expect(n.joylar[3].top[2].izoh).toBe('8 кг · C · narxi kiritilmagan');
    expect(n.ogoh).toContain('to‘liq emas');
  });
  it('QQS foizi noma’lum shartnoma QQS siz jamiga kirmaydi', () => {
    const x = qotganNamuna(); x.tolanmagan.shartnomalar[0].nds_foiz = null;
    const n = qotganHisobla(x, BUGUN);
    expect(n.joylar[2].summa).toBeNull(); expect(n.joylar[2].qqsBilan).toBe(112); expect(n.buyurtmachida).toBe(240);
  });
  it('hech narsa yo‘q — «topilmadi»; faqat noma’lum bo‘lsa — «aytib bo‘lmaydi»', () => {
    const b = qotganNamuna();
    b.f2siz = { ...b.f2siz, ustamali: 0, ustamasiz: 0, soni: 0, dan: null, top: [] }; b.f3siz = { ...b.f3siz, ustamali: 0, ustamasiz: 0, soni: 0, esf_yuborilmagan_soni: 0, dan: null, top: [] };
    b.tolanmagan = { soni: 0, nomalum_soni: 0, dan: null, shartnomalar: [] }; b.material = { summa: 0, soni: 0, nomalum_soni: 0, ortiqcha_chiqim_soni: 0, dan: null, top: [] };
    b.avans = { summa_qqs_bilan: 0, soni: 0, nomalum_soni: 0, dan: null, top: [] };
    expect(qotganHisobla(b, BUGUN).bosh).toBe('Qotib qolgan pul topilmadi.'); expect(qotganHisobla(b, BUGUN).birinchi).toBeNull();
    b.f2siz.nomalum_soni = 2;
    expect(qotganHisobla(b, BUGUN).bosh).toContain('aytib bo‘lmaydi'); expect(qotganHisobla(b, BUGUN).joylar[0].summa).toBeNull();
  });
  it('kunlar: bugun 0, sanasiz null', () => { expect(kunlarSoni(BUGUN, BUGUN)).toBe(0); expect(kunlarSoni(null, BUGUN)).toBeNull(); expect(kunlarSoni('2027-01-01', BUGUN)).toBe(0); });
});

describe('qaysi obyekt zararda', () => {
  it('ko‘prik tiyinigacha yopiladi: −hujjatsiz + ustama − ortiqcha = foyda', () => {
    const o = obyektA(), k = koprik(o)!;
    expect(ayirma2(k.ustama, yigindi2([k.hujjatsiz, ...k.turlar.map((s) => s.summa)]))).toBe(o.foyda.ustamali);
  });
  it('uch katta sabab, tejam, hammasi hujjatlansa natija', () => {
    const n = zararHisobla(zararNamuna()), a = n.obyektlar[0];
    expect(a.nom).toBe('A'); expect(a.sabablar.map((s) => [s.id, s.summa])).toEqual([['hujjatsiz', 120], ['mat', 100], ['chel', 30]]);
    expect(tekis(a.sabablar[1].izoh)).toBe('narx oshgani: 80 so‘m — Sement, Armatura');
    expect(a.tejamlar.map((s) => [s.id, s.summa])).toEqual([['mash', -5]]); expect(a.hammasiHujjatlansa).toBe(-35);
    expect(tekis(n.bosh)).toBe('1 ta obyekt zararda, jami 155 so‘m.'); expect(n.obyektlar.map((o) => o.holat)).toEqual(['zarar', 'nomalum', 'foyda']);
  });
  it('subpudrat va turi yozilmagan xarajat ham ko‘prikda', () => {
    const o = obyektA(); o.xarajat.kesim.SUB = 60; o.xarajat.kesim.KATSIZ = 7.55; o.xarajat.jami = 642.55; o.foyda.ustamali = -222.55;
    const k = koprik(o)!; expect(ayirma2(k.ustama, yigindi2([k.hujjatsiz, ...k.turlar.map((s) => s.summa)]))).toBe(-222.55);
  });
  it('zarar faqat qog‘ozda bo‘lsa shunday aytiladi', () => {
    const o = obyektA(); o.fakt!.ustamali = 600; const n = zararHisobla({ ...zararNamuna(), obyektlar: [o] });
    expect(n.obyektlar[0].hammasiHujjatlansa).toBe(25); expect(n.obyektlar[0].xulosa).toContain('sababi qog‘ozda');
  });
  it('yetishmagan ma’lumot — noma’lum: nol ham, zarar ham emas; nima qilish aytiladi', () => {
    const c = zararHisobla(zararNamuna()).obyektlar[1];
    expect(c.foyda).toBeNull(); expect(c.sabablar).toEqual([]); expect(c.xulosa).toContain('1 ta material kirimining narxi kiritilmagan'); expect(c.amal?.yol).toBe('/admin/taminot-nazorat');
    const o = obyektC(); o.xarajat.yetishmaydi = ['ЧЕЛ', 'МАШ'];
    expect(zararHisobla({ ...zararNamuna(), obyektlar: [o] }).bosh).toContain('hisoblab bo‘lmaydi');
  });
  it('yo‘nalish: oldingi 3 oy −20, oxirgi 3 oy −135 — yomonlashdi; noma’lum oy — noma’lum', () => {
    const o = obyektA(); expect(trendHisobla(o)).toMatchObject({ holat: 'yomon', oldingi: -20, oxirgi: -135 });
    o.oylar[4].xarajat = null; expect(trendHisobla(o)).toMatchObject({ holat: 'nomalum', oxirgi: null });
    const y = obyektA(); y.oylar[2] = { ...y.oylar[2], f2_ustamali: 0, xarajat: 0 }; expect(trendHisobla(y).holat).toBe('yangi');
    expect(trendHisobla(obyektB()).holat).toBe('toxtagan'); // ishi to'xtagan obyekt «yomonlashdi» deyilmaydi
  });
});
