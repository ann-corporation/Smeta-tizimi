import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SHABLON_TURLARI, type ShablonTuri } from './toliqlik';
import { MAYDON, SHABLON_MAYDON, birMarta, komissiyaQatorlari, shartnomaMatni, xotiraOl, xotiraYoz, xotiragaYoziladi, type Kontekst } from './bir-marta';

/** Shakldagi kiritish maydonlari AVVAL (taglik: raqam, sana, obyekt + shablonning o'z maydonlari). Tarixiy o'lchov — o'zgarmaydi. */
const AVVAL: Record<ShablonTuri, readonly string[]> = {
  lab_protokol: ['laboratoriya', 'sinovTuri', 'konstruksiya', 'marka', 'normativ', 'xulosa'],
  akt_osvidetelstvovaniya: ['ishNomi', 'loyiha', 'ishTavsifi', 'materiallar', 'chetlanishlar', 'xulosa'],
  predpisaniya: ['muddat', 'normativ', 'nuqsonlar'],
  yakuniy_qabul: ['zakazchik', 'texnadzor', 'loyihachi', 'ekspluatatsiya', 'shartnoma', 'ishBoshlanishi', 'ishTugashi', 'loyiha', 'komissiya', 'qabulQarori', 'nuqsonlar', 'xulosa'],
  soprovod_xat: ['qabulQiluvchi', 'mavzu', 'muddat', 'matn', 'ilovalar'],
  nuqson_dalolatnoma: ['pudratchi', 'zakazchik', 'muddat', 'normativ', 'nuqsonlar', 'xulosa'],
  namuna_akti: ['laboratoriya', 'texnadzor', 'konstruksiya', 'marka', 'yetkazuvchi', 'betonHajmi', 'normativ', 'namunalar'],
  taklif_solishtirma: ['mavzu', 'takliflar', 'golib', 'xulosa'],
};
const OZ_ROL: Partial<Record<ShablonTuri, string>> = { nuqson_dalolatnoma: 'texnadzor', taklif_solishtirma: 'zakazchik' };
const forma = (tur: ShablonTuri) => ['obyekt', 'sana', 'raqam', ...AVVAL[tur]];

const yozuv = (tashkilot: string, lavozim: string, fio: string | null) => ({ daraja: 'obyekt' as const, razdel_id: null, tashkilot, lavozim, fio, manba: 'ozi' as const, tomon_kompaniya_id: null, yangilangan_at: null });

const TOLIQ: Kontekst = {
  obyektId: 5, obyektNom: 'Maktab №5', bugun: '2026-12-22', kompaniyaNom: 'ООО Мой',
  imzo: {
    zakazchik: { matn: 'ООО Заказчик, Директор, Иванов И.И.', manba: 'registr' },
    pudratchi: { matn: 'ООО Мой, Прораб, Петров П.П.', manba: 'registr' },
    texnadzor: { matn: 'ООО Надзор', manba: 'shartnoma' },
    loyihachi: { matn: 'ООО Проект', manba: 'registr' },
  },
  shartnoma: { raqam: '12', sana: '2026-03-05' },
  laboratoriyalar: ['Лаб-1'], yetkazuvchilar: ['БСЗ-1', 'БСЗ-2'], tomonlar: ['ООО Заказчик', 'ООО Надзор'], bolimlar: ['Фундамент', 'Кровля'],
  komissiya: ['Иванов И.И., Директор, ООО Заказчик', 'Сидоров С.С., Инженер, ООО Надзор'],
  tuzuvchi: { matn: 'Директор, Петров П.П.', manba: 'profil' }, tekshiruvchi: { matn: 'Сидорова С.С.', manba: 'profil' },
};

