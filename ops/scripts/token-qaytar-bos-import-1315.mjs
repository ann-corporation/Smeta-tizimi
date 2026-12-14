#!/usr/bin/env node
// BIR MARTALIK (HOZIR ISHGA TUSHIRILMAGAN): 2026-12-14 hodisa - kompaniya 744 / foydalanuvchi 1315, obyekt 569 «Мужской туалет».
// Smeta importi 0 qator bilan tugagan, bo'sh «Сверка ЛРВ и РС» hujjati uchun 137 token yechilgan (sarf operation_id quyida).
//   node ops/scripts/token-qaytar-bos-import-1315.mjs            # DRY-RUN (standart): faqat o'qiydi, hech narsa yozmaydi
//   node ops/scripts/token-qaytar-bos-import-1315.mjs --apply    # bitta tranzaksiya, idempotent: 'qaytarish' harakati yoziladi
// Muhit (faqat NOMLAR): SMETA_DB_URL (apply uchun yozish huquqli rol), PG_MODULE_DIR (`pg` moduli joyi).
// Mexanizm: t2_token_qaytar_v1 bilan BIR XIL harakat (tur='qaytarish', miqdor=-sarf, bogliq_operation_id=sarf). U funksiyaning 24 soatlik
// muddati (MUDDAT_OTGAN) o'tib ketgani uchun avval funksiya chaqiriladi; MUDDAT_OTGAN bo'lsa operator yo'li
// (t2_boshqaruv_token_saga_hal_v1 dagi kabi, meta.operator=true) ishlatiladi. Operation_id doimiy -> takror ishga tushirish ikkinchi qaytarish yaratmaydi.
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const KOMPANIYA = 744, ACTOR = 1315, SARF_OP = 'b407fefc-b582-4486-a5ee-c7479a769d40', KUTILGAN_MIQDOR = -137;
const apply = process.argv.includes('--apply');
// Doimiy, deterministik operation_id (takror = no-op).
const h = createHash('md5').update('token-qaytar-bos-import-1315:' + SARF_OP).digest('hex');
const QAYTAR_OP = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
const SABAB = 'Bo\'sh smeta importi (0 qator) uchun yechilgan bo\'sh sverka hujjati - 2026-12-14 hodisa';

const req = createRequire(join(resolve(process.env.PG_MODULE_DIR || '.'), 'x.js'));
const { Client } = req('pg');
const db = new Client({ connectionString: process.env.SMETA_DB_URL }); await db.connect();
try {
  const sarf = (await db.query("select id, miqdor, tur, amal, yaratildi from public.t2_token_harakat where operation_id = $1 and kompaniya_id = $2", [SARF_OP, KOMPANIYA])).rows[0];
  if (!sarf || sarf.tur !== 'sarf' || Number(sarf.miqdor) !== KUTILGAN_MIQDOR) {
    console.error('Sarf topilmadi yoki miqdor kutilgandan farq qiladi - TO\'XTADI.', sarf ?? null); process.exitCode = 2;
  } else {
    const oldin = (await db.query("select id, miqdor from public.t2_token_harakat where tur = 'qaytarish' and bogliq_operation_id = $1", [SARF_OP])).rows;
    const balans = (await db.query('select public.t2_token_balans($1) as b', [KOMPANIYA])).rows[0].b;
    console.info(`Sarf #${sarf.id}: ${sarf.miqdor} token (${sarf.yaratildi.toISOString()}). Avvalgi qaytarish: ${oldin.length}. Balans: ${balans}. Qaytarish operation_id: ${QAYTAR_OP}`);
    if (oldin.length) console.info('Allaqachon qaytarilgan - hech narsa qilinmaydi.');
    else if (!apply) console.info(`DRY-RUN: --apply bilan ${-KUTILGAN_MIQDOR} token qaytariladi (hech narsa yozilmadi).`);
    else {
      await db.query('begin');
      try {
        let r = (await db.query('select public.t2_token_qaytar_v1($1, $2, $3, $4, $5) as r', [ACTOR, KOMPANIYA, SARF_OP, QAYTAR_OP, SABAB])).rows[0].r;
        if (r && r.code === 'MUDDAT_OTGAN') {
          await db.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', ['t2_token:' + KOMPANIYA]);
          await db.query(`insert into public.t2_token_harakat(kompaniya_id, foydalanuvchi_id, miqdor, tur, amal, izoh, operation_id, bogliq_operation_id, meta)
            values ($1, $2, $3, 'qaytarish', $4, $5, $6, $7, '{"operator": true}'::jsonb) on conflict do nothing`,
            [KOMPANIYA, ACTOR, -Number(sarf.miqdor), sarf.amal, 'Operator: ' + SABAB, QAYTAR_OP, SARF_OP]);
          r = { ok: true, operator: true };
        }
        if (!r || r.ok !== true) throw new Error('Qaytarish rad etildi: ' + JSON.stringify(r));
        await db.query('commit');
        console.info('Qaytarildi:', JSON.stringify(r), 'Yangi balans:', (await db.query('select public.t2_token_balans($1) as b', [KOMPANIYA])).rows[0].b);
      } catch (e) { await db.query('rollback'); throw e; }
    }
  }
} finally { await db.end(); }
