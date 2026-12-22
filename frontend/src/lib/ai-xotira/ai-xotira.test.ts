import { describe, expect, it } from 'vitest';
import { birMartaJoy, jonliFaktMi, luhn, maxfiyMi, xotiraFiltr } from './filtr';
import { birliklar, ishchiKontekst, natijaXesh, tokenBaho, type Navbat } from './kontekst';
import { kontekstgaTanla, xotiraBandi, xotiraBloki, xotiraJavobi, type XotiraBand } from './xotira';
import { keshTartib, keshTokenlari, keshUlushi } from './kesh';
import { tarixXulosasi } from './tarix';
import { qadalganFaktlar, xotiraDoirasi } from './sahifa-kontekst';
import { xotiraTekshir } from '../yordamchi/xotira';

/* Deterministik psevdo-tasodif (bir xil urug' — bir xil suhbatlar). */
function urug(n: number) { let s = n >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 2 ** 32); }
function suhbatYasash(r: () => number, n: number): Navbat[] {
  const l: Navbat[] = [];
  for (let i = 0; i < n; i++) {
    const x = r();
    if (x < 0.35) l.push({ tur: 'user', matn: 'savol ' + i + ' ' + 'x'.repeat(Math.floor(r() * 300)) });
    else if (x < 0.6) l.push({ tur: 'assistant', matn: 'javob ' + i + ' ' + 'y'.repeat(Math.floor(r() * 500)) });
    else {
      const id = 'c' + i;
      l.push({ tur: 'tool_call', id, nom: 'f2_royxat', args: `{"obyekt":${i}}` });
      if (r() < 0.85) l.push({ tur: 'tool_result', id, matn: 'natija ' + i + ' ' + 'z'.repeat(Math.floor(r() * 3000)) });
      if (r() < 0.1) l.push({ tur: 'tool_result', id: 'yetim' + i, matn: 'chaqiruvsiz natija' });
    }
  }
  return l;
}
const juftlarButun = (l: readonly Navbat[]) => l.every((n, i) =>
  n.tur === 'tool_result' ? l.slice(0, i).some((c) => c.tur === 'tool_call' && c.id === n.id)
    : n.tur === 'tool_call' ? l.slice(i + 1).some((c) => c.tur === 'tool_result' && c.id === n.id) : true);

