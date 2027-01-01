import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { namunaAktXabari } from '../../functions/_shared/namuna-akt';
import { f2LifecycleError } from './f2-lifecycle-workflow';
import { haqiqiyObyektlar, namunami, namunasizIdlar } from './namuna';

const obyektlar = [{ id: 1 }, { id: 2, namuna: true }, { id: 3, namuna: false }, { id: 4, namuna: null }];

describe('namuna obyekt haqiqiy jamlarga kirmaydi', () => {
  it('faqat aniq `true` namuna: ustun yo‘q bazada hech narsa tushib qolmaydi', () => {
    expect(obyektlar.map(namunami)).toEqual([false, true, false, false]);
    expect(namunami(undefined)).toBe(false);
    expect(haqiqiyObyektlar(obyektlar).map((o) => o.id)).toEqual([1, 3, 4]);
    expect(namunasizIdlar([4, 2, 1, 99], obyektlar)).toEqual([4, 1, 99]);
  });

  it('baza rad etgan namuna F-2: 409 uchun toza matn, boshqa xatolar o‘z yo‘lida qoladi', () => {
    const sql = readFileSync(resolve(process.cwd(), '../supabase/migrations/20270303111000_t2_namuna_jamisiz_v1.sql'), 'utf8');
    const xabar = /raise exception '(NAMUNA_AKT: (?:[^']|'')+)' using errcode = '23514'/.exec(sql)![1].replace(/''/g, "'");
    expect(namunaAktXabari(JSON.stringify({ code: '23514', message: xabar }))).toBe(xabar.replace('NAMUNA_AKT: ', ''));
    expect(namunaAktXabari(JSON.stringify({ code: '23514', message: 'new row violates check constraint "x"' }))).toBeNull();
    expect(namunaAktXabari(JSON.stringify({ code: 'P0001', message: xabar }))).toBeNull();
    expect(namunaAktXabari('<html>502</html>')).toBeNull();
    expect(f2LifecycleError('NAMUNA_AKT')).toContain('namuna obyektning F-2 si');
  });
});
