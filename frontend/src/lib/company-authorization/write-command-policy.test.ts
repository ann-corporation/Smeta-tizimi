import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DINAMIK_BUYRUQLAR, RUXSATSIZ_BUYRUQ, WRITE_COMMAND_POLICY, writeCommandPermission } from '../../../functions/_shared/write-command-policy';
import { requestPermission } from '../../../functions/_shared/permission-policy';

/* Smeta Network auditi P0 (2026-10-21): har yozish buyrug'i — aniq ruxsat; reyestrda yo'q — rad (fail-closed). */
const manba = readFileSync(join(process.cwd(), 'functions/api/sb-yoz.ts'), 'utf8');
const blok = manba.slice(manba.indexOf('const AMALLAR = {'), manba.indexOf('} as const;'));
const amallar = [...blok.matchAll(/^\s+([a-z0-9_]+):\s*\{/gm)].map((m) => m[1]);
const KATALOG = new Set(['company.member.manage', 'company.profile.update', 'company.read', 'control.company.read', 'control.company.write',
  'control.global.read', 'control.global.write', 'document.read', 'document.write', 'f2.approve', 'f2.cancel', 'f2.correct', 'f2.import', 'f2.prepare',
  'f2.read', 'fakt.read', 'fakt.write', 'financial.read', 'financial.write', 'narx.read', 'narx.write', 'object.read', 'object.write',
  'project.read', 'project.write', 'smeta.read', 'smeta.write',
  // TRANSPORT v1 (20261123000000): DB katalogida 20261108010000 dan beri bor
  'logistics.dispatch', 'logistics.trip', 'machinery.write',
  /* 20261124000000 uy sotish */ 'sales.read', 'sales.write', 'sales.price', 'sales.payment',
  /* Xarid/ta'minot capability lari (20261108010000_t2_ekotizim_f1_ruxsat_v1; effective-authorization.ts) — tender amallari ishlatadi. */
  'procurement.read', 'procurement.write', 'procurement.approve', 'supply.offer', 'supply.fulfil',
  /* 2026-11-04 HR + KPI (F1 katalogida bor) */ 'hr.write', 'hr.tabel.write', 'payroll.write',
  /* usta Bugun (20261108010000 katalogida bor) */ 'self.work.write',
  /* omborchi kirim/chiqim (20261108010000 katalogida bor) */ 'warehouse.write',
  /* material izi 2-bosqich: MJSh qabuli va bugalter tasdig'i (DB t2_permission_catalog_v2 da bor) */ 'warehouse.receive', 'accounting.approve',
  /* xarid oddiy yo'li: to'landi belgisi (DB t2_permission_catalog_v2 da bor, 2026-12-14 tekshirildi) */ 'accounting.write',
  /* idora rollari: kassir orderi, geodezist yozuvi (DB t2_permission_catalog_v2 — 20270303210000) */ 'cash.write', 'survey.write',
  /* xavf xabariga javob (hse_xabar_yoz_v1; 20261108010000 katalogida bor, egasi 2027-01-01 tasdiqladi) */ 'quality.inspect',
  /* kirish nazorati: rad qarori va yetkazuvchiga qaytarish (DB t2_permission_catalog_v2 da 20261108010000 dan beri; inspektor va sifat rollarida) */ 'quality.decide']);
const bolak = (p: string) => p.split('|');

describe('yozish buyruqlari reyestri', () => {
  it('sb-yoz dagi har amal reyestrda (yoki dinamik ro‘yxatda), reyestrda ortiqcha amal yo‘q', () => {
    expect(amallar.length).toBeGreaterThan(100);
    expect(amallar.filter((a) => !(a in WRITE_COMMAND_POLICY) && !DINAMIK_BUYRUQLAR.has(a))).toEqual([]);
    expect(Object.keys(WRITE_COMMAND_POLICY).filter((a) => !amallar.includes(a))).toEqual([]);
  });
  it('har ruxsat — DB katalogidagi haqiqiy ruxsat nomi', () => {
    expect(Object.entries(WRITE_COMMAND_POLICY).filter(([, p]) => !bolak(p).every((x) => KATALOG.has(x)))).toEqual([]);
  });
  it('ombor kirim/chiqim: omborchi (warehouse.write) va pto/prorab (document.write) ikkalasi yoza oladi; boshqa buyruqlar kengaymagan', () => {
    for (const a of ['skladga_yozish', 'sklad_berdim_v1']) expect(bolak(writeCommandPermission(a)).sort()).toEqual(['document.write', 'warehouse.write']);
    // Faqat shu ikki buyruq warehouse.write qabul qiladi; qolgan sklad yozuvlari (kirim import/storno) document.write bo'lib qoladi.
    expect(Object.entries(WRITE_COMMAND_POLICY).filter(([, p]) => p.includes('warehouse.write')).map(([a]) => a).sort()).toEqual(['sklad_berdim_v1', 'skladga_yozish']);
    expect(writeCommandPermission('sklad_kirim_import_v1')).toBe('document.write');
    expect(writeCommandPermission('sklad_kirim_storno_v1')).toBe('document.write');
  });
  it('quality.decide faqat kirish nazorati qarori va qaytarishni ochadi, boshqa buyruqni emas', () => {
    const uch = ['sklad_kirish_nazorat_yop_v1', 'sklad_kirish_nazorat_yoz_v1', 'yetkazuvchiga_qaytar_v1'];
    expect(Object.entries(WRITE_COMMAND_POLICY).filter(([, p]) => p.includes('quality.decide')).map(([a]) => a).sort()).toEqual(uch);
    for (const a of uch) expect(bolak(writeCommandPermission(a)).sort()).toEqual(['document.write', 'quality.decide']);
  });
  it('noma’lum amal — hech kimda yo‘q ruxsat (fail-closed); dinamik F2 o‘tishi tanaga qaraydi', () => {
    expect(writeCommandPermission('yangi_tekshirilmagan_amal')).toBe(RUXSATSIZ_BUYRUQ);
    expect(KATALOG.has(RUXSATSIZ_BUYRUQ)).toBe(false);
    expect(requestPermission('sb-yoz', 'POST', { amal: 'yangi_tekshirilmagan_amal' }, new URLSearchParams())).toBe(RUXSATSIZ_BUYRUQ);
    expect(writeCommandPermission('akt_lifecycle_transition_v1', { to_status: 'cancelled' })).toBe('f2.cancel');
    expect(writeCommandPermission('akt_lifecycle_transition_v1', { to_status: 'approved' })).toBe('f2.approve');
  });
  it('smeta qatorini o‘zgartiruvchi ish_abc buyruqlari smeta.write talab qiladi (RPC bilan bir xil)', () => {
    for (const a of ['ish_abc_saqla_v1', 'ish_abc_ochir_v1', 'ish_abc_tahrir_v1', 'qator_ish_abc_ochir_v2', 'qator_ish_abc_tahrir_v2', 'smeta_bolim_yarat_v1']) {
      expect(writeCommandPermission(a)).toBe('smeta.write');
    }
    expect(writeCommandPermission('m29_bajar_v1')).toBe('fakt.write');
    expect(writeCommandPermission('m29_bajar_v2')).toBe('fakt.write');
    expect(writeCommandPermission('m29_tasdiq_yarat_v1')).toBe('fakt.write');
    expect(writeCommandPermission('m29_tasdiq_pto_v1')).toBe('f2.approve');
    expect(writeCommandPermission('m29_tasdiq_mjsh_v1')).toBe('warehouse.receive');
    expect(writeCommandPermission('m29_tasdiq_bugalter_v1')).toBe('accounting.approve');
    expect(writeCommandPermission('sklad_mjsh_tayinla_v1')).toBe('accounting.approve');
    expect(writeCommandPermission('sklad_mjsh_qabul_v1')).toBe('warehouse.receive');
    expect(writeCommandPermission('sklad_mjsh_kirim_tasdiq_v1')).toBe('warehouse.receive');
  });
});