/** q ga rejaning yozuvlarini qo'llaydi (UI effekti qiladigan ish). */
function qollash(tur: ShablonTuri, k: Kontekst, q: Record<string, string> = {}, opts: { oldingiAvto?: Record<string, string>; xotira?: Record<string, string> } = {}) {
  const r = birMarta({ tur, kontekst: k, q, ozRol: OZ_ROL[tur] ?? 'pudratchi', ...opts });
  return { r, q: { ...q, ...r.yozish } };
}

describe('birMarta: to‘liq ma’lumot bilan shablon formasi', () => {
  for (const tur of SHABLON_TURLARI) {
    it(`${tur}: tizimda manbasi bor maydonlar qo‘lda yozilmaydi, har biri manbasi bilan chiqadi`, () => {
      const { r, q } = qollash(tur, TOLIQ);
      for (const k of SHABLON_MAYDON[tur]) {
        const h = r.maydonlar[k];
        if (h.qiymat) { expect(h.manba, `${tur}.${k}`).not.toBeNull(); expect(q[k]).toBe(h.qiymat); } else expect(h.manba).toBeNull();
      }
      // shakldagi maydonlardan faqat hujjatga xos (manbasi yo'q) qolgani so'raladi
      const qolda = forma(tur).filter((k) => !r.maydonlar[k]?.qiymat);
      for (const k of qolda) expect(MAYDON[k]?.joy === undefined || k === 'obyekt', `${tur}.${k} manbasi bor, lekin bo‘sh`).toBe(true);
      expect(r.yetishmaydi).toEqual([]);
    });
  }

  it('qo‘lda yoziladigan maydonlar soni: avval va keyin (to‘liq ma’lumot)', () => {
    let avval = 0; let keyin = 0; const jadval: string[] = [];
    for (const tur of SHABLON_TURLARI) {
      const f = forma(tur); const { r } = qollash(tur, TOLIQ);
      const qoldi = f.filter((k) => !r.maydonlar[k]?.qiymat);
      avval += f.length; keyin += qoldi.length; jadval.push(`${tur}: ${f.length} -> ${qoldi.length} [${qoldi.join(',')}]`);
    }
    console.info(jadval.join('\n'), `\nJAMI ${avval} -> ${keyin}`);
    expect(avval).toBe(74);
    expect(keyin).toBe(48); // qolgani — hujjatga xos mazmun (raqam, nuqson, xulosa, o‘lchov...), tizimda manbasi yo‘q
  });

  it('shu obyektdagi ikkinchi hujjatda: xotiradagi maydonlar ham so‘ralmaydi', () => {
    let birinchi = 0; let ikkinchi = 0;
    for (const tur of SHABLON_TURLARI) {
      const f = forma(tur);
      const bosh = qollash(tur, TOLIQ).r;
      const typed = Object.fromEntries(f.filter((k) => !bosh.maydonlar[k]?.qiymat).map((k) => [k, `${k}-qiymat`]));
      const saqlandi = xotiragaYoziladi(birMarta({ tur, kontekst: TOLIQ, q: typed, ozRol: OZ_ROL[tur] ?? 'pudratchi' }));
      const keyingi = qollash(tur, TOLIQ, {}, { xotira: saqlandi }).r;
      birinchi += f.filter((k) => !bosh.maydonlar[k]?.qiymat).length;
      ikkinchi += f.filter((k) => !keyingi.maydonlar[k]?.qiymat).length;
    }
    console.info(`IKKINCHI HUJJAT ${birinchi} -> ${ikkinchi}`);
    expect([birinchi, ikkinchi]).toEqual([48, 37]);
  });

  it('manba yorlig‘i: reestr / shartnoma / profil / bugun', () => {
    const { r } = qollash('yakuniy_qabul', TOLIQ);
    expect(r.maydonlar.zakazchik.manba).toBe('reestr');
    expect(r.maydonlar.texnadzor.manba).toBe('shartnoma');
    expect(r.maydonlar.shartnoma).toMatchObject({ qiymat: '№ 12 от 05.03.2026', manba: 'shartnoma' });
    expect(r.maydonlar.sana).toMatchObject({ qiymat: '2026-12-22', manba: 'bugun' });
    expect(r.maydonlar.obyekt.manba).toBe('obyekt');
    expect(r.maydonlar.komissiya.qiymat.split('\n')).toHaveLength(2);
    expect(qollash('lab_protokol', TOLIQ).r.maydonlar.tuzuvchi.manba).toBe('profil');
  });
});

