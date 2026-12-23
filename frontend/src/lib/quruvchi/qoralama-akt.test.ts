/** PTO 3-to'plam: avtomatik qoralama akt hisobga kirmaydi; yangi server chaqiruvlari `{ ok: true }` javobida bo'sh raqam yasamaydi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { haqiqiyAkt } from '../aosr-hayot';
import { ijroToliqlik } from './ijro-toliqlik';
import { geodezistNavbati } from './sifat';
import { obyektF2PaketOl } from '../../api/t2-obyekt-f2';
import { narxAnomaliyaOl } from '../../api/t2-narx-anomaliya';

afterEach(() => vi.unstubAllGlobals());

describe('avtomatik qoralama akt', () => {
  it('haqiqiy akt emas', () => {
    expect(haqiqiyAkt({ holat: 'yangi', raqam: 'A-0001', qoralama_sabab: 'avto_raqam' } as never)).toBe(false);
    expect(haqiqiyAkt({ holat: 'yangi', raqam: '1', qoralama_sabab: null } as never)).toBe(true);
    expect(haqiqiyAkt({ holat: 'bekor', qoralama_sabab: null } as never)).toBe(false);
  });

  it('faqat qoralamaga bog‘langan yashirin ish — akt yo‘q', () => {
    const j = ijroToliqlik({
      qamrov: [{ qator_id: 1, kod: 'K', nom: 'Ish', birlik: 'm3', fakt_hajm: 2, yashirin: true, akt_bor: true, akt_holat: 'yangi' }],
      aosrlar: [{ id: 9, raqam: 'A-0001', holat: 'yangi', materiallar_soni: 0, qoralama: true }],
      aosrBog: new Map([[9, [1]]]), lab: [],
    });
    expect(j.qatorlar[0].aosr).toBe('yoq');
    expect(j.qatorlar[0].aosrRaqamlar).toEqual([]);
  });

  it('geodezist navbatiga tushmaydi', () => {
    const kirish = (qoralama: boolean) => geodezistNavbati({
      bugun: '2026-01-10', grafik: null, aosrBog: new Map([[1, [5]]]), ijro: { geodez: [], sxemalar: [] } as never,
      aosrlar: [{ id: 1, raqam: 'A-0001', holat: 'yangi', qoralama } as never],
      qamrov: [{ qator_id: 5, nom: 'Ish', yashirin: true, fakt_hajm: 1 } as never],
    });
    expect(kirish(true).some((x) => x.aosrId === 1)).toBe(false);
    expect(kirish(false).some((x) => x.aosrId === 1)).toBe(true);
  });
});

describe('server javobi chegarasi', () => {
  const stub = () => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 })));
  it('F-2 paketi: { ok: true } — null (0 emas)', async () => {
    stub();
    expect(await obyektF2PaketOl(1)).toBeNull();
  });
  it('narx farqlari: { ok: true } — xato, bo‘sh ro‘yxat emas', async () => {
    stub();
    await expect(narxAnomaliyaOl(1, null)).rejects.toThrow(/narx anomaliya/);
  });
});