describe('ishchi kontekst: qisqartirish', () => {
  it('asbob chaqiruvi natijasidan hech qachon ajratilmaydi (200 tasodifiy suhbat)', () => {
    for (let s = 1; s <= 200; s++) {
      const r = urug(s);
      const k = ishchiKontekst({ navbatlar: suhbatYasash(r, 5 + Math.floor(r() * 60)), byudjet: 200 + Math.floor(r() * 4000) });
      expect(juftlarButun(k.navbatlar)).toBe(true);
      // chaqiruv darhol o'z natijasi bilan keladi (orada boshqa xabar yo'q)
      k.navbatlar.forEach((n, i) => { if (n.tur === 'tool_call') expect(k.navbatlar[i + 1]).toMatchObject({ tur: 'tool_result', id: n.id }); });
    }
  });
  it('byudjet hech qachon oshmaydi (qadalgan + xulosa + navbatlar)', () => {
    for (let s = 1; s <= 300; s++) {
      const r = urug(1000 + s);
      const byudjet = 50 + Math.floor(r() * 3000);
      const k = ishchiKontekst({ navbatlar: suhbatYasash(r, Math.floor(r() * 80)), byudjet, xulosa: r() < 0.5 ? '- foydalanuvchi: oldingi maqsad\n- javob: ' + 'q'.repeat(2000) : null,
        qadalgan: ['joriy obyekt_id=7', 'joriy akt_id=3', 'p'.repeat(Math.floor(r() * 2000))] });
      const haqiqiy = k.qadalgan.reduce((a, q) => a + tokenBaho(q) + 1, 0) + tokenBaho(k.xulosa) +
        k.navbatlar.reduce((a, n) => a + tokenBaho(n.tur === 'tool_call' ? `${n.nom}(${n.args})` : n.matn) + 4, 0);
      expect(k.tokenlar).toBeLessThanOrEqual(byudjet);
      expect(haqiqiy).toBeLessThanOrEqual(byudjet);
    }
  });
  it('natijasiz chaqiruv va chaqiruvsiz natija tashlanadi', () => {
    const b = birliklar([{ tur: 'tool_call', id: 'a', nom: 'x', args: '{}' }, { tur: 'tool_result', id: 'b', matn: 'yetim' }, { tur: 'user', matn: 'salom' }]);
    expect(b).toEqual([{ boshi: 2, navbatlar: [{ tur: 'user', matn: 'salom' }] }]);
  });
  it('birinchi maqsad saqlanadi, sig‘maganlar xulosaga tushadi (jim yo‘qolmaydi)', () => {
    const l: Navbat[] = [{ tur: 'user', matn: 'MAQSAD: 3-obyekt F2 ni tayyorlash' }];
    for (let i = 0; i < 30; i++) l.push({ tur: 'user', matn: `oraliq savol ${i} ` + 'a'.repeat(200) }, { tur: 'assistant', matn: `oraliq javob ${i} ` + 'b'.repeat(200) });
    const k = ishchiKontekst({ navbatlar: l, byudjet: 1500 });
    expect(k.navbatlar[0]).toEqual({ tur: 'user', matn: 'MAQSAD: 3-obyekt F2 ni tayyorlash' });
    expect(k.tashlangan).toBeGreaterThan(0);
    expect(k.xulosa).toContain('oraliq savol');
    expect(k.navbatlar.at(-1)).toMatchObject({ tur: 'assistant', matn: expect.stringContaining('oraliq javob 29') });
  });
  it('uzun asbob natijasi bir marta saqlanadi va keyin havola bilan beriladi; oxirgi natija to‘liq', () => {
    const uzun = 'NATIJA ' + 'r'.repeat(5000);
    const l: Navbat[] = [
      { tur: 'user', matn: 'F2 ro‘yxati' }, { tur: 'tool_call', id: '1', nom: 'f2_royxat', args: '{}' }, { tur: 'tool_result', id: '1', matn: uzun },
      { tur: 'assistant', matn: 'mana' }, { tur: 'user', matn: 'yana' }, { tur: 'tool_call', id: '2', nom: 'f2_royxat', args: '{}' }, { tur: 'tool_result', id: '2', matn: uzun },
    ];
    const k = ishchiKontekst({ navbatlar: l, byudjet: 5000 });
    const natijalar = k.navbatlar.filter((n) => n.tur === 'tool_result') as Array<{ matn: string }>;
    expect(natijalar[0].matn).toContain(`[natija:${natijaXesh(uzun)}`);
    expect(natijalar[0].matn.length).toBeLessThan(400);
    expect(natijalar[1].matn).toBe(uzun);
    expect(k.ombor.get(natijaXesh(uzun))).toBe(uzun);
    expect(k.ombor.size).toBe(1);
    // keyingi navbat: bir xil ombor — takror saqlanmaydi
    const k2 = ishchiKontekst({ navbatlar: [...l, { tur: 'assistant', matn: 'tayyor' }], byudjet: 5000, ombor: k.ombor });
    expect(k2.ombor.size).toBe(1);
    expect(k2.navbatlar.filter((n) => n.tur === 'tool_result').every((n) => (n as { matn: string }).matn.length < 400)).toBe(true);
  });
  it('deterministik: bir xil kirish — bir xil chiqish', () => {
    const l = suhbatYasash(urug(77), 50);
    expect(JSON.stringify({ ...ishchiKontekst({ navbatlar: l, byudjet: 1200 }), ombor: null })).toBe(JSON.stringify({ ...ishchiKontekst({ navbatlar: l, byudjet: 1200 }), ombor: null }));
  });
});

