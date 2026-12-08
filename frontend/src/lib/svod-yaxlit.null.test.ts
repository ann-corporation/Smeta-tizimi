import { describe, expect, it } from 'vitest';
import { bolimJamilari, type SvodYaxlit } from './svod-yaxlit';

const svod = { bolimlar: [{ id: 1, qator_id: 1, nom: 'B', svod_summa: null, qqs_stavka: null, qqssiz: 0, barglar: 0, asos: 'barglar', dalil: {} }] } as unknown as SvodYaxlit;
const q = (id: number, ota_id: number | null, hajm: number | null, narx: number | null) => ({ id, ota_id, tur: ota_id == null ? 'bl' : 'rs', hajm, narx });

/** ESKI smeta hisobi (bolimJamilari ichidagi `(hajm ?? 0) * narx`) */
const eskiSmeta = (rows: ReturnType<typeof q>[]) => rows.filter((r) => r.ota_id != null && r.narx != null).reduce((s, r) => s + (r.hajm ?? 0) * (r.narx as number), 0);

describe('bolimJamilari: hajm noma\'lum (eski vs yangi)', () => {
  it('hammasi ma\'lum: smeta eski bilan bir xil, smetaNomalum 0', () => {
    const rows = [q(1, null, null, null), q(2, 1, 3, 100), q(3, 1, 2.5, 40)];
    const n = bolimJamilari(rows, () => 1, svod).get(1)!;
    expect(n.smeta).toBe(eskiSmeta(rows));
    expect(n.smetaNomalum).toBe(0);
  });
  it('hajm null: smeta o\'zgarmaydi (ma\'lumlar yig\'indisi), lekin smetaNomalum=1 ko\'rinadi', () => {
    const rows = [q(1, null, null, null), q(2, 1, 3, 100), q(3, 1, null, 40)];
    const n = bolimJamilari(rows, () => 1, svod).get(1)!;
    expect(n.smeta).toBe(eskiSmeta(rows));
    expect(n.smetaNomalum).toBe(1);
  });
});
