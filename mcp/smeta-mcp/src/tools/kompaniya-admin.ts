/**
 * KOMPANIYA VA OBYEKT BOSHQARUVI (`kompaniya_holat`, `azolik_boshqar`, `obyekt_boshqar`):
 * - `kompaniya_holat`: kompaniya rekvizitlari, sozlamalari (`t2_kompaniya_sozlama_ol_v1`), a'zolar (`t2_azolik_royxat`), loyihalar, qo'shimcha ruxsatlar (faqat o'qish).
 * - `azolik_boshqar`: xodim/a'zo qo'shish, rol o'zgartirish, o'chirish, individual ruxsat konstruktori, taklif yuborish (`dry_run` standart).
 * - `obyekt_boshqar`: obyekt yaratish, yangilash, yakunlash tekshiruvi va kompaniya sozlamasini saqlash (`dry_run` standart).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { obyektBormi } from '../malumot';
import { obyektIdS, tool } from '../tool';
import { azoTekshir, dryRunT, opS, qisqa, quruq, rpcOk, ruxsatTekshir } from './ish-oqimi';

const ROLLAR = ['boss', 'rahbar', 'bugalter', 'pto', 'prorab', 'buyurtmachi', 'pudratchi', 'kuzatuvchi'] as const;

// ───────────────────────────── 1. kompaniya_holat ─────────────────────────────

export const kompaniyaHolat = tool({
  nom: 'kompaniya_holat',
  tavsif: 'Kompaniya to\'liq pasporti, sozlamalari, loyihalari va xodim/a\'zolar ro\'yxati (`t2_azolik_royxat`, `t2_kompaniya_sozlama_ol_v1`) — faqat o\'qish. '
    + 'Ixtiyoriy: `ruxsat_katalog:true` barcha capability ruxsatlarini, `rol` — shu rolning standart ruxsatlarini qaytaradi.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    ruxsat_katalog: z.boolean().optional(),
    rol: z.enum(ROLLAR).optional().describe('shu rolning standart capability ro\'yxatini ko\'rish'),
    loyiha_limit: z.number().int().positive().max(200).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish(async (m) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, a.kompaniya_id, aktor);
    await ruxsatTekshir(m, a.kompaniya_id, aktor, 'company.read');

    const kompaniya = (await m.query(
      'select id, nom, kod, faol, inn, toliq_nom, manzil, rahbar, telefon, bank, hisob_raqam, mfo, oked, f2_tasdiq_rejimi, turi, ochiq_profil, versiya, yaratildi from public.t2_kompaniya where id = $1',
      [a.kompaniya_id])).rows[0] ?? null;
    const sozlama = await rpcOk(m, 't2_kompaniya_sozlama_ol_v1', { p_actor_id: aktor, p_kompaniya_id: a.kompaniya_id }, aktor);
    const azolar = (await m.query(
      'select azolik_id, kompaniya_id, foydalanuvchi_id, login, ism, email, rol, holat, yaratildi from public.t2_azolik_royxat where kompaniya_id = $1 order by azolik_id limit 200',
      [a.kompaniya_id])).rows;
    const qoshimcha = (await m.query<{ r: unknown }>(
      'select public.t2_azolik_ruxsat_qoshimcha_royxat_v1($1, $2) as r',
      [aktor, a.kompaniya_id])).rows[0]?.r ?? null;
    const loyihalar = (await m.query(
      'select id, nom, hudud, holat, byudjet, versiya, yaratildi from public.t2_loyiha where kompaniya_id = $1 order by id desc limit $2',
      [a.kompaniya_id, a.loyiha_limit ?? 50])).rows;

    let katalog: unknown;
    if (a.ruxsat_katalog) {
      katalog = (await m.query<{ r: unknown }>('select public.t2_permission_catalog_v2() as r')).rows[0]?.r ?? null;
    }
    let rolRuxsat: unknown;
    if (a.rol) {
      rolRuxsat = (await m.query<{ r: unknown }>('select public.t2_role_permissions_v2($1) as r', [a.rol])).rows[0]?.r ?? null;
    }

    return {
      kompaniya_id: a.kompaniya_id,
      kompaniya,
      sozlama,
      azolar_soni: azolar.length,
      azolar,
      qoshimcha_ruxsatlar: qoshimcha,
      loyihalar,
      ...(katalog !== undefined ? { ruxsat_katalog: katalog } : {}),
      ...(rolRuxsat !== undefined ? { rol_ruxsat: { rol: a.rol, permissions: rolRuxsat } } : {}),
    };
  }),
});

// ───────────────────────────── 2. azolik_boshqar ─────────────────────────────

export const azolikBoshqar = tool({
  nom: 'azolik_boshqar',
  tavsif: 'Kompaniya xodimlari, rollari va ruxsatlarini boshqarish (standart `dry_run:true` + ROLLBACK): '
    + '`qosh` (`kompaniya_id`, `login`, `rol`) | `rol_ozgartir` (`azolik_id`, `yangi_rol`) | `ochir` (`azolik_id`) | '
    + '`ruxsat_set` (`kompaniya_id`, `azolik_id`, `permissions`: {granted, denied}) | `taklif_yubor` (`kompaniya_id`, `qiymat` @username/telefon, `rol`).',
  kirish: {
    amal: z.enum(['qosh', 'rol_ozgartir', 'ochir', 'ruxsat_set', 'taklif_yubor']),
    kompaniya_id: z.number().int().positive().optional(),
    azolik_id: z.number().int().positive().optional(),
    login: z.string().min(2).max(100).optional(),
    rol: z.enum(ROLLAR).optional(),
    yangi_rol: z.enum(ROLLAR).optional(),
    email: z.string().max(200).optional(),
    ism: z.string().max(200).optional(),
    qiymat: z.string().min(2).max(120).optional().describe('taklif_yubor uchun @username yoki telefon'),
    permissions: z.object({
      granted: z.array(z.string().max(80)).max(200).optional(),
      denied: z.array(z.string().max(80)).max(200).optional(),
    }).optional().describe('ruxsat_set uchun individual ruxsat/taqiqlar'),
    kutilgan_versiya: z.number().int().min(0).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();
    return mu.yozish({ tool: 'azolik_boshqar', args: a, dryRun: dry, izoh: a.amal }, async (m) => {
      if (a.amal === 'qosh') {
        if (!a.kompaniya_id || !a.login || !a.rol) throw new Error('qosh: `kompaniya_id`, `login`, `rol` majburiy.');
        if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
        await azoTekshir(m, a.kompaniya_id, aktor);
        await ruxsatTekshir(m, a.kompaniya_id, aktor, 'company.member.manage');
        const res = await rpcOk(m, 't2_azolik_qosh_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_login: a.login.trim(),
          p_rol: a.rol,
          p_email: a.email?.trim() || null,
          p_ism: a.ism?.trim() || null,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
      }

      if (a.amal === 'taklif_yubor') {
        if (!a.kompaniya_id || !a.qiymat || !a.rol) throw new Error('taklif_yubor: `kompaniya_id`, `qiymat`, `rol` majburiy.');
        if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
        await azoTekshir(m, a.kompaniya_id, aktor);
        await ruxsatTekshir(m, a.kompaniya_id, aktor, 'company.member.manage');
        const res = await rpcOk(m, 't2_kompaniya_taklif_yubor_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_qiymat: a.qiymat.trim(),
          p_rol: a.rol,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
      }

      if (!a.azolik_id) throw new Error(`${a.amal}: \`azolik_id\` majburiy.`);
      const az = (await m.query<{ id: number; kompaniya_id: number; rol: string; holat: string; ruxsat_versiya: number }>(
        'select id, kompaniya_id, rol, holat, ruxsat_versiya from public.t2_azolik where id = $1',
        [a.azolik_id])).rows[0];
      if (!az) throw new Error(`A'zolik #${a.azolik_id} topilmadi.`);
      const kid = Number(az.kompaniya_id);
      if (a.kompaniya_id != null && a.kompaniya_id !== kid) throw new Error('A\'zolik ko\'rsatilgan kompaniyaga tegishli emas.');
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, kid, aktor);
      await ruxsatTekshir(m, kid, aktor, 'company.member.manage');

      if (a.amal === 'rol_ozgartir') {
        if (!a.yangi_rol) throw new Error('rol_ozgartir: `yangi_rol` majburiy.');
        const res = await rpcOk(m, 't2_azolik_rol_ozgartir_v1', {
          p_actor_id: aktor,
          p_azolik_id: a.azolik_id,
          p_yangi_rol: a.yangi_rol,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: kid, azolik_id: a.azolik_id, eski_rol: az.rol, yangi_rol: a.yangi_rol, natija: res };
      }

      if (a.amal === 'ochir') {
        const res = await rpcOk(m, 't2_azolik_ochir_v1', {
          p_actor_id: aktor,
          p_azolik_id: a.azolik_id,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: kid, azolik_id: a.azolik_id, eski_rol: az.rol, natija: res };
      }

      if (!a.permissions) throw new Error('ruxsat_set: `permissions` majburiy.');
      const res = await rpcOk(m, 't2_azolik_ruxsat_set_v2', {
        p_actor_id: aktor,
        p_kompaniya_id: kid,
        p_azolik_id: a.azolik_id,
        p_permissions: { granted: a.permissions.granted ?? [], denied: a.permissions.denied ?? [] },
        p_expected_version: a.kutilgan_versiya ?? Number(az.ruxsat_versiya),
        p_operation_id: op,
      }, aktor);
      return { amal: a.amal, kompaniya_id: kid, azolik_id: a.azolik_id, natija: res };
    });
  },
});

// ───────────────────────────── 3. obyekt_boshqar ─────────────────────────────

export const obyektBoshqar = tool({
  nom: 'obyekt_boshqar',
  tavsif: 'Obyekt yaratish/tahrirlash/yakunlash va kompaniya sozlamasini saqlash (standart `dry_run:true` + ROLLBACK): '
    + '`yarat` (`kompaniya_id`, `loyiha_id`, `nom`) | `yangila` (`obyekt_id`, `nom?`, `tur?`, `lat?`, `lng?`) | '
    + '`yakunlash` (`obyekt_id`) | `sozlama_saqla` (`kompaniya_id`, `kalit`, `qiymat`).',
  kirish: {
    amal: z.enum(['yarat', 'yangila', 'yakunlash', 'sozlama_saqla']),
    kompaniya_id: z.number().int().positive().optional(),
    loyiha_id: z.number().int().positive().optional(),
    obyekt_id: obyektIdS.optional(),
    nom: z.string().min(1).max(300).optional(),
    tur: z.string().max(60).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    kutilgan_versiya: z.number().int().min(0).optional(),
    kalit: z.string().min(1).max(80).optional().describe('sozlama_saqla kaliti'),
    qiymat: z.any().optional().describe('sozlama_saqla JSON qiymati'),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const dry = quruq(a.dry_run);
    const op = a.operation_id ?? randomUUID();

    if (a.amal === 'yarat') {
      if (!a.kompaniya_id || !a.loyiha_id || !a.nom) throw new Error('yarat: `kompaniya_id`, `loyiha_id`, `nom` majburiy.');
      return mu.yozish({ tool: 'obyekt_boshqar', args: a, dryRun: dry, izoh: `yarat: ${qisqa(a.nom, 60)}` }, async (m) => {
        if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id!)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
        await azoTekshir(m, a.kompaniya_id!, aktor);
        await ruxsatTekshir(m, a.kompaniya_id!, aktor, ['smeta.write', 'company.write']);
        const res = await rpcOk(m, 't2_obyekt_yarat_v1', {
          p_kompaniya_id: a.kompaniya_id,
          p_actor_id: aktor,
          p_loyiha_id: a.loyiha_id,
          p_nom: a.nom!.trim(),
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, natija: res };
      });
    }

    if (a.amal === 'sozlama_saqla') {
      if (!a.kompaniya_id || !a.kalit) throw new Error('sozlama_saqla: `kompaniya_id` va `kalit` majburiy.');
      return mu.yozish({ tool: 'obyekt_boshqar', args: a, dryRun: dry, izoh: `sozlama: ${a.kalit}` }, async (m) => {
        if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id!)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
        await azoTekshir(m, a.kompaniya_id!, aktor);
        await ruxsatTekshir(m, a.kompaniya_id!, aktor, 'company.profile.update');
        const res = await rpcOk(m, 't2_kompaniya_sozlama_saqla_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_kalit: a.kalit,
          p_qiymat: a.qiymat ?? null,
          p_operation_id: op,
        }, aktor);
        return { amal: a.amal, kompaniya_id: a.kompaniya_id, kalit: a.kalit, natija: res };
      });
    }

    if (!a.obyekt_id) throw new Error(`${a.amal}: \`obyekt_id\` majburiy.`);
    return mu.yozish({ tool: 'obyekt_boshqar', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: a.amal }, async (m) => {
      const ob = await obyektBormi(m, a.obyekt_id!);
      const kid = Number(ob.kompaniya_id);
      if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
      await azoTekshir(m, kid, aktor);

      if (a.amal === 'yangila') {
        await ruxsatTekshir(m, kid, aktor, ['smeta.write', 'company.write']);
        const ver = a.kutilgan_versiya ?? Number((await m.query<{ versiya: number }>('select versiya from public.t2_obyekt where id = $1', [a.obyekt_id])).rows[0]?.versiya);
        const res = await rpcOk(m, 't2_obyekt_yangila', {
          p_id: a.obyekt_id,
          p_nomi: a.nom?.trim() ?? ob.nom,
          p_tur: a.tur ?? null,
          p_kutilgan_versiya: ver,
          p_lat: a.lat ?? null,
          p_lng: a.lng ?? null,
        }, aktor);
        return { amal: a.amal, obyekt_id: a.obyekt_id, natija: res };
      }

      await ruxsatTekshir(m, kid, aktor, ['smeta.write', 'company.write']);
      const res = await rpcOk(m, 't2_obyekt_yakunlash_v1', { p_obyekt_id: a.obyekt_id, p_actor_id: aktor }, aktor);
      return { amal: a.amal, obyekt_id: a.obyekt_id, natija: res };
    });
  },
});

export const KOMPANIYA_ADMIN_TOOLLAR = [kompaniyaHolat, azolikBoshqar, obyektBoshqar];
