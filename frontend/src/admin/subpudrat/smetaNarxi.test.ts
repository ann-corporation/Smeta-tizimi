import { describe, expect, it } from 'vitest';
import { marjaQatori } from '../../lib/subpudratchi/hisob';
import type { SubTopshiriq } from '../../api/t2-sub';
import type { Qd } from './daraxt';
import { smetaNarxiBilan } from './smetaNarxi';

const q = (id: number, ota: number | null, tur: string, hajm: number | null, summa: number | null): Qd =>
  ({ id, ota_id: ota, tur, kod: null, nom: 'n', birlik: 'м3', hajm, narx: null, summa, norma: null, kat: null, transport_usul: null, tartib: id });
const top = { id: 1, qator_id: 10, hajm: 2, narx: 100, smeta_narx: null } as SubTopshiriq;

describe('eski oyna: ish qatorining smeta narxi resurslardan', () => {
  it('resurslar summasi / hajm; marja hisoblanadi', () => {
    const [x] = smetaNarxiBilan([top], [q(10, null, 'bl', 4, null), q(11, 10, 'rs', 1, 600), q(12, 10, 'rs', 1, 400)]);
    expect(x.smeta_narx).toBe(250);
    expect(marjaQatori(x)).toMatchObject({ smetaSumma: 500, subSumma: 200, farq: 300 });
  });
  it('narxsiz resurs — null qoladi', () => {
    const [x] = smetaNarxiBilan([top], [q(10, null, 'bl', 4, null), q(11, 10, 'rs', 1, null)]);
    expect(x.smeta_narx).toBeNull();
  });
});