describe('birMarta: qisman ma’lumot', () => {
  it('faqat yetishmagan maydonlar so‘raladi, doimiy joyi bilan; yo‘q ma’lumot o‘ylab topilmaydi', () => {
    const qisman: Kontekst = { obyektId: 5, obyektNom: 'Maktab №5', bugun: '2026-12-22', kompaniyaNom: 'ООО Мой', imzo: { zakazchik: { matn: 'ООО Заказчик', manba: 'shartnoma' } } };
    const { r, q } = qollash('yakuniy_qabul', qisman);
    expect(q.zakazchik).toBe('ООО Заказчик');
    expect(q.pudratchi ?? '').toBe('ООО Мой'); // hujjat tayyorlovchisi — kompaniya nomi
    for (const k of ['texnadzor', 'loyihachi', 'shartnoma', 'komissiya', 'ekspluatatsiya', 'ishBoshlanishi', 'loyiha']) expect(q[k] ?? '', k).toBe('');
    expect(r.yetishmaydi.map((y) => y.k).sort()).toEqual(['komissiya', 'loyihachi', 'shartnoma', 'texnadzor']);
    expect(r.yetishmaydi.find((y) => y.k === 'texnadzor')?.joy?.yol).toBe('/admin/obyektlar');
    expect(r.yetishmaydi.find((y) => y.k === 'shartnoma')?.joy?.yol).toBe('/admin/shartnoma-liniya');
    expect(qollash('lab_protokol', qisman).r.yetishmaydi.find((y) => y.k === 'tuzuvchi')?.joy?.yol).toBe('/admin/kompaniya');
  });

  it('shartnoma sanasi yo‘q — faqat raqam, sana o‘ylab topilmaydi; laboratoriya bir nechta — to‘ldirilmaydi, taklif', () => {
    expect(shartnomaMatni({ raqam: '7', sana: null })).toBe('№ 7');
    expect(shartnomaMatni({ raqam: '  ' })).toBeNull();
    const { r, q } = qollash('namuna_akti', { ...TOLIQ, shartnoma: { raqam: '7' }, laboratoriyalar: ['A', 'B'] });
    expect(q.laboratoriya ?? '').toBe('');
    expect(r.maydonlar.laboratoriya.taklif).toEqual(['A', 'B']);
    expect(r.maydonlar.yetkazuvchi.taklif).toEqual(['БСЗ-1', 'БСЗ-2']);
    expect(qollash('yakuniy_qabul', { ...TOLIQ, shartnoma: { raqam: '7' } }).r.maydonlar.shartnoma.avto?.izoh).toBe('sana');
  });

  it('komissiya: F.I.O. yo‘q a’zo tushmaydi (nom o‘ylab topilmaydi)', () => {
    const imz = [
      { rol: 'zakazchik', effektiv: yozuv('Z', 'Dir', 'Ivanov'), qatlamlar: {}, yozish: {} },
      { rol: 'texnadzor', effektiv: yozuv('T', 'Inj', null), qatlamlar: {}, yozish: {} },
      { rol: 'pudratchi', effektiv: null, qatlamlar: {}, yozish: {} },
    ] as never;
    expect(komissiyaQatorlari(imz)).toEqual(['Ivanov, Dir, Z']);
    expect(komissiyaQatorlari(null)).toEqual([]);
  });
});

