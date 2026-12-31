import type { Page, Route } from '@playwright/test';

/**
 * PTO e2e uchun soxta BFF (Backend-for-Frontend): HAQIQIY server, baza, login YO'Q.
 * Barcha `/api/*` so'rovlari brauzer tarmoq qatlamida (page.route) javoblanadi; ma'lumot — sintetik.
 * Holat xotirada (MockHolat) turadi va yozuvlar (fakt, F-2 qoralama, tasdiq) uni o'zgartiradi,
 * shuning uchun keyingi o'qishlar yangilangan raqamlarni ko'rsatadi.
 */
export type Qator = Record<string, unknown>;
export type SoroqLog = { method: string; yol: string; tana: Record<string, unknown> | null };

export const KOMPANIYA_ID = 7;
export const OBYEKT_ID = 1001;

/**
 * Sinov soati: brauzer sahifasi SHU vaqtda yashaydi, haqiqiy kalendar emas. Soxta serverdagi oy va sanalar ham shundan hisoblanadi,
 * shuning uchun yil yoki oy almashganda sinov o'zidan-o'zi yiqilmaydi. Boshqa vaqt kerak bo'lsa: `MockSozlama.soat`.
 */
export const SINOV_SOATI = '2026-12-28T14:00:00+05:00';
/** Vaqtning Toshkentdagi oyi «YYYY-MM» (ilova va server oyni Toshkent vaqti bilan oladi). Ilova kodi ataylab chaqirilmaydi. */
export const toshkentOyi = (soat: string): string => new Date(Date.parse(soat) + 5 * 3600_000).toISOString().slice(0, 7);

export type MockHolat = {
  jadvallar: Record<string, Qator[]>;
  log: SoroqLog[];
  /** Hech kimga mos kelmagan so'rovlar (yozish bo'lsa test yiqiladi). */
  mosKelmadi: SoroqLog[];
  /** Sahifa va soxta server soati (ISO). */
  soat: string;
};

export type MockSozlama = {
  /** soro (RPC o'qish) -> javob `natija`; funksiya (tana, holat) beradi. */
  soro: Record<string, (tana: Record<string, unknown>, h: MockHolat) => unknown>;
  /** sb-yoz `amal` -> to'liq JSON javob. */
  yoz: Record<string, (tana: Record<string, unknown>, h: MockHolat) => unknown>;
  /** boshqa GET/POST yo'llar: `/api/<nom>` -> JSON. */
  yol?: Record<string, (tana: Record<string, unknown> | null, url: URL, h: MockHolat) => unknown>;
  jadvallar: Record<string, Qator[]>;
  /** Sinov soati (ISO, vaqt mintaqasi bilan); berilmasa SINOV_SOATI. */
  soat?: string;
};

/** PostgREST uslubidagi eng sodda filtr: `ustun=eq.5&id=gt.3` (faqat shu loyihada ishlatiladigan operatorlar). */
function filtrla(qatorlar: Qator[], filtr: string | undefined): Qator[] {
  if (!filtr) return qatorlar;
  const shartlar = filtr.split('&').filter(Boolean).map((s) => {
    const i = s.indexOf('=');
    const [op, ...q] = s.slice(i + 1).split('.');
    return { ustun: s.slice(0, i), op, qiymat: q.join('.') };
  });
  return qatorlar.filter((r) => shartlar.every(({ ustun, op, qiymat }) => {
    const v = r[ustun];
    const son = Number(qiymat);
    const raqamli = qiymat !== '' && Number.isFinite(son) && typeof v === 'number';
    switch (op) {
      case 'eq': return raqamli ? v === son : String(v) === qiymat;
      case 'neq': return raqamli ? v !== son : String(v) !== qiymat;
      case 'gt': return Number(v) > son;
      case 'gte': return Number(v) >= son;
      case 'lt': return Number(v) < son;
      case 'lte': return Number(v) <= son;
      case 'in': {
        const royxat = qiymat.replace(/^\(|\)$/g, '').split(',');
        return royxat.includes(String(v));
      }
      case 'is': return qiymat === 'null' ? v == null : v != null;
      default: return true;
    }
  }));
}

function tartibla(qatorlar: Qator[], tartib: string | undefined): Qator[] {
  if (!tartib) return qatorlar;
  const [ustun, yon] = tartib.split(',')[0].split('.');
  const k = yon === 'desc' ? -1 : 1;
  return [...qatorlar].sort((a, b) => {
    const x = a[ustun] as number | string | null; const y = b[ustun] as number | string | null;
    if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
    return (x < y ? -1 : x > y ? 1 : 0) * k;
  });
}