describe('suhbat tarixi xulosasi (joriy server formati)', () => {
  it('qisqa suhbatda bo‘sh — modelga boradigan matn bugungidek', () => {
    expect(tarixXulosasi([{ rol: 'user', matn: 'salom' }, { rol: 'assistant', matn: 'salom!' }])).toBe('');
    expect(tarixXulosasi({ ok: true })).toBe('');
  });
  it('uzun suhbatda tashlangan xabarlar bir qatordan xulosada', () => {
    const raw = Array.from({ length: 40 }, (_, i) => ({ rol: i % 2 ? 'assistant' : 'user', matn: `xabar-${i}` }));
    const x = tarixXulosasi(raw);
    expect(x).toContain('xabar-1'); // tashlangan (0 — maqsad, saqlanadi)
    expect(x).not.toContain('xabar-0\n');
    expect(x).not.toContain('xabar-39'); // eng yangisi tarixda, xulosada emas
    expect(tokenBaho(x)).toBeLessThanOrEqual(400 + 40);
  });
});

const band = (o: Partial<XotiraBand> & Pick<XotiraBand, 'id' | 'doira' | 'mazmun'>): XotiraBand => ({
  kompaniya_id: 1, foydalanuvchi_id: null, obyekt_id: null, tur: 'afzallik', havola: null, manba: 'qolda', muallif_id: 10, muallif_ozi: true,
  obyekt_nom: null, yaratildi: '2026-12-22T10:00:00Z', yangilandi: '2026-12-22T10:00:00Z', tahrir_mumkin: true, ...o });

