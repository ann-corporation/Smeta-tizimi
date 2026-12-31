import { beforeEach, describe, expect, it } from 'vitest';
import { apiYolNotogri, belgi, dbGuard, dbGuardBilanOt, himoyaTekshir, himoyaTozala, SESSIYA_PARALLEL, sinfla, tokenOmbor } from './bot-himoya';

const S = { sig: 3, soniyada: 1 };
const so = (yol: string, o: { ip?: string; method?: string; cl?: number; cookie?: string; qs?: string } = {}) => {
  const h: Record<string, string> = {};
  if (o.ip !== undefined) h['CF-Connecting-IP'] = o.ip; else h['CF-Connecting-IP'] = '1.1.1.1';
  if (o.cl !== undefined) h['Content-Length'] = String(o.cl);
  if (o.cookie) h.Cookie = 'sess=' + o.cookie;
  return new Request('https://qurai.uz' + yol + (o.qs ?? ''), { method: o.method ?? 'POST', headers: h });
};

describe('tokenOmbor', () => {
  it('burst: sig dan keyin rad, Retry-After >= 1', () => {
    const t = tokenOmbor();
    for (let i = 0; i < 3; i++) expect(t.ol('a', S, 1000).ok).toBe(true);
    const r = t.ol('a', S, 1000);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.qaytaS).toBeGreaterThanOrEqual(1);
  });
  it('refill: vaqt o‘tgach tiklanadi, sig dan oshmaydi', () => {
    const t = tokenOmbor();
    for (let i = 0; i < 3; i++) t.ol('a', S, 0);
    expect(t.ol('a', S, 500).ok).toBe(false);
    expect(t.ol('a', S, 1000).ok).toBe(true);
    for (let i = 0; i < 3; i++) expect(t.ol('b', S, 0).ok).toBe(true);
    expect(t.ol('b', S, 3_600_000).ok).toBe(true); expect(t.ol('b', S, 3_600_000).ok).toBe(true); expect(t.ol('b', S, 3_600_000).ok).toBe(true);
    expect(t.ol('b', S, 3_600_000).ok).toBe(false);
  });
  it('kalitlar bir-biriga ta’sir qilmaydi', () => {
    const t = tokenOmbor();
    for (let i = 0; i < 3; i++) t.ol('a', S, 0);
    expect(t.ol('a', S, 0).ok).toBe(false);
    expect(t.ol('b', S, 0).ok).toBe(true);
  });
  it('xotira chegarasi: eng eski kalit chiqariladi', () => {
    const t = tokenOmbor(3);
    for (const k of ['a', 'b', 'c', 'd']) t.ol(k, S, 0);
    expect(t.olcham()).toBe(3);
  });
});

describe('dbGuard', () => {
  it('maks parallel; ortig‘i navbatda, release dan keyin o‘tadi', async () => {
    const g = dbGuard({ maks: 2, navbat: 1, kutMs: 1000 });
    const r1 = await g.kir(); const r2 = await g.kir();
    expect(g.holat().faol).toBe(2);
    const p3 = g.kir();
    expect(g.holat().kutmoqda).toBe(1);
    expect(await g.kir()).toBeNull(); // navbat to‘la
    r1!();
    const r3 = await p3;
    expect(r3).not.toBeNull();
    expect(g.holat()).toEqual({ faol: 2, kutmoqda: 0 });
    r2!(); r3!();
    expect(g.holat().faol).toBe(0);
  });
  it('kutish vaqti tugasa null', async () => {
    const g = dbGuard({ maks: 1, navbat: 5, kutMs: 20 });
    await g.kir();
    expect(await g.kir()).toBeNull();
    expect(g.holat().kutmoqda).toBe(0);
  });
  it('release ikki marta chaqirilsa sanoq buzilmaydi', async () => {
    const g = dbGuard({ maks: 1, navbat: 1, kutMs: 50 });
    const r = await g.kir(); r!(); r!();
    expect(g.holat().faol).toBe(0);
  });
});

