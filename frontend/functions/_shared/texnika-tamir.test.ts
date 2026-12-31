import { describe, expect, it } from 'vitest';
import { texnikaTamirOlYuki } from './texnika-tamir';
import { writeCommandPermission } from './write-command-policy';
import { amalIlovasi, soroIlovasi } from '../../src/lib/ilova/ilovalar';

describe('tr_tamir shlyuzi', () => {
  it('faqat ma’lum bo‘lim va kalitlar; begona kalit tushib qoladi', () => {
    expect(texnikaTamirOlYuki({ bolim: 'royxat', filtr: { id: 5 } })).toEqual({ bolim: 'royxat', filtr: {} });
    expect(texnikaTamirOlYuki({ bolim: 'mashina', filtr: { id: '5', p_actor_id: 1 } })).toEqual({ bolim: 'mashina', filtr: { id: 5 } });
    expect(texnikaTamirOlYuki({ bolim: 'bandlik', filtr: { dan: '2027-01-01', gacha: '2027-01-07' } })).toEqual({ bolim: 'bandlik', filtr: { dan: '2027-01-01', gacha: '2027-01-07' } });
    expect(texnikaTamirOlYuki({ bolim: 'chiqimlar', filtr: { qidir: '  shlang ' } })).toEqual({ bolim: 'chiqimlar', filtr: { qidir: 'shlang' } });
    for (const x of [{ bolim: 'pul' }, { bolim: 'constructor' }, { bolim: 'mashina' }, { bolim: 'mashina', filtr: { id: 1.5 } }, { bolim: 'bandlik', filtr: { dan: '01.01.2027', gacha: '2027-01-07' } }]) expect(typeof texnikaTamirOlYuki(x)).toBe('string');
  });
  it('yozish — machinery.write; ikkalasi ham «Kadrlar va texnika» ilovasida', () => {
    expect(writeCommandPermission('tr_tamir_yoz_v1', {})).toBe('machinery.write');
    expect([amalIlovasi('tr_tamir_yoz_v1'), soroIlovasi('tr_tamir_ol_v1')]).toEqual(['hr', 'hr']);
  });
});