describe('uzoq muddatli xotira: doira', () => {
  const aralash: XotiraBand[] = [
    band({ id: 1, doira: 'tizim', kompaniya_id: null, mazmun: 'tizim: QQS alohida ko‘rsatiladi' }),
    band({ id: 2, doira: 'kompaniya', mazmun: 'A kompaniya atamasi: «zamena»' }),
    band({ id: 3, doira: 'kompaniya', kompaniya_id: 2, mazmun: 'B kompaniyaning maxfiy qarori' }),
    band({ id: 4, doira: 'foydalanuvchi', foydalanuvchi_id: 10, mazmun: 'A dagi 10-foydalanuvchi: qisqa javob' }),
    band({ id: 5, doira: 'foydalanuvchi', foydalanuvchi_id: 11, mazmun: 'A dagi 11-foydalanuvchi: batafsil javob' }),
    band({ id: 6, doira: 'obyekt', obyekt_id: 100, mazmun: 'A 100-obyekt: tom chizmasi kutilmoqda' }),
    band({ id: 7, doira: 'obyekt', obyekt_id: 101, mazmun: 'A 101-obyekt masalasi' }),
    band({ id: 8, doira: 'obyekt', kompaniya_id: 2, obyekt_id: 200, mazmun: 'B obyekt masalasi' }),
    band({ id: 9, doira: 'foydalanuvchi', kompaniya_id: 2, foydalanuvchi_id: 10, mazmun: 'shu odamning B dagi xotirasi' }),
  ];
  it('A kompaniya xotirasi B suhbatiga hech qachon tushmaydi (va aksincha)', () => {
    const b = xotiraBloki(kontekstgaTanla(aralash, { kompaniyaId: 2, actorId: 12, obyektId: 200 }));
    for (const s of ['A kompaniya', 'A dagi', 'A 100', 'A 101', 'shu odamning B dagi']) expect(b).not.toContain(s);
    expect(b).toContain('B kompaniyaning maxfiy qarori'); expect(b).toContain('B obyekt masalasi');
    const a = xotiraBloki(kontekstgaTanla(aralash, { kompaniyaId: 1, actorId: 10, obyektId: 100 }));
    for (const s of ['B kompaniya', 'B obyekt', 'B dagi', '11-foydalanuvchi', '101-obyekt']) expect(a).not.toContain(s);
    for (const s of ['tizim: QQS', 'A kompaniya atamasi', '10-foydalanuvchi', '100-obyekt']) expect(a).toContain(s);
  });
  it('bir kompaniyada ikki obyekt aralashmaydi; obyektsiz suhbatda obyekt xotirasi yo‘q', () => {
    expect(xotiraBloki(kontekstgaTanla(aralash, { kompaniyaId: 1, actorId: 10, obyektId: null }))).not.toContain('obyekt:');
    expect(xotiraBloki(kontekstgaTanla(aralash, { kompaniyaId: 1, actorId: 10, obyektId: 101 }))).not.toContain('100-obyekt');
  });
  it('o‘chirilgan xotira yuborilmaydi', () => {
    const oldin = xotiraBloki(kontekstgaTanla(aralash, { kompaniyaId: 1, actorId: 10, obyektId: 100 }));
    expect(oldin).toContain('tom chizmasi');
    const keyin = xotiraJavobi({ ok: true, yozuvlar: aralash.filter((x) => x.id !== 6) }).yozuvlar;
    expect(xotiraBloki(kontekstgaTanla(keyin, { kompaniyaId: 1, actorId: 10, obyektId: 100 }))).not.toContain('tom chizmasi');
    // eski yo'l: mazmun '-' — o'chirish belgisi, hech qachon yozuv emas
    expect(xotiraBandi({ id: 1, doira: 'kompaniya', kompaniya_id: 1, mazmun: '-' })).toBeNull();
  });
  it('server jonli fakt yoki maxfiy matn qaytarsa ham modelga bormaydi (ikkinchi qulf)', () => {
    const b = xotiraBloki(kontekstgaTanla([
      band({ id: 1, doira: 'kompaniya', mazmun: '7-akt tasdiqlangan' }),
      band({ id: 2, doira: 'kompaniya', mazmun: 'qoldiq 120 mln so‘m' }),
      band({ id: 3, doira: 'kompaniya', mazmun: 'parol: Qwerty12345' }),
      band({ id: 4, doira: 'kompaniya', mazmun: 'hujjatlar rus tilida' }),
    ], { kompaniyaId: 1, actorId: 10, obyektId: null }));
    expect(b).toContain('hujjatlar rus tilida');
    for (const s of ['tasdiqlangan', '120 mln', 'Qwerty']) expect(b).not.toContain(s);
  });
  it('blok barqaror: vaqt belgisi yo‘q, tartib id bo‘yicha (kesh uchun)', () => {
    const k = { kompaniyaId: 1, actorId: 10, obyektId: 100 };
    const a = xotiraBloki(kontekstgaTanla(aralash, k));
    const b = xotiraBloki(kontekstgaTanla([...aralash].reverse().map((x) => ({ ...x, yangilandi: '2027-01-01' })), k));
    expect(a).toBe(b); expect(a).not.toContain('2026');
  });
  it('xotira byudjeti oshmaydi', () => {
    const kop = Array.from({ length: 300 }, (_, i) => band({ id: i + 1, doira: 'kompaniya', mazmun: 'odat ' + 'm'.repeat(300) }));
    expect(tokenBaho(kontekstgaTanla(kop, { kompaniyaId: 1, actorId: 10, obyektId: null }, 900).map((x) => x.mazmun).join('\n'))).toBeLessThanOrEqual(900);
  });
  it('API chegarasi: { ok: true } yoki massiv emas — oddiy xato (sahifa yiqilmaydi)', () => {
    expect(() => xotiraJavobi({ ok: true })).toThrow();
    expect(() => xotiraJavobi({ ok: true, yozuvlar: { 0: 1 } })).toThrow();
    expect(() => xotiraJavobi(null)).toThrow();
    expect(xotiraJavobi({ ok: true, yozuvlar: [null, { id: 'x' }, { id: 3, doira: 'kompaniya', kompaniya_id: 1, mazmun: 'ok', havola: { yol: 'https://yomon', nom: 'x' } }] }).yozuvlar)
      .toMatchObject([{ id: 3, havola: null }]);
  });
  it('sahifa konteksti interfeysi: kompaniyasiz — xotira yo‘q; qadalgan faktlar faqat id', () => {
    expect(xotiraDoirasi({ kompaniyaId: null }, 10)).toBeNull();
    expect(xotiraDoirasi({ kompaniyaId: 1, obyektId: 5 }, 10)).toEqual({ kompaniyaId: 1, actorId: 10, obyektId: 5 });
    expect(qadalganFaktlar({ kompaniyaId: 1, obyektId: 5, aktId: 9, sahifa: '/admin/f2' })).toEqual(['joriy obyekt_id=5', 'joriy akt_id=9', 'sahifa=/admin/f2']);
  });
});

