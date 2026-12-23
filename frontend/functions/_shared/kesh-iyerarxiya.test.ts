import { describe, expect, it } from 'vitest';
import { keshArgs, keshAsl, keshFunksiyaYoqmi, keshRpcmi } from './kesh-rpc';
import { dataPermission } from './permission-policy';

const NOM = 't2_kesh_iyerarxiya_v1' as const;
describe('/api/kesh: kompaniya daraxti', () => {
  it('oq ro‘yxatda; darvoza qarori obyektlar ro‘yxati bilan bir xil (object.read)', () => {
    expect(keshRpcmi(NOM)).toBe(true);
    expect(dataPermission(keshAsl(NOM), false)).toBe(dataPermission('t2_obyekt_jami', false));
    expect(dataPermission(keshAsl(NOM), false)).toBe('object.read');
  });
  it('faqat kompaniya_id qabul qiladi; tanadagi actor e’tiborsiz', () => {
    expect(keshArgs(NOM, { kompaniya_id: 17, p_actor_id: 1 })).toEqual({ ok: true, args: { p_kompaniya_id: 17 }, kompaniyaId: 17 });
    for (const k of [undefined, 0, -1, 'x']) expect(keshArgs(NOM, { kompaniya_id: k }).ok).toBe(false);
  });
  it('funksiya bazada yo‘q — FUNKSIYA_YOQ (ekran eski o‘qishga qaytadi)', () => {
    expect(keshFunksiyaYoqmi(NOM, 404, '{"code":"PGRST202"}')).toBe(true);
    expect(keshFunksiyaYoqmi(NOM, 500, 'PGRST202')).toBe(false);
  });
});
