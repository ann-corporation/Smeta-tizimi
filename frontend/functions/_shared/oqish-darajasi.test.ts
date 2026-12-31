/** /api/sb oq ro'yxatidagi har nom pul/kadr bo'yicha ko'rib chiqilganmi va har rol nimani ola oladi. */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { KESH_RPC, keshAsl } from './kesh-rpc';
import { HUJJAT_OQISHI, NAZORAT_OQISH, OQISH_ANIQ, PUL_USTUNLARI } from './oqish-darajasi';
import { dataPermission, oqishRuxsati, requestPermission } from './permission-policy';
import { pulYashirish } from './pul-yashirish';
import { ruxsatBormi } from './role-authority';

const izohsiz = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const manba = readFileSync(resolve(__dirname, '../api/sb.ts'), 'utf8');
const oraliq = (dan: string, gacha: string) => { const i = manba.indexOf(dan), j = manba.indexOf(gacha, i); expect(i, dan).toBeGreaterThan(-1); expect(j, gacha).toBeGreaterThan(i); return izohsiz(manba.slice(i, j)); };
const JADVALLAR = [...oraliq('const RUXSAT_JADVALLAR = new Set([', ']);').matchAll(/'([a-z][a-z0-9_]*)'/g)].map((m) => m[1]);
const RPCLAR = [...oraliq('const OQISH_RPC:', 'const tur = OQISH_RPC').matchAll(/^\s*([a-z][a-z0-9_]*): '/gm)].map((m) => m[1]);
const KESH_ASLI = KESH_RPC.map((n) => keshAsl(n) as string);
const HAMMA = [...JADVALLAR, ...RPCLAR, ...KESH_ASLI];
const sukutda = (n: string) => dataPermission(n, false) === 'document.read';

describe('qo‘riqchi: yangi nom jimgina document.read ga tushmaydi', () => {
  it('oq ro‘yxat to‘liq o‘qildi', () => { expect(JADVALLAR.length).toBeGreaterThan(75); expect(RPCLAR.length).toBeGreaterThan(110); expect(JADVALLAR).toContain('t2_kadr_royxat'); expect(RPCLAR).toContain('qarz_svod_v1'); });
  it('document.read da qolgan har nom HUJJAT_OQISHI da sababi bilan yozilgan (pul/kadr bersa - OQISH_ANIQ ga)', () => {
    expect(HAMMA.filter((n) => sukutda(n) && !Object.hasOwn(HUJJAT_OQISHI, n))).toEqual([]);
  });
  it('ro‘yxatlarda eskirgan yoki ikki joyda turgan nom yo‘q', () => {
    expect(Object.keys(HUJJAT_OQISHI).filter((n) => !HAMMA.includes(n) || !sukutda(n))).toEqual([]);
    expect(Object.keys(OQISH_ANIQ).filter((n) => !HAMMA.includes(n) && !HAMMA.includes('t2_' + n))).toEqual([]);
    expect(Object.keys(PUL_USTUNLARI).filter((n) => !JADVALLAR.includes(n))).toEqual([]);
  });
  it('«shlyuz yashiradi» degan jadvalda pul ustuni ko‘rsatilgan, nomida pul so‘zi borlar «pulsiz» deb yozilmagan', () => {
    for (const [n, q] of Object.entries(HUJJAT_OQISHI)) if (n.startsWith('t2_') && 'yashiradi' in q) expect(PUL_USTUNLARI[n], n).toBeTruthy();
    expect(Object.entries(HUJJAT_OQISHI).filter(([n, q]) => 'pulsiz' in q && /summa|narx|maosh|qarz|tolov|xarajat|foyda|moliya|kadr_royxat|xodimlar|byudjet/.test(n)).map(([n]) => n)).toEqual([]);
  });
  it('«baza so‘raydi / baza yashiradi» deb yozilgan funksiyaning oxirgi ta‘rifida shu haqiqatan bor', () => {
    const papka = resolve(__dirname, '../../../supabase/migrations');
    const fayllar = readdirSync(papka).filter((f) => f.endsWith('.sql') && !/\.(rollback|acceptance|reconciliation)\.sql$/.test(f)).sort();
    const matn = new Map(fayllar.map((f) => [f, readFileSync(resolve(papka, f), 'utf8')]));
    const oxirgi = (xom: string) => { const nom = xom.replace(/^t2_/, ''); let t = ''; for (const s of matn.values()) { const m = [...s.matchAll(new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+public\\.t2_${nom}\\s*\\(`, 'gi'))].at(-1); if (m) t = s.slice(m.index, s.indexOf('create or replace function', m.index + 30) > 0 ? s.indexOf('create or replace function', m.index + 30) : undefined); } return t; };
    const xato: string[] = [];
    for (const [n, q] of Object.entries(HUJJAT_OQISHI)) {
      if ('rpc' in q && !oxirgi(n).includes(q.rpc)) xato.push(`${n}: ${q.rpc}`);
      if ('yashiradi' in q && q.yashiradi === 'baza' && !/financial\.read|_t2_tomon_pul_korinadi/.test(oxirgi(n))) xato.push(`${n}: yashirish yo‘q`);
    }
    expect(xato).toEqual([]);
  });
});

type Rol = keyof typeof ROLE_PERMISSIONS;
const ROLLAR = Object.keys(ROLE_PERMISSIONS) as Rol[];
const q = (s = '') => new URLSearchParams(s);
/** Middleware qoidasi: superadmin hammasi; boshqa rolda company.read + talab. */
const otadi = (rol: Rol, api: string, method: string, b: Record<string, unknown>, s = '') => { const l = ROLE_PERMISSIONS[rol] as readonly string[]; const p = requestPermission(api, method, b, q(s)); return l.includes('company.read') && (p == null || ruxsatBormi(l, p)); };
const kimga = (nom: string) => ROLLAR.filter((r) => otadi(r, 'sb', 'POST', nom.startsWith('t2_') ? { jadval: nom } : { soro: nom })).sort();
const BOSH = ['admin', 'boss', 'superadmin'];
const SMETA = [...BOSH, 'bosh_muhandis', 'bugalter', 'buyurtmachi', 'ekspert', 'kuzatuvchi', 'prorab', 'pto', 'pudratchi', 'rahbar', 'smetachi', 'tender'].sort();

describe('har rol: nima ochiq, nima yopiq', () => {
  it.each([
    ['ai_umumiy', SMETA], ['ai_kontekst', SMETA], ['shartnoma_qamrov_ol_v1', SMETA], ['resurs_qidir_v1', SMETA], ['t2_ozgarish', SMETA], ['t2_sozlama', SMETA],
    ['t2_topilmaganlar', SMETA.filter((r) => r !== 'kuzatuvchi')],
    ['t2_birja_taklif', [...BOSH, 'bugalter', 'omborchi', 'prorab', 'pto', 'rahbar', 'taminotchi', 'tender'].sort()],
    ['t2_audit_reestr', [...BOSH, 'rahbar']], ['t2_hodisa_lenta', [...BOSH, 'bugalter', 'buyurtmachi', 'rahbar'].sort()],
    ['qarz_svod_v1', [...BOSH, 'bugalter', 'buyurtmachi', 'rahbar'].sort()], ['qarzdorlik_royxat_v1', [...BOSH, 'bugalter', 'buyurtmachi', 'rahbar'].sort()],
    ['t2_kadr_royxat', [...BOSH, 'bugalter', 'kadr', 'prorab', 'pto', 'rahbar'].sort()], ['hr_kpi_v1', [...BOSH, 'bugalter', 'rahbar'].sort()],
    ['hr_oy_v1', [...BOSH, 'brigadir', 'bugalter', 'kadr', 'prorab', 'pto', 'rahbar'].sort()],
    ['hr_xodimlar_v1', [...BOSH, 'brigadir', 'bugalter', 'kadr', 'prorab', 'pto', 'rahbar'].sort()], // brigadir davomat yozadi: maoshsiz ro'yxatni baza o'zi toraytiradi
  ] as [string, string[]][])('%s', (nom, rollar) => expect(kimga(nom)).toEqual([...rollar].sort()));
  it('qatori hammaga kerak bo‘lgan ro‘yxatlar avvalgidek ochiq (summasi alohida yashirinadi)', () => {
    for (const rol of ['laborant', 'usta', 'brigadir', 'omborchi', 'taminotchi', 'mexanik', 'kadr', 'inspektor', 'sifat', 'mehnat_muhofaza', 'loyihachi', 'dispetcher'] as Rol[])
      for (const nom of ['t2_obyekt_jami', 't2_shartnoma', 't2_sklad_harakat', 't2_sklad_qoldiq', 't2_kontragent_royxat', 't2_texnika_royxat', 't2_aosr_reestr_v2', 'shartnoma_liniya_v1', 'hr_hse_royxat_v1']) expect(kimga(nom), `${rol} ${nom}`).toContain(rol);
  });
  it('«Mening oyligim» va modul holati har a‘zoga: darvoza va sb.ts bir xil javob beradi', () => {
    for (const rol of ['haydovchi', 'ishchi', 'qorovul', 'kassir', 'usta'] as Rol[]) for (const soro of ['hr_men_v1', 'modul_holat_v1']) { expect(otadi(rol, 'sb', 'POST', { soro }), `${rol} ${soro}`).toBe(true); expect(ruxsatBormi(ROLE_PERMISSIONS[rol] as readonly string[], oqishRuxsati({ soro })), `${rol} ${soro} sb.ts`).toBe(true); }
  });
  it('hujjat-nazorat GET: smeta, F-2 va Forma 3 summalari laborant va ustaga yopiq, PTO, prorab, buxgalterga ochiq', () => {
    for (const amal of Object.keys(NAZORAT_OQISH)) {
      for (const rol of ['laborant', 'usta', 'brigadir', 'mexanik', 'omborchi', 'geodezist', 'kadr', 'inspektor'] as Rol[]) expect(otadi(rol, 'hujjat-nazorat', 'GET', {}, 'amal=' + amal), `${rol} ${amal}`).toBe(false);
      for (const rol of ['boss', 'rahbar', 'pto', 'prorab', 'bugalter', 'bosh_muhandis', 'smetachi', 'kuzatuvchi'] as Rol[]) expect(otadi(rol, 'hujjat-nazorat', 'GET', {}, 'amal=' + amal), `${rol} ${amal}`).toBe(true);
    }
    expect(requestPermission('hujjat-nazorat', 'GET', {}, q())).toBe('smeta.read'); expect(requestPermission('hujjat-nazorat', 'GET', {}, q('amal=pto-qarz'))).toBe('smeta.read');
  });
  it('hujjat-nazorat handleridagi har GET amal ro‘yxatda bor; ro‘yxatda yo‘g‘i hech bir lavozimga ochilmaydi', () => {
    const h = readFileSync(resolve(__dirname, '../api/hujjat-nazorat.ts'), 'utf8'); const get = izohsiz(h.slice(h.indexOf('onRequestGet'), h.indexOf('onRequestPost')));
    const amallar = [...new Set([...get.matchAll(/(?:amal === |case )'([a-z0-9-]+)'/g)].map((m) => m[1]))];
    expect(amallar.length).toBeGreaterThan(14); expect(amallar.filter((a) => !Object.hasOwn(NAZORAT_OQISH, a))).toEqual([]);
    for (const rol of ROLLAR.filter((r) => r !== 'superadmin')) expect(otadi(rol, 'hujjat-nazorat', 'GET', {}, 'amal=yangi-nomalum'), rol).toBe(false);
  });
  it('hamkasblar emaili: faqat a’zolarni boshqaradigan yoki kadrlar bilan ishlaydiganga; ism va login ro‘yxatda qoladi', () => {
    const q0 = { azolik_id: 1, kompaniya_id: 17, rol: 'pto', login: 'sinov', email: 'a@b.uz', ism: 'Sinov' };
    const kor = (rol: Rol) => { const s = { rol, kompaniyalar: [{ kompaniya_id: 17, rol }], permissionsByCompany: { 17: [...ROLE_PERMISSIONS[rol]] } } as never; const r = pulYashirish('t2_azolik_royxat', { filtr: 'kompaniya_id=eq.17', tartib: 'login.asc' }, s); return r.ok ? r.qolla([q0]).qatorlar[0] as typeof q0 : null; };
    for (const rol of ['boss', 'admin', 'kadr'] as Rol[]) expect(kor(rol)?.email, rol).toBe('a@b.uz');
    for (const rol of ['usta', 'omborchi', 'ishchi', 'kassir', 'laborant', 'prorab'] as Rol[]) { expect(kor(rol)?.email, rol).toBe(ROLE_PERMISSIONS[rol].includes('hr.read' as never) ? 'a@b.uz' : null); expect(kor(rol)?.login, rol).toBe('sinov'); }
  });
  it('yozish tasnifi o‘zgarmadi', () => { for (const n of ['sozlama_saqla', 'hr_xodim_saqla_v1', 'kadr_yarat', 'ozgarish']) expect(dataPermission(n, true)).not.toBe(OQISH_ANIQ[n] ?? ''); });
});