describe('filtr: maxfiy, jonli, bir marta kiritish', () => {
  it('maxfiy ma’lumot hech qachon saqlanmaydi', () => {
    for (const s of ['parolim: Qwerty123', 'пароль от почты abc12345', 'SMS kod 482913', 'tasdiqlash kodi: 1234', 'код подтверждения 556677',
      'karta 8600 1234 5678 9012', 'CVV 123', 'hisob raqam 2020 8000 9051 2345 6001', 'sk-proj-AbCdEfGhIjKlMnOpQrSt', 'AKIAIOSFODNN7EXAMPLE1',
      'token: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.abcdefgh', 'Bearer abcdefghijklmnop1234', 'api key = 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08']) {
      const r = xotiraFiltr(s);
      expect(r.ok, s).toBe(false);
      if (!r.ok) expect(r.rad.tur, s).toBe('maxfiy');
    }
    expect(luhn('4111111111111111')).toBe(true); expect(luhn('4111111111111112')).toBe(false);
  });
  it('eski xotira yo‘li ham maxfiylik filtridan o‘tadi', () => {
    expect(xotiraTekshir('SMS kod 482913').ok).toBe(false);
    expect(xotiraTekshir('tasdiq kodi 9911').ok).toBe(false);
    expect(xotiraTekshir('men doim QQS bilan ko‘raman').ok).toBe(true);
  });
  it('jonli faktlar (summa, holat, soni, qoldiq) xotiraga yozilmaydi', () => {
    for (const s of ['shartnoma summasi 50 mln', '12-akt tasdiqlangan', 'F2 №7 imzolangan', 'omborda sement qoldig‘i bor', 'bu oy 3 ta akt yopildi',
      'avans 120 000 000', 'holati: tasdiqlangan', 'ustama 18 %', 'долг 15 млн сум', 'акт 5 подписан']) {
      const r = xotiraFiltr(s);
      expect(r.ok, s).toBe(false);
      if (!r.ok) expect(r.rad.tur, s).toBe('jonli');
    }
    expect(jonliFaktMi('javoblarni qisqa yoz')).toBeNull();
  });
  it('afzallik, qaror va atama yoziladi', () => {
    for (const s of ['javoblarni qisqa va ruscha yoz', 'F2 ni har doim ustamali ko‘rsat', 'bizda «zamena» deganda resurs almashtirish', 'hujjatlar rus tilida', 'отвечай по-русски'])
      expect(xotiraFiltr(s), s).toMatchObject({ ok: true });
    expect(maxfiyMi('javoblarni qisqa yoz')).toBeNull();
  });
  it('bir marta kiritish: tizimda o‘z joyi bor ma’lumot — qiymat emas, havola', () => {
    expect(xotiraFiltr('bizning STIR 301234567')).toMatchObject({ ok: false, havola: { yol: '/admin/kompaniya' } });
    expect(xotiraFiltr('МФО банка 00873')).toMatchObject({ ok: false, havola: { yol: '/admin/kompaniya' } });
    expect(birMartaJoy('shartnoma №45 sanasi 01.03')).toMatchObject({ yol: '/admin/shartnoma-liniya' });
    expect(birMartaJoy('obyekt manzili Navro‘z ko‘chasi')).toMatchObject({ yol: '/admin/obyektlar' });
    expect(birMartaJoy('javoblarni qisqa yoz')).toBeNull();
  });
});