describe('birMarta: ustunlik (qo‘lda > avtomatik > xotira > bo‘sh)', () => {
  it('qo‘lda yozilgan qiymat avtomatikdan ustun va keyingi chaqiruvda saqlanadi', () => {
    const { q: q1 } = qollash('lab_protokol', TOLIQ);
    const tahrir = { ...q1, zakazchik: 'Boshqa buyurtmachi' };
    const r = birMarta({ tur: 'lab_protokol', kontekst: { ...TOLIQ, imzo: { ...TOLIQ.imzo, zakazchik: { matn: 'Yangi nom', manba: 'registr' } } }, q: tahrir, oldingiAvto: { zakazchik: 'ООО Заказчик, Директор, Иванов И.И.' } });
    expect(r.yozish.zakazchik).toBeUndefined();
    expect(r.maydonlar.zakazchik).toMatchObject({ qiymat: 'Boshqa buyurtmachi', manba: 'qolda' });
    expect(r.maydonlar.zakazchik.avto?.qiymat).toBe('Yangi nom'); // «avtomatikka qaytarish» uchun
  });

  it('avto-to‘lgan maydon manba o‘zgarganda (boshqa obyekt) yangilanadi; manbasi qolmasa tozalanadi', () => {
    const a = qollash('lab_protokol', TOLIQ);
    const avto = Object.fromEntries(Object.entries(a.r.maydonlar).filter(([, h]) => h.manba && h.manba !== 'qolda').map(([k, h]) => [k, h.qiymat]));
    const b = birMarta({ tur: 'lab_protokol', kontekst: { obyektId: 6, obyektNom: 'Boshqa', bugun: '2026-12-22', kompaniyaNom: 'ООО Мой' }, q: a.q, oldingiAvto: avto, ozRol: 'pudratchi' });
    expect(b.yozish.obyekt).toBe('Boshqa');
    expect(b.yozish.zakazchik).toBe('');
    expect(b.yozish.laboratoriya).toBe('');
    expect(b.yozish.sana).toBeUndefined();
  });

  it('o‘zi yozgan qiymat bo‘sh joyni ham, avtodan farqli qiymatni ham buzmaydi', () => {
    const r = birMarta({ tur: 'lab_protokol', kontekst: TOLIQ, q: { raqam: '15', obyekt: 'Qo‘lda nom' }, ozRol: 'pudratchi' });
    expect(r.yozish.raqam).toBeUndefined();
    expect(r.yozish.obyekt).toBeUndefined();
    expect(r.maydonlar.obyekt.manba).toBe('qolda');
  });
});