describe('sinfla', () => {
  it('sinflar', () => {
    expect(sinfla('/api/kirish', 'POST')?.sinf).toBe('auth');
    expect(sinfla('/api/kirish-email', 'POST')?.sinf).toBe('kod');
    expect(sinfla('/api/bozor-ochiq', 'GET')?.sinf).toBe('ochiq');
    expect(sinfla('/api/xato', 'POST')?.sinf).toBe('xato');
    expect(sinfla('/api/telegram/webhook', 'POST')?.sinf).toBe('webhook');
    expect(sinfla('/api/arxiv-tick', 'POST')?.sinf).toBe('tick');
    expect(sinfla('/api/sb', 'POST')?.sinf).toBe('umumiy');
    expect(sinfla('/assets/app.js', 'GET')).toBeNull();
    expect(sinfla('/api/sb', 'OPTIONS')).toBeNull();
  });
});

describe('himoyaTekshir', () => {
  beforeEach(() => himoyaTozala());
  it('auth: 10 burst, 11-si 429 + Retry-After + izchil JSON, PII siz', async () => {
    let r: Response | null = null;
    for (let i = 0; i < 11; i++) r = himoyaTekshir(so('/api/kirish', { ip: '9.9.9.9' }), {}, 5000);
    expect(r!.status).toBe(429);
    expect(Number(r!.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    const j = await r!.json() as Record<string, unknown>;
    expect(j).toMatchObject({ ok: false, code: 'KOP_SOROV' });
    expect(JSON.stringify(j)).not.toContain('9.9.9.9');
  });
  it('IP lar alohida; yo‘llar alohida', () => {
    for (let i = 0; i < 10; i++) himoyaTekshir(so('/api/kirish', { ip: '1.2.3.4' }), {}, 0);
    expect(himoyaTekshir(so('/api/kirish', { ip: '1.2.3.4' }), {}, 0)!.status).toBe(429);
    expect(himoyaTekshir(so('/api/kirish', { ip: '5.6.7.8' }), {}, 0)).toBeNull();
    expect(himoyaTekshir(so('/api/kirish-google', { ip: '1.2.3.4' }), {}, 0)).toBeNull();
  });
  it('kod yuborish: 5 burst', () => {
    for (let i = 0; i < 5; i++) expect(himoyaTekshir(so('/api/kirish-email'), {}, 0)).toBeNull();
    expect(himoyaTekshir(so('/api/kirish-email'), {}, 0)!.status).toBe(429);
  });
  it('sessiya bucket: IP almashtirgan holda ham bir sessiya 150 dan keyin rad', () => {
    let rad = 0;
    for (let i = 0; i < 160; i++) if (himoyaTekshir(so('/api/sb', { ip: '10.0.0.' + (i % 250), cookie: 'abc' }), {}, 0)) rad++;
    expect(rad).toBe(10);
  });
  it('tick/cron limitlanmaydi', () => {
    for (let i = 0; i < 1000; i++) expect(himoyaTekshir(so('/api/arxiv-tick'), {}, 0)).toBeNull();
  });
  it('tana chegarasi: auth 16 KB, xato 8 KB, sb 1 MB, yuklash cheksiz', async () => {
    expect(himoyaTekshir(so('/api/kirish', { cl: 20_000 }))!.status).toBe(413);
    expect(himoyaTekshir(so('/api/xato', { cl: 9_000 }))!.status).toBe(413);
    expect(himoyaTekshir(so('/api/sb', { cl: 2_000_000 }))!.status).toBe(413);
    expect(himoyaTekshir(so('/api/sb', { cl: 500_000 }))).toBeNull();
    expect(himoyaTekshir(so('/api/hujjat-yukla', { cl: 50_000_000 }))).toBeNull();
    expect(((await himoyaTekshir(so('/api/xato', { cl: 9_000 }))!.json()) as { code: string }).code).toBe('TANA_KATTA');
  });
  it('URL/query chegarasi', () => {
    expect(himoyaTekshir(so('/api/sb', { method: 'GET', qs: '?x=' + 'a'.repeat(17_000) }))!.status).toBe(414);
    const many = '?' + Array.from({ length: 120 }, (_, i) => 'p' + i + '=1').join('&');
    expect(himoyaTekshir(so('/api/sb', { method: 'GET', qs: many }))!.status).toBe(414);
  });
  it('BOT_HIMOYA_OFF=1 va SCALE', () => {
    for (let i = 0; i < 50; i++) expect(himoyaTekshir(so('/api/kirish'), { BOT_HIMOYA_OFF: '1' }, 0)).toBeNull();
    himoyaTozala();
    for (let i = 0; i < 20; i++) expect(himoyaTekshir(so('/api/kirish'), { BOT_HIMOYA_SCALE: '2' }, 0)).toBeNull();
    expect(himoyaTekshir(so('/api/kirish'), { BOT_HIMOYA_SCALE: '2' }, 0)!.status).toBe(429);
  });
  it('static va OPTIONS tegilmaydi; IP yo‘q bo‘lsa IP limiti yo‘q', () => {
    expect(himoyaTekshir(new Request('https://qurai.uz/index.html'))).toBeNull();
    const yoq = () => new Request('https://qurai.uz/api/kirish', { method: 'POST' });
    for (let i = 0; i < 30; i++) expect(himoyaTekshir(yoq(), {}, 0)).toBeNull();
  });
});

describe('dbGuardBilanOt (/api/sb)', () => {
  beforeEach(() => himoyaTozala());
  const kut = (ms: number) => new Promise((r) => setTimeout(r, ms));
  it('12 dan ortig‘i navbatda, navbat to‘lsa 503 + Retry-After; tugagach hammasi o‘tadi', async () => {
    let ochiq = 0; let maksOchiq = 0; let qoy!: () => void; const eshik = new Promise<void>((r) => { qoy = r; });
    const ish = async () => { ochiq++; maksOchiq = Math.max(maksOchiq, ochiq); await eshik; ochiq--; return new Response('ok'); };
    const ps = Array.from({ length: 40 }, (_, i) => dbGuardBilanOt(so('/api/sb', { cookie: 'u' + i }), {}, ish));
    await kut(10);
    expect(ochiq).toBe(12);
    qoy();
    const rs = await Promise.all(ps);
    const s503 = rs.filter((r) => r.status === 503);
    expect(s503.length).toBe(40 - 12 - 24);
    expect(s503[0].headers.get('Retry-After')).toBe('3');
    expect(((await s503[0].json()) as { code: string }).code).toBe('BAZA_BAND');
    expect(maksOchiq).toBe(12);
  });
  it('bitta sessiya bir vaqtda SESSIYA_PARALLEL dan ko‘p emas', async () => {
    let qoy!: () => void; const eshik = new Promise<void>((r) => { qoy = r; });
    const ish = async () => { await eshik; return new Response('ok'); };
    const ps = Array.from({ length: SESSIYA_PARALLEL + 3 }, () => dbGuardBilanOt(so('/api/sb', { cookie: 'bir' }), {}, ish));
    await kut(10); qoy();
    const rs = await Promise.all(ps);
    expect(rs.filter((r) => r.status === 503).length).toBe(3);
  });
  it('boshqa yo‘l va GET ga tegmaydi; xato bo‘lsa ham release', async () => {
    const r = await dbGuardBilanOt(so('/api/kirish'), {}, async () => new Response('x'));
    expect(r.status).toBe(200);
    await expect(dbGuardBilanOt(so('/api/sb', { cookie: 'z' }), {}, async () => { throw new Error('boom'); })).rejects.toThrow();
    const ok = await dbGuardBilanOt(so('/api/sb', { cookie: 'z' }), {}, async () => new Response('x'));
    expect(ok.status).toBe(200);
  });
});

describe('belgi', () => {
  it('deterministik va qiymatni oshkor qilmaydi', () => { expect(belgi('abc')).toBe(belgi('abc')); expect(belgi('abc')).not.toContain('abc'); });
});

describe('apiYolNotogri: katta harfli yo‘l ruxsat qatlamini chetlab o‘tmaydi', () => {
  it('kanonik yo‘llar o‘tadi', () => {
    for (const y of ['/api/sb', '/api/sb-yoz', '/api/mobil/hujjat-yukla', '/api/desktop/auth', '/api/f2-buyruq/', '/api', '/api/'])
      expect(apiYolNotogri(y), y).toBe(false);
  });
  it('katta harf, %-kodlash va boshqa belgilar rad etiladi', () => {
    for (const y of ['/api/SB', '/api/Gas', '/API/kirish', '/Api/sb-yoz', '/api/Muhr-Isit', '/api/%67as', '/api/sb%2Dyoz', '/api/mobil/Yukla', '/api//gas', '/api/gas;x'])
      expect(apiYolNotogri(y), y).toBe(true);
  });
  it('/api dan tashqari yo‘llarga tegmaydi', () => {
    for (const y of ['/', '/admin/F2', '/assets/Index-AbC.js', '/apiX', '/android/QURAI.apk', '/bitim-eshik/AbC']) expect(apiYolNotogri(y), y).toBe(false);
  });
});
