import { describe, expect, it } from 'vitest';
import { qatlamYarat, SAHIFA_ALMASHDI, SB_PARALLEL, sahifaAlmashdiMi } from './tarmoq-qatlam';

/** Soxta server: har so'rov `kech` ms kutadi; signal bekor bo'lsa rad etiladi. */
function soxta(kech = 20) {
  const log: { url: string; body?: string; bekor: boolean }[] = [];
  let hozir = 0, eng = 0;
  const f = ((input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((hal, rad) => {
    const yoz = { url: String(input), body: typeof init?.body === 'string' ? init.body : undefined, bekor: false };
    log.push(yoz); hozir++; eng = Math.max(eng, hozir);
    const t = setTimeout(() => { hozir--; hal(new Response(JSON.stringify({ ok: true }), { status: 200 })); }, kech);
    init?.signal?.addEventListener('abort', () => { clearTimeout(t); hozir--; yoz.bekor = true; rad(init.signal!.reason); });
  })) as typeof fetch;
  return { f, log, eng: () => eng };
}
const sb = (soro: string, x = 0) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro, x }) });
const kut = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('tarmoq-qatlam', () => {
  it('umumiy GET\'lar (company/kompaniya-sozlama/tomon/profil/modullarim) bitta tarmoq chaqiruviga birlashadi va keshlanadi', async () => {
    const s = soxta(); const q = qatlamYarat(s.f, () => 'http://x');
    const urllar = ['/api/company?me=1', '/api/kompaniya-sozlama?kompaniya_id=5', '/api/tomon?bolim=a', '/api/profil', '/api/modullarim?kompaniya_id=5'];
    // 1 sahifada har biri 4 marta (turli komponentlar)
    const rs = await Promise.all(urllar.flatMap((u) => [1, 2, 3, 4].map(() => q.fetch(u))));
    expect(rs.every((r) => r.ok)).toBe(true);
    expect(await rs[0].json()).toEqual({ ok: true });   // clone ishlaydi, tana o'qiladi
    expect(s.log.length).toBe(5);
    await q.fetch('/api/company?me=1');                 // keshdan
    expect(s.log.length).toBe(5);
    await q.fetch('/api/company', { method: 'POST', body: '{}' });   // yozish keshni tozalaydi
    await q.fetch('/api/company?me=1');
    expect(s.log.filter((l) => l.url.includes('me=1')).length).toBe(2);
  });

  it('bir xil /api/sb tanasi birlashadi; parallellik SB_PARALLEL bilan cheklanadi', async () => {
    const s = soxta(); const q = qatlamYarat(s.f, () => 'http://x');
    const jami = 20;
    const rs = await Promise.all(Array.from({ length: jami }, (_, i) => q.fetch('/api/sb', sb('s' + (i % 12), 0))));
    expect(rs.length).toBe(jami);
    expect(s.log.length).toBe(12);                      // 20 chaqiruv -> 12 tarmoq
    expect(s.eng()).toBeLessThanOrEqual(SB_PARALLEL);
    expect(q.statistika().birlashdi).toBe(8);
  });

  it('sahifa almashganda navbatdagilar yuborilmaydi, yo\'ldagilari uziladi; umumiy so\'rovlar uzilmaydi', async () => {
    const s = soxta(80); const q = qatlamYarat(s.f, () => 'http://x');
    const sahifa = Array.from({ length: 16 }, (_, i) => q.fetch('/api/sb', sb('sahifa' + i)).then(() => 'ok', (e) => (sahifaAlmashdiMi(e) ? 'bekor' : 'xato')));
    const qobiq = q.fetch('/api/sb', sb('modul_holat_v1')).then(() => 'ok', () => 'xato');
    await kut(10);
    q.sahifaAlmashdi();
    const yangi = await q.fetch('/api/sb', sb('yangi')).then(() => 'ok');
    const natija = await Promise.all(sahifa);
    expect(natija.every((n) => n === 'bekor')).toBe(true);
    expect(await qobiq).toBe('ok');
    expect(yangi).toBe('ok');
    // 16 ta sahifa so'rovidan faqat SB_PARALLEL tasi yuborilgan edi; qolganlari hech qachon tarmoqqa chiqmadi
    const yuborilgan = s.log.filter((l) => l.body?.includes('sahifa')).length;
    expect(yuborilgan).toBeLessThanOrEqual(SB_PARALLEL);
    expect(SAHIFA_ALMASHDI).toBe('SAHIFA_ALMASHDI');
  });

  it('o\'lchov: bir sahifa (16 sb + 5 umumiy GET x4) — oldin/keyin', async () => {
    const urllar = ['/api/company?me=1', '/api/kompaniya-sozlama?kompaniya_id=5', '/api/tomon?bolim=a', '/api/profil', '/api/modullarim?kompaniya_id=5'];
    const sahifaYuki = (f: typeof fetch) => Promise.all([
      ...Array.from({ length: 16 }, (_, i) => f('/api/sb', sb('r' + (i % 10)))),   // 10 xil, ba'zilari takror
      ...urllar.flatMap((u) => [1, 2, 3, 4].map(() => f(u))),
    ]);
    const eski = soxta(); await sahifaYuki(eski.f);
    const yangi = soxta(); const q = qatlamYarat(yangi.f, () => 'http://x'); await sahifaYuki(q.fetch);
    // Oldingi sahifaning so'rovlari: 16 ta sb ketdi, foydalanuvchi keyingi sahifaga o'tdi
    const eski2 = soxta(); void sahifaYuki(eski2.f); await kut(5);
    const yangi2 = soxta(); const q2 = qatlamYarat(yangi2.f, () => 'http://x'); const p = sahifaYuki(q2.fetch).catch(() => undefined); await kut(5); q2.sahifaAlmashdi(); await p;
    // eslint-disable-next-line no-console
    process.stderr.write(`[OLCHOV] sahifa chaqiruvi: oldin=${eski.log.length} tarmoq, keyin=${yangi.log.length}; parallel max oldin=${eski.eng()} keyin=${yangi.eng()}; navigatsiyada yo'lda qolgan: oldin=${eski2.log.length} (hammasi bajariladi), keyin=${yangi2.log.filter((l) => !l.bekor).length} faol / ${yangi2.log.length} yuborilgan
`);
    expect(yangi.log.length).toBeLessThan(eski.log.length / 2);
  });
});
