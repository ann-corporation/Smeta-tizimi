/** Audit jurnali (kim/nima/qachon/nima uchun): ommaviy o'zgartiruvchi toollar bo'sh sababni rad etadi; audit tafsiloti sabab/mijoz/sessiya ni birinchi darajali yozadi. */
import { describe, expect, it } from 'vitest';
import { tafsilotYukla } from '../src/audit';
import { sababTekshir } from '../src/muhit';
import { toolChaqir } from '../src/tool';
import { bajarilmadi, f2QoralamaTahrir, faktYoz } from '../src/tools/ish-oqimi';
import { f2QoralamaYangila } from '../src/tools/pto';
import { mockMuhit } from './mock';

describe('sababTekshir', () => {
  it('bo\'sh / probel / 2 belgi — rad; oddiy sabab — tozalanib qaytadi', () => {
    expect(() => sababTekshir(undefined, 'x')).toThrow(/SABAB_MAJBURIY/);
    expect(() => sababTekshir('   ', 'x')).toThrow(/SABAB_MAJBURIY/);
    expect(() => sababTekshir('ok', 'x')).toThrow(/SABAB_MAJBURIY/);
    expect(sababTekshir('  egasi   qarori  ', 'x')).toBe('egasi qarori');
  });
});

describe('tafsilotYukla', () => {
  it('sabab/mijoz/sessiya/operation_id args dan OLDIN, maxfiy kalitlar yashirin', () => {
    const t = tafsilotYukla({ tool: 'bajarilmadi', args: { obyekt_id: 1, operation_id: 'op-1', token: 'sir' }, natija: '{}', sabab: 'egasi qarori', mijoz: 'claude-code/2.1', sessiya: 'ab12cd34' });
    expect(Object.keys(t).slice(0, 5)).toEqual(['tool', 'sabab', 'mijoz', 'sessiya', 'operation_id']);
    expect(JSON.stringify(t)).not.toContain('sir');
  });
  it('sabab yo\'q bo\'lsa kalit yozilmaydi', () => {
    expect('sabab' in tafsilotYukla({ tool: 'x', args: {}, natija: '' })).toBe(false);
  });
});

describe('ommaviy toollar — bo\'sh sabab rad etiladi (bazaga hech narsa yozilmaydi)', () => {
  const bosh = () => mockMuhit(() => undefined);
  const tegilmadi = (h: ReturnType<typeof bosh>['h']) => expect(h.sorovlar.length).toBe(0);

  it('f2_qoralama_tahrir', async () => {
    const { mu, h } = bosh();
    const j = await toolChaqir(f2QoralamaTahrir, mu, { akt_id: 1, olib_tashla: [5] });
    expect(j.isError).toBe(true); expect(j.content[0].text).toMatch(/SABAB_MAJBURIY/); tegilmadi(h);
  });
  it('f2_qoralama_yangila', async () => {
    const { mu, h } = bosh();
    const j = await toolChaqir(f2QoralamaYangila, mu, { akt_idlar: [1] });
    expect(j.isError).toBe(true); expect(j.content[0].text).toMatch(/SABAB_MAJBURIY/); tegilmadi(h);
  });
  it('bajarilmadi (sabab ham sabab_izoh ham yo\'q)', async () => {
    const { mu, h } = bosh();
    const j = await toolChaqir(bajarilmadi, mu, { obyekt_id: 900, qator_idlar: [1], sabab_kod: 'boshqa' });
    expect(j.isError).toBe(true); expect(j.content[0].text).toMatch(/SABAB_MAJBURIY/); tegilmadi(h);
  });
  it('fakt_yoz: minus hajm — sabab majburiy; plyus hajm — shart emas', async () => {
    const a = bosh();
    const j = await toolChaqir(faktYoz, a.mu, { obyekt_id: 900, qatorlar: [{ qator_id: 1, hajm: -2 }] });
    expect(j.isError).toBe(true); expect(j.content[0].text).toMatch(/SABAB_MAJBURIY/); tegilmadi(a.h);
    const b = bosh();
    const k = await toolChaqir(faktYoz, b.mu, { obyekt_id: 900, qatorlar: [{ qator_id: 1, hajm: 2 }] });
    expect(k.content[0].text).not.toMatch(/SABAB_MAJBURIY/);
  });
});
