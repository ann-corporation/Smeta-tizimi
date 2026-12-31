/** O'z parki reyslari: haydovchi o'qiy oladi, pulni ko'rmaydi; huquqsiz rolga eshik yopiq. */
import { describe, expect, it } from 'vitest';
import { ROLE_PERMISSIONS } from '../../src/lib/company-authorization/effective-authorization';
import { requestPermission } from './permission-policy';
import { ruxsatBormi } from './role-authority';
import { REYS_PUL, transportOqishi, transportPulTozala } from './transport-oqish';

type Rol = keyof typeof ROLE_PERMISSIONS;
const otadi = (rol: Rol) => ruxsatBormi(ROLE_PERMISSIONS[rol] as readonly string[], requestPermission('sb', 'POST', { soro: 'transport_ol_v1', bolim: 'bugun' }, new URLSearchParams())!);
const reys = () => ({ id: 1, holat: 'reja', narx_qqs_siz: 900000, qqs_foiz: 12, tarif_id: 3, tannarx: { jami: 272000 }, yoqilgi_narx_fakt: 10000, yol_haqi: 5, boshqa_xarajat: 7, boshqa_izoh: 'x',
  bekatlar: [{ nom: 'Karyer' }], yuklar: [{ nom: 'Qum', ogirlik_t: 6 }], taqsimot: [{ id: 4, obyekt_id: 9, ulush: 0.75, summa_qqs_siz: 204000 }] });
const sess = (h: readonly string[], rol = 'haydovchi') => ({ rol, permissionsByCompany: { 17: h } });

describe('transport_ol_v1 eshigi', () => {
  it('haydovchi, dispetcher va mexanik o‘tadi; usta, omborchi, laborant — yo‘q', () => {
    for (const r of ['haydovchi', 'dispetcher', 'mexanik', 'boss'] as Rol[]) expect(otadi(r), r).toBe(true);
    for (const r of ['usta', 'laborant', 'qorovul'] as Rol[]) expect(otadi(r), r).toBe(false);
    expect(transportOqishi('t2_shartnoma')).toBeNull(); expect(transportOqishi(undefined)).toBeNull();
  });
  it('haydovchiga reys, bekat va yuk keladi, pul maydonlari kelmaydi', () => {
    const n = transportPulTozala('transport_ol_v1', { ok: true, reyslar: [reys()] }, 17, sess(ROLE_PERMISSIONS.haydovchi)) as { reyslar: Record<string, unknown>[]; pul_yashirin: boolean };
    expect(n.pul_yashirin).toBe(true); expect(n.reyslar[0]).toMatchObject({ id: 1, bekatlar: [{ nom: 'Karyer' }], yuklar: [{ nom: 'Qum', ogirlik_t: 6 }], taqsimot: [{ obyekt_id: 9 }] });
    for (const k of REYS_PUL) expect(n.reyslar[0], k).not.toHaveProperty(k);
    expect(JSON.stringify(n)).not.toMatch(/900000|272000|204000/);
  });
  it('mexanikka hisobot va tariflarda ham pul kelmaydi: maydon null, km va reys soni qoladi', () => {
    const h = ROLE_PERMISSIONS.mexanik;
    const kpi = transportPulTozala('transport_ol_v1', { ok: true, bolim: 'kpi', qatorlar: [{ guruh: 'jami', reys: 3, km: 120, xarajat: 621000, daromad_qqs_siz: 800000, daromad_qqs_bilan: 896000, foyda: 179000, xarajat_daromadli: 621000, xarajat_tonna_km: 600000 }], bandlik: [{ foiz: 40 }] }, 17, sess(h, 'mexanik')) as { qatorlar: Record<string, unknown>[]; pul_yashirin: boolean };
    expect(kpi.qatorlar[0]).toEqual({ guruh: 'jami', reys: 3, km: 120, xarajat: null, daromad_qqs_siz: null, daromad_qqs_bilan: null, foyda: null, xarajat_daromadli: null, xarajat_tonna_km: null }); expect(kpi.pul_yashirin).toBe(true);
    const soz = transportPulTozala('transport_ol_v1', { ok: true, bolim: 'sozlama', tariflar: [{ id: 1, nom: 'Shahar', km_narx: 5000, reys_narx: 300000, marja_foiz: 15, qqs_foiz: 12 }], yoqilgi_narxlari: [{ narx: 11000 }] }, 17, sess(h, 'mexanik'));
    expect(soz).toEqual({ ok: true, bolim: 'sozlama', tariflar: [{ id: 1, nom: 'Shahar', km_narx: null, reys_narx: null, marja_foiz: null, qqs_foiz: 12 }], yoqilgi_narxlari: [], pul_yashirin: true });
  });
  it('dispetcher va superadmin hammasini ko‘radi; boshqa kompaniyadagi huquq hisobga olinmaydi', () => {
    const asl = { ok: true, reyslar: [reys()] };
    expect(transportPulTozala('transport_ol_v1', asl, 17, sess(['logistics.dispatch']))).toBe(asl);
    expect(transportPulTozala('transport_ol_v1', asl, 17, { rol: 'superadmin' })).toBe(asl);
    expect(transportPulTozala('transport_ol_v1', asl, 18, sess(['logistics.dispatch']))).not.toBe(asl);
    expect(transportPulTozala('boshqa', asl, 17, sess([]))).toBe(asl);
    expect(transportPulTozala('transport_ol_v1', { ok: true, bolim: 'park' }, 17, sess([]))).toEqual({ ok: true, bolim: 'park' });
  });
});
