import { describe, expect, it } from 'vitest';
import { soroIlovasi } from '../../src/lib/ilova/ilovalar';
import { dataPermission } from './permission-policy';
import { keshArgs, keshAsl, keshFunksiyaYoqmi, keshRpcmi } from './kesh-rpc';

const NOMLAR = ['t2_kesh_pul_tannarx_v1', 't2_kesh_pul_tannarx_obyekt_v1', 't2_kesh_pul_narx_tarixi_v1'] as const;

describe('/api/kesh: narx va tannarx o‘ramlari', () => {
  it.each(NOMLAR)('%s oq ro‘yxatda, moliya darvozasi va financial.read bilan', (n) => {
    expect(keshRpcmi(n)).toBe(true); expect(dataPermission(keshAsl(n), false)).toBe('financial.read'); expect(soroIlovasi(keshAsl(n))).toBe('moliya');
    expect(keshArgs(n, {}).ok).toBe(false); expect(keshFunksiyaYoqmi(n, 404, 'PGRST202')).toBe(true);
  });
  it('kompaniya va obyekt tekshiriladi, actor tanadan olinmaydi', () => {
    expect(keshArgs('t2_kesh_pul_tannarx_v1', { kompaniya_id: 17, p_actor_id: 5 })).toEqual({ ok: true, args: { p_kompaniya_id: 17 }, kompaniyaId: 17 });
    expect(keshArgs('t2_kesh_pul_tannarx_obyekt_v1', { kompaniya_id: 17, obyekt_id: 3 })).toEqual({ ok: true, args: { p_kompaniya_id: 17, p_obyekt_id: 3 }, kompaniyaId: 17, obyektId: 3 });
    for (const o of [undefined, 0, -1, 1.5, '1 or 1=1']) expect(keshArgs('t2_kesh_pul_tannarx_obyekt_v1', { kompaniya_id: 17, obyekt_id: o }).ok).toBe(false);
  });
});