export async function mockBffOrnat(page: Page, s: MockSozlama): Promise<MockHolat> {
  const h: MockHolat = { jadvallar: structuredClone(s.jadvallar), log: [], mosKelmadi: [], soat: s.soat ?? SINOV_SOATI };
  // Soat belgilanadi, lekin to'xtamaydi: taymerlar odatdagidek yuradi, sahifa almashganda ham saqlanadi.
  await page.clock.setSystemTime(new Date(h.soat));
  const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

  // Faqat /api/... (dev serverda /src/api/*.ts modullari ham **/api/** ga mos kelardi).
  await page.route((url) => url.pathname.startsWith('/api/'), async (r) => {
    const req = r.request();
    const url = new URL(req.url());
    let tana: Record<string, unknown> | null = null;
    try { tana = req.postData() ? JSON.parse(req.postData()!) as Record<string, unknown> : null; } catch { tana = null; }
    const yozuv: SoroqLog = { method: req.method(), yol: url.pathname + url.search, tana };
    h.log.push(yozuv);

    // Haqiqiy login yo'q: sessiya tarmoq qatlamida taqlid qilinadi.
    if (url.pathname === '/api/sessiya') {
      return json(r, { ok: true, rol: 'boss', email: 'e2e@example.test', yozaOladi: true, tugaydi: 4102444800, foydalanuvchi_id: 1, kompaniyalar: [KOMPANIYA_ID] });
    }
    if (url.pathname === '/api/company' && url.searchParams.get('me') === '1') {
      return json(r, {
        ok: true, platform_role: 'none',
        foydalanuvchi: { id: 1, login: 'e2e', ism: 'Sinov foydalanuvchi', email: 'e2e@example.test', holat: 'faol' },
        azoliklar: [{ azolik_id: 1, kompaniya_id: KOMPANIYA_ID, nom: 'Sinov MChJ', kod: 'SNV', rol: 'boss', is_director: true, holat: 'faol', faol: true, turi: 'tashkilot' }],
        jami: 1, onboarding_kerak: false,
        context_kompaniyalar: [{
          kompaniya_id: KOMPANIYA_ID, nom: 'Sinov MChJ', kod: 'SNV', faol: true, membership_role: 'boss', effective_role: 'boss', is_director: true, turi: 'tashkilot',
          permissions: ['fakt.read', 'fakt.write', 'f2.read', 'f2.prepare', 'f2.approve', 'f2.import', 'smeta.read', 'smeta.write', 'document.read', 'financial.read'],
        }],
      });
    }
    // Server tomon ruxsat tekshiruvi (RuxsatGuard): hammasiga ruxsat.
    if (url.pathname === '/api/company' && url.searchParams.get('authorize') === '1') return json(r, { ok: true, allowed: true, platform_role: 'none', membership_role: 'boss', permissions: [], company_id: KOMPANIYA_ID });
    // Shaxsiy ish joyini ta'minlash (KompaniyaKontekst, bir martalik, idempotent): sinov foydalanuvchida allaqachon tashkilot bor.
    // Odam sozlamalari (oxirgi obyekt va h.k.): GET bo'sh ro'yxat, POST qabul qilinadi.
    if (url.pathname === '/api/foydalanuvchi-sozlama') return json(r, r.request().method() === 'GET' ? { ok: true, sozlamalar: [] } : { ok: true, ozgardi: true });
    if (url.pathname === '/api/shaxsiy-ish-joyi') return json(r, { ok: true, kompaniya_id: 2, yangi: false });
    if (url.pathname === '/api/modullarim') return json(r, { ok: true, tanlangan: ['fakt', 'f2'], tartib: [], versiya: 1 });

    if (url.pathname === '/api/sb' && tana) {
      const soro = tana.soro as string | undefined;
      if (soro) {
        if (soro === 'obuna_holat_v1') return json(r, { ok: true, natija: { ok: false } });
        if (soro === 'modul_holat_v1') return json(r, { ok: true, natija: { ok: true, modullar: [] } });
        if (soro === 'tizim_xaritasi_ruxsat_tekshir_v1') return json(r, { ok: true, natija: { ok: true, ruxsat: false, superadmin: false } });
        const f = s.soro[soro];
        if (f) return json(r, { ok: true, natija: f(tana, h) });
        h.mosKelmadi.push(yozuv);
        return json(r, { ok: true, natija: { ok: true, qatorlar: [] } });
      }
      const jadval = tana.jadval as string;
      const asos = h.jadvallar[jadval];
      if (!asos) h.mosKelmadi.push(yozuv);
      const q = tartibla(filtrla(asos ?? [], tana.filtr as string | undefined), tana.tartib as string | undefined)
        .slice(0, Number(tana.limit ?? 200000));
      return json(r, { ok: true, qatorlar: q, soni: q.length, jamiServerda: q.length, toliq: true });
    }
    /* /api/kesh (hisob keshi, POST): t2_kesh_akt_reestr_v1 -> asl `akt_reestr_obyekt_v1` taqlidi (javob shakli /api/sb bilan bir xil). */
    if (url.pathname === '/api/kesh' && tana) {
      // F-2 narx signali: haqiqiy narx yo'q kompaniya (signal ko'rinmaydi).
      if (tana.rpc === 't2_kesh_pul_f2_narx_v1') return json(r, { ok: true, natija: { ok: true, narxBor: false, tekshirildi: 0, nomalum: 0, arzon: [], qimmat: [], zarar: null, foyda: null } });
      const asl = ({ t2_kesh_akt_reestr_v1: 'akt_reestr_obyekt_v1', t2_kesh_rahbar_panel_v1: 'rahbar_panel_v1', t2_kesh_akt_summa_v1: 'akt_summa_paket_v1' } as Record<string, string>)[String(tana.rpc)];
      const f = asl ? s.soro[asl] : undefined;
      if (f) return json(r, { ok: true, natija: f(tana, h) });
      h.mosKelmadi.push(yozuv);
      return json(r, { ok: true, natija: { ok: true, qatorlar: [] } });
    }
    if (url.pathname === '/api/sb-yoz' && tana) {
      const f = s.yoz[String(tana.amal)];
      if (f) return json(r, f(tana, h));
      h.mosKelmadi.push(yozuv);
      return json(r, { ok: false, error: `e2e mock: ${String(tana.amal)} amali taqlid qilinmagan` }, 400);
    }
    const yol = s.yol?.[url.pathname];
    if (yol) return json(r, yol(tana, url, h));

    // Qolgan o'qishlar (bildirishnoma, qulf, profil, ...) — bo'sh muvaffaqiyat; yozish bo'lsa test buni ushlaydi.
    if (req.method() !== 'GET') h.mosKelmadi.push(yozuv);
    return json(r, { ok: true, qatorlar: [], natija: { ok: true, qatorlar: [] } });
  });
  return h;
}