describe('xotira: manbasi yo‘q maydon obyekt bo‘yicha bir marta', () => {
  const ombor = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

  it('qo‘lda yozilgan ekspluatatsiya keyingi hujjatda o‘zi chiqadi; hujjatga xos maydon (raqam, nuqson) saqlanmaydi', () => {
    const bosh: Kontekst = { obyektId: 5, obyektNom: 'M', bugun: '2026-12-22', kompaniyaNom: 'X' };
    const r1 = birMarta({ tur: 'yakuniy_qabul', kontekst: bosh, q: { ekspluatatsiya: 'Maktab boshqarmasi', loyiha: 'ПР-5', raqam: '3', nuqsonlar: 'tirqish' }, ozRol: 'pudratchi' });
    const saqlanadi = xotiragaYoziladi(r1);
    expect(saqlanadi).toEqual({ ekspluatatsiya: 'Maktab boshqarmasi', loyiha: 'ПР-5' });
    const o = ombor(); xotiraYoz(o, 1, 5, saqlanadi);
    expect(xotiraOl(o, 1, 5)).toEqual(saqlanadi);
    expect(xotiraOl(o, 1, 6)).toEqual({}); // boshqa obyekt
    const r2 = qollash('yakuniy_qabul', bosh, {}, { xotira: xotiraOl(o, 1, 5) });
    expect(r2.q.ekspluatatsiya).toBe('Maktab boshqarmasi');
    expect(r2.r.maydonlar.ekspluatatsiya.manba).toBe('xotira');
    expect(r2.q.raqam ?? '').toBe('');
    // xotiradan to'lgan qiymat qayta saqlanmaydi (manba 'xotira'), qo'lda o'zgartirilsa — yangilanadi
    expect(xotiragaYoziladi(r2.r)).toEqual({});
    const r3 = birMarta({ tur: 'yakuniy_qabul', kontekst: bosh, q: { ...r2.q, ekspluatatsiya: 'Yangi' }, oldingiAvto: r2.r.yangiAvto, xotira: xotiraOl(o, 1, 5), ozRol: 'pudratchi' });
    expect(xotiragaYoziladi(r3).ekspluatatsiya).toBe('Yangi');
  });

  it('manbasi bor maydonda xotira ishlatilmaydi (avtomatik ustun)', () => {
    const r = qollash('yakuniy_qabul', TOLIQ, {}, { xotira: { loyihachi: 'Eski xotira' } });
    expect(r.q.loyihachi).toBe('ООО Проект');
  });

  it('buzuq/begona xotira e’tiborsiz; xotira yopiq bo‘lsa yiqilmaydi', () => {
    const o = { getItem: () => '[1,2', setItem: () => { throw new Error('yopiq'); } };
    expect(xotiraOl(o, 1, 1)).toEqual({});
    expect(() => xotiraYoz(o, 1, 1, { loyiha: 'x' })).not.toThrow();
    const o2 = { getItem: () => JSON.stringify({ raqam: '5', loyiha: 'ok', qabulQarori: 'qabul' }), setItem: () => {} };
    expect(xotiraOl(o2, 1, 1)).toEqual({ loyiha: 'ok' });
    expect(xotiraOl(null, 1, 1)).toEqual({});
  });
});

/* ───────── Yuklovchi: har manba bir marta; {ok:true}-only javoblar ───────── */
const m = vi.hoisted(() => ({
  imz: vi.fn(), liniya: vi.fn(), sh: vi.fn(), obyektlar: vi.fn(), manzil: vi.fn(), bolim: vi.fn(), sozlama: vi.fn(), kg: vi.fn(), profil: vi.fn(),
}));
vi.mock('../../api/obyekt-imzochi', () => ({ obyektImzochilarOl: m.imz }));
vi.mock('../../api/t2-shartnoma-liniya', () => ({ shartnomaLiniyaOl: m.liniya }));
vi.mock('../../api/t2-shartnoma', () => ({ sbT2ShartnomalarOl: m.sh }));
vi.mock('../../api/supabase', () => ({ sbT2ObyektlarOlKomp: m.obyektlar }));
vi.mock('../../api/t2-aosr', () => ({ sbObyektManzilOl: m.manzil }));
vi.mock('../../api/t2-mindmap-pult', () => ({ obyektBolimlariOl: m.bolim }));
vi.mock('../../api/kompaniya-sozlama', () => ({ kompaniyaSozlamaOl: m.sozlama }));
vi.mock('../../api/hujjat-imzo-manba', () => ({ imzoKontragentlarOl: m.kg, imzoProfilOl: m.profil }));

const { birMartaYukla, birMartaTozala, birMartaObyektlar } = await import('./bir-marta-yuklash');

