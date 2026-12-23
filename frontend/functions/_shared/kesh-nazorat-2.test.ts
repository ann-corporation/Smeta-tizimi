import { describe, expect, it } from 'vitest';
import { soroIlovasi } from '../../src/lib/ilova/ilovalar';
import { dataPermission } from './permission-policy';
import { keshArgs, keshAsl, keshFunksiyaYoqmi, keshRpcmi } from './kesh-rpc';

const NOMLAR = ['t2_kesh_pul_kechikish_v1', 't2_kesh_pul_material_farq_v1', 't2_kesh_pul_grafik_v1', 't2_kesh_pul_oy_kerak_v1'] as const;

describe('/api/kesh: nazorat-2 o‘ramlari', () => {
  it.each(NOMLAR)('%s oq ro‘yxatda, moliya darvozasi va financial.read bilan', (n) => {
    expect(keshRpcmi(n)).toBe(true); expect(dataPermission(keshAsl(n), false)).toBe('financial.read'); expect(soroIlovasi(keshAsl(n))).toBe('moliya');
    expect(keshArgs(n, {}).ok).toBe(false); expect(keshFunksiyaYoqmi(n, 404, 'PGRST202')).toBe(true);
  });
  it('ulush: faqat razdel_id -> 0..1, kech: musbat butun sonlar', () => {
    const a = (ulush: unknown, kech?: unknown) => keshArgs('t2_kesh_pul_oy_kerak_v1', { kompaniya_id: 17, ulush, kech });
    expect(a({ 100: 0.5 }, [100])).toEqual({ ok: true, args: { p_kompaniya_id: 17, p_ulush: { 100: 0.5 }, p_kech: [100] }, kompaniyaId: 17 });
    expect(a({}).ok).toBe(true);
    for (const u of [undefined, null, [], 'x', { 100: 1.1 }, { 100: '0.5' }, { '0': 1 }, { '1 or 1=1': 1 }]) expect(a(u).ok).toBe(false);
    for (const k of ['100', [0], ['100'], [1.5]]) expect(a({ 100: 1 }, k).ok).toBe(false);
  });
});