describe('prompt keshi: tartib va o‘lchov (sintetik suhbat)', () => {
  const TIZIM = 'TIZIM PROMPTI. ' + Array.from({ length: 220 }, (_, i) => `qoida-${i}: pul NDS siz, null noma’lum.`).join(' ');
  const VOSITA = 'READ TOOLS: ' + JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ name: 'vosita_' + i, description: 'tizimdan o‘qiydi, argument query '.repeat(3) })));
  const XOTIRA = xotiraBloki(Array.from({ length: 12 }, (_, i) => band({ id: i + 1, doira: 'kompaniya', mazmun: `kompaniya odati ${i}: hujjatlar rus tilida, F2 ustamali` })));
  const NAVBAT = [
    { sahifa: '/admin/f2', savol: '3-obyekt F2 ro‘yxatini ko‘rsat' }, { sahifa: '/admin/f2', savol: 'oxirgisini och' },
    { sahifa: '/admin/ombor', savol: 'sement qoldig‘i qancha' }, { sahifa: '/admin/ombor', savol: 'kecha kirim bo‘lganmi' }, { sahifa: '/admin/fakt', savol: 'fakt jurnali' },
  ];
  const ozgaruvchan = (n: typeof NAVBAT[number]) => `KIM: Ali, rol pto, sahifa ${n.sahifa}. BILIM: ${n.savol} bo‘yicha atamalar.`;
  const eskiTartib = NAVBAT.map((n) => [TIZIM, VOSITA, ozgaruvchan(n) + '\n\n' + XOTIRA].join('\n\n') + '\n\nSAVOL: ' + n.savol);
  const yangiTartib = NAVBAT.map((n) => keshTartib({ tizim: TIZIM, vositalar: VOSITA, xotira: XOTIRA, ozgaruvchan: ozgaruvchan(n) }).system + '\n\nSAVOL: ' + n.savol);
  it('barqaror prefiks (tizim + asboblar + xotira) har navbatda bayt-ma-bayt bir xil', () => {
    const p = NAVBAT.map((n) => { const k = keshTartib({ tizim: TIZIM, vositalar: VOSITA, xotira: XOTIRA, ozgaruvchan: ozgaruvchan(n) }); return k.system.slice(0, k.barqarorUzunlik); });
    expect(new Set(p).size).toBe(1);
    expect(p[0].endsWith(XOTIRA)).toBe(true);
  });
  it('keshdan o‘qiladigan ulush o‘lchanadi: xotira barqaror qismga o‘tgach oshadi', () => {
    const eski = keshUlushi(eskiTartib, 1024); const yangi = keshUlushi(yangiTartib, 1024);
    console.info(`[kesh] eski tartib: ${(eski.ulush * 100).toFixed(1)}% (${eski.keshdan}/${eski.jami} token), yangi tartib: ${(yangi.ulush * 100).toFixed(1)}% (${yangi.keshdan}/${yangi.jami} token)`);
    expect(yangi.ulush).toBeGreaterThan(eski.ulush);
    expect(yangi.har[0]).toBe(0); // birinchi so'rov keshni yozadi
    expect(yangi.ulush).toBeGreaterThan(0.75);
    // minimal uzunlikdan qisqa prompt keshlanmaydi
    expect(keshUlushi(['qisqa', 'qisqa'], 1024).keshdan).toBe(0);
  });
  it('provayder javobidan keshlangan tokenlar (noma’lum — null, 0 emas)', () => {
    expect(keshTokenlari({ prompt_tokens: 3000, prompt_tokens_details: { cached_tokens: 2048 } }, 'openrouter')).toBe(2048);
    expect(keshTokenlari({ input_tokens: 10, cache_read_input_tokens: 1800 }, 'anthropic')).toBe(1800);
    expect(keshTokenlari({ promptTokenCount: 10, cachedContentTokenCount: 1024 }, 'gemini')).toBe(1024);
    expect(keshTokenlari({ input_tokens_details: { cached_tokens: 512 } }, 'openai')).toBe(512);
    expect(keshTokenlari({ prompt_tokens: 3000 }, 'openrouter')).toBeNull();
    expect(keshTokenlari(undefined, 'gemini')).toBeNull();
  });
});
