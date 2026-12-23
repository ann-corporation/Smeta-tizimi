import { describe, expect, it } from 'vitest';
import { soroIlovasi } from '../../src/lib/ilova/ilovalar';
import { dataPermission } from './permission-policy';
import { keshArgs, keshAsl, keshFunksiyaYoqmi, keshRpcmi } from './kesh-rpc';

const C = 't2_kesh_pul_chiqim_narx_v1', D = 't2_kesh_pul_taminotchi_dalil_v1';
describe('/api/kesh: M-29 qatorlari va yetkazib beruvchi dalili', () => {
  it.each([[C, 'financial.read', 'moliya'], [D, 'narx.read', soroIlovasi('t2_narx_kuzatuv')]] as const)('%s oq ro‘yxatda, darvozasi %s', (n, ruxsat, ilova) => {
    expect(keshRpcmi(n)).toBe(true); expect(dataPermission(keshAsl(n), false)).toBe(ruxsat); expect(soroIlovasi(keshAsl(n))).toBe(ilova);
    expect(keshArgs(n, {}).ok).toBe(false); expect(keshFunksiyaYoqmi(n, 404, 'PGRST202')).toBe(true);
  });
  it('faqat tekshirilgan argumentlar, actor tanadan olinmaydi', () => {
    expect(keshArgs(C, { kompaniya_id: 17, obyekt_id: 3, p_actor_id: 5 })).toEqual({ ok: true, args: { p_kompaniya_id: 17, p_obyekt_id: 3 }, kompaniyaId: 17, obyektId: 3 });
    expect(keshArgs(D, { kompaniya_id: 17, kalit: 'zavod a', p_actor_id: 5 })).toEqual({ ok: true, args: { p_kompaniya_id: 17, p_kalit: 'zavod a' }, kompaniyaId: 17 });
    for (const o of [undefined, 0, -1, 1.5, '1 or 1=1']) expect(keshArgs(C, { kompaniya_id: 17, obyekt_id: o }).ok).toBe(false);
    for (const kalit of [undefined, '', 5, 'x'.repeat(1001)]) expect(keshArgs(D, { kompaniya_id: 17, kalit }).ok).toBe(false);
  });
});
