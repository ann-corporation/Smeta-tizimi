/**
 * QO'RIQCHI (audit 2026-12-30): qaytarim o'qishda «-abs(summa)» bilan ayiriladi (egasi 2026-12-24, 20270220160000).
 * Forma qaytarimni manfiy, 1C importi musbat saqlaydi: «-summa» manfiy yozuvni QO'SHIB yuboradi (100 - 30 = 130).
 * Yamoqdan keyin yozilgan uchta migratsiya eski ko'rinishni qaytargan edi; bu test yangi migratsiyada takrorlanishini to'xtatadi.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dir = resolve(__dirname, '../../../../supabase/migrations');
const CHEGARA = '20270220160000';
/** Rollback fayllari oldingi ta'rifni AYNAN tiklaydi (tomon-maxfiylik-pglite xeshni solishtiradi) yoki yamoqni ataylab qaytaradi. */
const ISTISNO = new Set(['20270220160000_t2_qaytarim_ishora_v1.rollback.sql', '20270303100000_t2_audit_tuzatish_v1.rollback.sql',
  '20270227100000_t2_tomon_maxfiylik_v1.rollback.sql']);
const ESKI = /'qaytarim'\s+then\s+-\s*\w+\.summa\b/i;

describe('qaytarim ishorasi: yangi migratsiyada «-summa» yo‘q', () => {
  const fayllar = readdirSync(dir).filter((f) => f.endsWith('.sql') && f.slice(0, 14) > CHEGARA && !ISTISNO.has(f));

  it('tekshiriladigan migratsiyalar bor', () => { expect(fayllar.length).toBeGreaterThan(10); });

  it('hech bir migratsiya qaytarimni o‘z ishorasi bilan ayirmaydi', () => {
    const buzgan: string[] = [];
    for (const f of fayllar) {
      const qatorlar = readFileSync(resolve(dir, f), 'utf8').split('\n');
      qatorlar.forEach((q, i) => {
        // SQL satr ichidagi naqsh (regexp_replace langari) va uy sotuvi (t2_sotuv_tolov: summa doim musbat) hisobga olinmaydi.
        if (ESKI.test(q) && !/''qaytarim''/.test(q) && !/t2_sotuv|\bp\.tur\b.*bitim/.test(q)) buzgan.push(`${f}:${i + 1}`);
      });
    }
    expect(buzgan, '«-abs(x.summa)» yozing (frontend/src/lib/moliya/tolov-ishora.ts bilan bir xil)').toEqual([]);
  });
});
