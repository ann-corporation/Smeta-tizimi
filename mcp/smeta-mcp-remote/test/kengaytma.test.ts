import { describe, expect, it } from 'vitest';
import { havolalarYig, kompaniyalargaAylantir } from '../src/doira';
import { kattaOzgarish, MASOFAVIY_TOOLLAR, masofaviyChaqir, OQISH, SUPERADMIN_MASOFAVIY, superadminChaqir, TAQIQLANGAN, YOZISH, yozishArgs } from '../src/siyosat';
import { masofaviyServer } from '../src/mcp';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { mockMuhit } from '../../smeta-mcp/test/mock';
import { propsSess, type Vakolat } from '../src/vakolat';

const YARATUVCHI: Vakolat = {
  foydalanuvchiId: 7,
  superadmin: false,
  kompaniyalar: [{ kompaniya_id: 2, rol: 'pto' }],
  sess: propsSess({ foydalanuvchi_id: 7, login: 'pto', iat: Date.now() }),
};

describe('masofaviy MCP kengaytmasi (policy, doira, xavf)', () => {
  const yangiOqish = [
    'f2_podval_korish', 'f2_tarix', 'smeta_versiyalar', 'rahbar_panel', 'shartnoma_svod', 'obyekt_moliya',
    'ombor_qoldiq', 'ombor_tarix', 'm29_royxat', 'aosr_royxat', 'topshiriq_royxat',
  ];
  const yangiYozish = ['f2_tuzatish', 'f2_podval', 'forma3_bog', 'ish_tahrir', 'resurs_ish_zamena', 'bolim_yarat', 'smeta_ozgarish', 'm29', 'aosr', 'topshiriq'];

  it('barcha yangi toollar ro\'yxatda, noyob, TAQIQLANGAN ga kirmaydi', () => {
    const nomlar = MASOFAVIY_TOOLLAR.map((t) => t.nom);
    expect(new Set(nomlar).size).toBe(nomlar.length);
    for (const n of TAQIQLANGAN) expect(nomlar).not.toContain(n);
    for (const n of yangiOqish) expect(OQISH.some((t) => t.nom === n && !t.yozadi)).toBe(true);
    for (const n of yangiYozish) {
      const t = YOZISH.find((x) => x.nom === n)!;
      expect(t, n).toBeTruthy();
      expect(t.yozadi).toBe(true);
      expect(yozishArgs(t, {})).toMatchObject({ haqiqiy: false, args: { dry_run: true } });
      expect(yozishArgs(t, { dry_run: false })).toHaveProperty('xato');
      expect(yozishArgs(t, { dry_run: false, tasdiq: true })).toMatchObject({ haqiqiy: true, args: { dry_run: false } });
    }
  });

  it('yangi o\'qish toollari faqat o\'qish huquqli (kuzatuvchi) foydalanuvchi uchun tasdiqsiz ishlaydi', async () => {
    const RAHBAR: Vakolat = {
      foydalanuvchiId: 19,
      superadmin: false,
      kompaniyalar: [{ kompaniya_id: 2, rol: 'rahbar' }],
      sess: {
        ...propsSess({ foydalanuvchi_id: 19, login: 'reader', iat: Date.now() }),
        rol: 'rahbar',
        kompaniyalar: [{ kompaniya_id: 2, rol: 'rahbar' }],
      },
    };
    const { mu } = mockMuhit((sql) => {
      if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'rahbar' }];
      if (sql.includes('from public.t2_obyekt o where o.id')) return [{ id: 10, kompaniya_id: 2 }];
      if (sql.includes('from public.t2_obyekt where id')) return [{ id: 10, nom: 'Obyekt', kompaniya_id: 2 }];
      if (sql.includes('from public.t2_akt a left join')) return [{ id: 20, kompaniya_id: 2 }];
      if (sql.includes('from public.t2_akt where id')) return [{ id: 20, obyekt_id: 10, kompaniya_id: 2, tur: 'f2', holat: 'qoralama', lifecycle_status: 'draft', versiya: 1, raqam: '1', oy: '2026-10-01' }];
      if (sql.includes('from public.t2_akt_podval')) return [];
      if (sql.includes('t2_akt_podval_ol_v1')) return [{ r: null }];
      if (sql.includes('from public.t2_m29_hujjat')) return [{ id: 31, obyekt_id: 10, davr: '2026-10', holat: 'bajarildi' }];
      if (sql.includes('from public.t2_aosr_reestr_v2')) return [{ id: 41, raqam: 'A-1', holat: 'yangi' }];
      if (sql.includes('from public.t2_kompaniya')) return [{ id: 2, kompaniya_id: 2 }];
      if (sql.includes('from public.t2_topshiriq')) return [{ id: 51, kompaniya_id: 2, sarlavha: 'Topshiriq', holat: 'berildi' }];
      return [];
    });

    const f2p = await masofaviyChaqir(OQISH.find((t) => t.nom === 'f2_podval_korish')!, mu, RAHBAR, { akt_id: 20 }, () => {});
    expect(Boolean(f2p.isError)).toBe(false);
    const m29r = await masofaviyChaqir(OQISH.find((t) => t.nom === 'm29_royxat')!, mu, RAHBAR, { obyekt_id: 10 }, () => {});
    expect(Boolean(m29r.isError)).toBe(false);
    const aosrr = await masofaviyChaqir(OQISH.find((t) => t.nom === 'aosr_royxat')!, mu, RAHBAR, { obyekt_id: 10 }, () => {});
    expect(Boolean(aosrr.isError)).toBe(false);
    const topr = await masofaviyChaqir(OQISH.find((t) => t.nom === 'topshiriq_royxat')!, mu, RAHBAR, { kompaniya_id: 2 }, () => {});
    expect(Boolean(topr.isError)).toBe(false);

    // Xuddi shu rahbar (faqat o'qish) haqiqiy yozish (m29 dry_run:false + tasdiq:true) da rad etiladi
    const m29y = await masofaviyChaqir(YOZISH.find((t) => t.nom === 'm29')!, mu, RAHBAR, {
      amal: 'bajar', obyekt_id: 10, davr: '2026-10', qatorlar: [{ nomi: 'Beton', birligi: 'm3', miqdor: 1 }], dry_run: false, tasdiq: true,
    }, () => {});
    expect(m29y.isError).toBe(true);
    expect(m29y.content[0].text).toMatch(/RUXSAT_YOQ/);
  });

  it('doira: yangi domen ID lari (forma3, m29, aosr, sklad, ozgarish, topshiriq, source_akt_id, obyekt_ids) yig\'iladi va tekshiriladi', async () => {
    const h = havolalarYig('forma3_bog', { forma3_id: 11, akt_ids: [21, 22] });
    expect([...h.forma3]).toEqual([11]);
    expect([...h.akt]).toEqual([21, 22]);

    const h2 = havolalarYig('resurs_ish_zamena', { obyekt_id: 10, resurs_qator_id: 31, eski_qator_id: 32, ishlar: [] });
    expect([...h2.obyekt]).toEqual([10]);
    expect([...h2.qator].sort()).toEqual([31, 32]);

    const h3 = havolalarYig('obyekt_moliya', { kompaniya_id: 2, obyekt_ids: [10, 12] });
    expect([...h3.kompaniya]).toEqual([2]);
    expect([...h3.obyekt].sort()).toEqual([10, 12]);

    const h4 = havolalarYig('f2_tuzatish', { source_akt_id: 20, reason: 'x' });
    expect([...h4.akt]).toEqual([20]);

    const h5 = havolalarYig('m29', { m29_id: 41 });
    const h6 = havolalarYig('aosr', { aosr_id: 51 });
    const h7 = havolalarYig('ombor_qoldiq', { kompaniya_id: 2, sklad_id: 61 });
    const h8 = havolalarYig('smeta_ozgarish', { ozgarish_id: 71 });
    expect([...h5.m29]).toEqual([41]);
    expect([...h6.aosr]).toEqual([51]);
    expect([...h7.sklad]).toEqual([61]);
    expect([...h8.ozgarish]).toEqual([71]);

    // Begona forma3_id masofaviy chaqiruvni to'sadi
    const { mu } = mockMuhit((sql) => {
      if (sql.includes('from public.t2_forma3')) return [{ id: 11, kompaniya_id: 999 }];
      if (sql.includes('from public.t2_akt')) return [{ id: 21, kompaniya_id: 2 }];
      return [];
    });
    const res = await masofaviyChaqir(YOZISH.find((t) => t.nom === 'forma3_bog')!, mu, YARATUVCHI, { forma3_id: 11, akt_ids: [21] }, () => {});
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toMatch(/RUXSAT_YOQ/);
  });

  it('topshiriq: pudratchi kompaniya (ijrochi_kompaniya_id) o\'ziga berilgan topshiriqni ko\'ra oladi va o\'tkaza oladi', async () => {
    const { mu } = mockMuhit((sql) => {
      if (sql.includes('from public.t2_topshiriq t')) return [{ id: 91, kompaniya_id: 2 }];
      if (sql.includes('from public.t2_kompaniya k')) return [{ id: 2, kompaniya_id: 2 }];
      return [];
    });
    const r = await mu.oqish((m) => kompaniyalargaAylantir(m, havolalarYig('topshiriq', { kompaniya_id: 2, topshiriq_id: 91 }), [2]));
    expect(r.topilmadi).toEqual([]);
    expect([...r.kompaniyalar]).toEqual([2]);
  });

  it('xavf chegarasi: m29, aosr, forma3_bog, resurs_ish_zamena va v0.4.0 limitlari ishlaydi', () => {
    const arr = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    expect(kattaOzgarish('m29', { qatorlar: arr(151) })).toMatch(/chegarasi 150/);
    expect(kattaOzgarish('aosr', { qator_ids: arr(151) })).toMatch(/chegarasi 150/);
    expect(kattaOzgarish('forma3_bog', { akt_ids: arr(101) })).toMatch(/chegarasi 100/);
    expect(kattaOzgarish('resurs_ish_zamena', { ishlar: arr(11) })).toMatch(/chegarasi 10/);
    expect(kattaOzgarish('moliya_yoz', { qatorlar: arr(151) })).toMatch(/chegarasi 150/);
    expect(kattaOzgarish('kadr_yoz', { kadr_ids: arr(151) })).toMatch(/chegarasi 150/);
  });

  it('v0.4.0 kompaniya toollari ro\'yxatda, yangi doira ID lari va superadmin izolyatsiyasi ishlaydi', async () => {
    const nomlar = MASOFAVIY_TOOLLAR.map((t) => t.nom);
    for (const n of ['kompaniya_holat', 'shartnoma_royxat', 'narx_manba_royxat', 'kadr_holat', 'taminot_royxat']) {
      expect(OQISH.some((t) => t.nom === n && !t.yozadi)).toBe(true);
    }
    for (const n of ['azolik_boshqar', 'obyekt_boshqar', 'shartnoma_boshqar', 'moliya_yoz', 'narx_manba', 'kadr_yoz', 'taminot_boshqar', 'smeta_versiya_boshqar']) {
      expect(YOZISH.some((t) => t.nom === n && t.yozadi)).toBe(true);
    }
    for (const s of ['tizim_holat', 'audit_va_navbat', 'kompaniya_boshqar', 'ai_nazorat']) {
      expect(nomlar).not.toContain(s);
      expect(SUPERADMIN_MASOFAVIY.some((t) => t.nom === s)).toBe(true);
    }

    const h = havolalarYig('azolik_boshqar', { azolik_id: 11, tolov_id: 22, versiya_id: 33, kadr_ids: [44], zayavka_id: 55 });
    expect([...h.azolik]).toEqual([11]);
    expect([...h.tolov]).toEqual([22]);
    expect([...h.versiya]).toEqual([33]);
    expect([...h.kadr]).toEqual([44]);
    expect([...h.zayavka]).toEqual([55]);

    const { mu } = mockMuhit(() => []);
    // Oddiy foydalanuvchi superadminChaqir orqali ham rad etiladi va listTools da ko'rmaydi
    const denied = await superadminChaqir(SUPERADMIN_MASOFAVIY[0], mu, YARATUVCHI, {}, () => {});
    expect(denied.isError).toBe(true);
    expect(denied.content[0].text).toMatch(/RUXSAT_YOQ/);

    const SA: Vakolat = { ...YARATUVCHI, superadmin: true };
    const sNormal = masofaviyServer(mu, YARATUVCHI);
    const sAdmin = masofaviyServer(mu, SA);
    const [a1, b1] = InMemoryTransport.createLinkedPair();
    const [a2, b2] = InMemoryTransport.createLinkedPair();
    await Promise.all([sNormal.connect(a1), sAdmin.connect(a2)]);
    const c1 = new Client({ name: 't1', version: '1' });
    const c2 = new Client({ name: 't2', version: '1' });
    await Promise.all([c1.connect(b1), c2.connect(b2)]);
    const l1 = (await c1.listTools()).tools.map((x) => x.name);
    const l2 = (await c2.listTools()).tools.map((x) => x.name);
    expect(l1).not.toContain('tizim_holat');
    expect(l1).not.toContain('kompaniya_boshqar');
    expect(l2).toEqual(expect.arrayContaining(['tizim_holat', 'audit_va_navbat', 'kompaniya_boshqar', 'ai_nazorat']));
    await Promise.all([c1.close(), c2.close()]);

    // Superadmin yozuvda ham tasdiq:true majburiy
    const kp = SUPERADMIN_MASOFAVIY.find((t) => t.nom === 'kompaniya_boshqar')!;
    const noConfirm = await superadminChaqir(kp, mu, SA, { amal: 'token_toldir', kompaniya_id: 2, miqdor: 100, dry_run: false }, () => {});
    expect(noConfirm.isError).toBe(true);
    expect(noConfirm.content[0].text).toMatch(/tasdiq:true/);
  });
});