const tomon = (rol: string, nom: string) => ({ rol, nom, inn: null });
function toliqManbalar() {
  m.imz.mockResolvedValue({ ok: true, natija: { obyekt_id: 5, loyiha_id: null, razdel_id: null, mening_tomonim: 'pudratchi', egasi: false, imzochilar: [
    { rol: 'zakazchik', effektiv: yozuv('ООО Заказчик', 'Директор', 'Иванов И.И.'), qatlamlar: {}, yozish: {} },
    { rol: 'texnadzor', effektiv: yozuv('ООО Надзор', 'Инженер', 'Сидоров С.С.'), qatlamlar: {}, yozish: {} },
    { rol: 'pudratchi', effektiv: null, qatlamlar: {}, yozish: {} },
  ] } });
  m.liniya.mockResolvedValue({ ok: true, natija: { loyihalar: [], rollar: [], turlar: [], obyektlar: [{ id: 5, nom: 'Maktab №5', loyiha_id: null, asosiy_shartnoma_id: 7 }], shartnomalar: [
    { id: 7, loyiha_id: null, raqam: '12', nom: null, turi: null, asosiy: true, holat: 'faol', summa_bez_nds: null, nds: null, jami_nds_bilan: null, izoh: null, versiya: 1, obyektlar: [5], tomonlar: [tomon('Buyurtmachi', 'ООО Заказчик'), tomon('Pudratchi', 'ООО Мой')] },
    { id: 8, loyiha_id: null, raqam: '8', nom: null, turi: null, asosiy: false, holat: 'faol', summa_bez_nds: null, nds: null, jami_nds_bilan: null, izoh: null, versiya: 1, obyektlar: [5], tomonlar: [tomon('Laboratoriya', 'Лаб-1')] },
  ] } });
  m.sh.mockResolvedValue({ ok: true, qatorlar: [{ id: 7, raqam: '12', sana: '2026-03-05' }] });
  m.obyektlar.mockResolvedValue({ ok: true, qatorlar: [{ id: 5, nom: 'Maktab №5' }, { id: 6, nom: 'Bog‘ №6' }] });
  m.manzil.mockResolvedValue('Navoiy sh.');
  m.bolim.mockResolvedValue({ ok: true, bolimlar: [{ id: 1, kod: '1', nom: 'Фундамент' }] });
  m.sozlama.mockResolvedValue({ sozlamalar: { 'hujjat.imzo_tomonlari': { qiymat: { tuzuvchi: 'Директор, Петров П.П.' } } } });
  m.kg.mockResolvedValue([]);
  m.profil.mockResolvedValue({ id: 1, nom: 'Мой', toliq_nom: 'ООО Мой', rahbar: 'Петров П.П.', rahbar_lavozimi: 'Директор', bosh_hisobchi: 'Сидорова С.С.' });
}

