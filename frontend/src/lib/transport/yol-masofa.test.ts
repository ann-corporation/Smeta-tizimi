/** Brauzer keshi: bir xil marshrut ikki marta so‘ralmaydi; to‘g‘ri chiziqli javob qabul qilinmaydi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { masofaManbasi, yolKeshTozala, yolMasofaOl } from './yol-masofa';

const A = { lat: 40.1, lng: 65.37 }, B = { lat: 39.77, lng: 64.42 };
const javob = (x: unknown) => vi.fn(async () => new Response(JSON.stringify(x)));
afterEach(() => { yolKeshTozala(); vi.unstubAllGlobals(); });

describe('yolMasofaOl', () => {
  it('yaxlitlangan juftlik bir marta so‘raladi (bir vaqtda ham)', async () => {
    const f = javob({ ok: true, km: 131, daqiqa: 120, manba: 'yol' });
    vi.stubGlobal('fetch', f);
    const [x, y] = await Promise.all([yolMasofaOl(A, B), yolMasofaOl({ lat: 40.100001, lng: 65.370001 }, B)]);
    await yolMasofaOl(A, B);
    expect(x?.km).toBe(131); expect(y?.km).toBe(131);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('taxminiy yoki chala javob — null va keshlanmaydi', async () => {
    for (const x of [{ ok: true, km: 170, daqiqa: 1, manba: 'taxminiy' }, { ok: true }, { ok: false, code: 'YOL_TOPILMADI' }]) {
      const f = javob(x); vi.stubGlobal('fetch', f);
      expect(await yolMasofaOl(A, B)).toBeNull();
      expect(await yolMasofaOl(A, B)).toBeNull();
      expect(f).toHaveBeenCalledTimes(2);
    }
  });
  it('saqlangan manba: yozilgani, bo‘lmasa tizim narxi kirishi; noma’lum — null', () => {
    expect(masofaManbasi({ narx_hisob: { manba: 'qolda' } })).toBe('qolda');
    expect(masofaManbasi({ narx_hisob: null, tizim_narx_hisob: { kirish: { km_manba: 'taxminiy' } } })).toBe('taxminiy');
    expect(masofaManbasi({ narx_hisob: null })).toBeNull();
  });
});