describe('birMartaYukla', () => {
  beforeEach(() => { birMartaTozala(); for (const f of Object.values(m)) f.mockReset(); });

  it('manbalardan kontekst yig‘adi; har manba obyekt bo‘yicha bir marta o‘qiladi (qayta chaqiruv keshdan)', async () => {
    toliqManbalar();
    const c = await birMartaYukla(1, 5, 'ООО Мой', '2026-12-22');
    expect(c).toMatchObject({ obyektNom: 'Maktab №5', manzil: 'Navoiy sh.', shartnoma: { raqam: '12', sana: '2026-03-05' }, laboratoriyalar: ['Лаб-1'], bolimlar: ['Фундамент'], bugun: '2026-12-22' });
    expect(c.imzo?.zakazchik).toEqual({ matn: 'ООО Заказчик, Директор, Иванов И.И.', manba: 'registr' });
    expect(c.imzo?.pudratchi?.manba).toBe('shartnoma'); // reestrda yo'q — shartnoma tomoni (+ o'z rahbari profildan)
    expect(c.tuzuvchi).toEqual({ matn: 'Директор, Петров П.П.', manba: 'kompaniya' });
    expect(c.tekshiruvchi).toEqual({ matn: 'Сидорова С.С.', manba: 'profil' });
    expect(c.komissiya).toEqual(['Иванов И.И., Директор, ООО Заказчик', 'Сидоров С.С., Инженер, ООО Надзор']);
    expect(c.xatolar).toEqual([]);
    await birMartaYukla(1, 5, 'ООО Мой', '2026-12-23');
    await Promise.all([birMartaYukla(1, 5, 'ООО Мой', '2026-12-22'), birMartaObyektlar(1)]);
    for (const f of [m.imz, m.liniya, m.sh, m.manzil, m.bolim, m.sozlama, m.kg, m.profil, m.obyektlar]) expect(f).toHaveBeenCalledTimes(1);
    await birMartaYukla(1, 6, 'ООО Мой', '2026-12-22'); // boshqa obyekt: faqat obyekt darajasi qayta, kompaniya darajasi — keshdan
    expect(m.imz).toHaveBeenCalledTimes(2);
    for (const f of [m.liniya, m.sh, m.sozlama, m.kg, m.profil, m.obyektlar]) expect(f).toHaveBeenCalledTimes(1);
    birMartaTozala(); await birMartaYukla(1, 5, 'ООО Мой', '2026-12-22');
    expect(m.liniya).toHaveBeenCalledTimes(2);
  });

  it('har manba faqat {ok:true} qaytarsa — yiqilmaydi, maydonlar bo‘sh, xatolar ro‘yxatda', async () => {
    m.imz.mockResolvedValue({ ok: true }); m.liniya.mockResolvedValue({ ok: true }); m.sh.mockResolvedValue({ ok: true }); m.obyektlar.mockResolvedValue({ ok: true });
    m.manzil.mockResolvedValue(null); m.bolim.mockResolvedValue({ ok: true }); m.sozlama.mockResolvedValue({ ok: true }); m.kg.mockResolvedValue({ ok: true }); m.profil.mockResolvedValue({ ok: true });
    const c = await birMartaYukla(1, 5, 'ООО Мой', '2026-12-22');
    expect(c.obyektNom).toBeNull(); expect(c.imzo).toEqual({}); expect(c.shartnoma).toBeUndefined(); expect(c.komissiya).toEqual([]);
    expect(c.tuzuvchi).toBeNull(); expect(c.tekshiruvchi).toBeNull();
    expect((c.xatolar ?? []).length).toBeGreaterThanOrEqual(5);
    // qatlam bo'sh kontekstda ham ishlaydi: faqat sana va o'z kompaniya nomi
    const { r } = qollash('predpisaniya', c);
    expect(r.maydonlar.sana.qiymat).toBe('2026-12-22'); expect(r.maydonlar.pudratchi.qiymat).toBe('ООО Мой');
    expect(r.maydonlar.zakazchik.qiymat).toBe('');
  });

  it('ro‘yxat o‘rniga massiv bo‘lmagan javob oddiy xato (sahifa yiqilmaydi); boshqa manbalar ishlaydi', async () => {
    toliqManbalar();
    m.imz.mockResolvedValue({ ok: true, natija: { imzochilar: { x: 1 } } });
    m.bolim.mockResolvedValue({ ok: true, bolimlar: 'xato' });
    const c = await birMartaYukla(1, 5, null, '2026-12-22');
    expect(c.obyektNom).toBe('Maktab №5'); expect(c.shartnoma?.raqam).toBe('12'); expect(c.komissiya).toEqual([]);
    expect((c.xatolar ?? []).join('|')).toMatch(/imzochilar/);
    expect((c.xatolar ?? []).join('|')).toMatch(/bolimlar/);
  });

  it('obyektsiz (obyekt tanlanmagan): kompaniya darajasi manbalari — faqat imzo sukuti; obyekt manbalariga murojaat yo‘q', async () => {
    toliqManbalar();
    const c = await birMartaYukla(1, null, 'ООО Мой', '2026-12-22');
    expect(c.tuzuvchi?.matn).toBe('Директор, Петров П.П.');
    expect(m.imz).not.toHaveBeenCalled(); expect(m.manzil).not.toHaveBeenCalled();
  });

  it('obyektlar ro‘yxati {ok:true}-only — oddiy xato (massiv yo‘q)', async () => {
    m.obyektlar.mockResolvedValue({ ok: true });
    await expect(birMartaObyektlar(9)).rejects.toThrow(/obyektlar/);
  });
});
