import { describe, expect, it, vi } from 'vitest';
import { PAKET_R2_MAX_BAYT, paketR2Kalit, paketR2Ol, paketR2Yoz } from './obyekt-paket-r2';

const A = 'W/"t2-paket-1-' + 'a'.repeat(32) + '"';

describe('obyekt-paket-r2', () => {
  it('kalit obyektga bitta, prefiks ostida', () => {
    expect(paketR2Kalit(153)).toBe('kesh/obyekt-paket/v1/153.json');
  });
  it('muhr formati noto‘g‘ri bo‘lsa R2 ga umuman murojaat yo‘q', async () => {
    const get = vi.fn(); const put = vi.fn();
    const b = { get, put } as unknown as R2Bucket;
    expect(await paketR2Ol(b, 1, 'INVALID')).toBeNull();
    expect(await paketR2Yoz(b, 1, 'INVALID', new Response('x').body!)).toBe(false);
    expect(get).not.toHaveBeenCalled(); expect(put).not.toHaveBeenCalled();
  });
  it('saqlangan muhr boshqa — null va oqim bekor qilinadi', async () => {
    const body = new Response('OLD').body!; const cancel = vi.spyOn(body, 'cancel');
    const b = { get: vi.fn(async () => ({ customMetadata: { muhr: 'W/"t2-paket-1-' + 'b'.repeat(32) + '"' }, body })) } as unknown as R2Bucket;
    expect(await paketR2Ol(b, 1, A)).toBeNull();
    expect(cancel).toHaveBeenCalled();
  });
  it('bo‘sh yoki juda katta tana yozilmaydi', async () => {
    const put = vi.fn(); const b = { put } as unknown as R2Bucket;
    expect(await paketR2Yoz(b, 1, A, new Response('').body ?? new ReadableStream({ start(c) { c.close(); } }))).toBe(false);
    expect(await paketR2Yoz(b, 1, A, new Response(new Uint8Array(PAKET_R2_MAX_BAYT + 1)).body!)).toBe(false);
    expect(put).not.toHaveBeenCalled();
  });
  it('tana muhr bilan bitta put da yoziladi', async () => {
    const put = vi.fn(async () => ({})); const b = { put } as unknown as R2Bucket;
    expect(await paketR2Yoz(b, 7, A, new Response('PAKET').body!)).toBe(true);
    expect(put).toHaveBeenCalledTimes(1);
    const [k, v, o] = put.mock.calls[0] as unknown as [string, ArrayBuffer, { customMetadata: Record<string, string> }];
    expect(k).toBe('kesh/obyekt-paket/v1/7.json');
    expect(new TextDecoder().decode(v)).toBe('PAKET');
    expect(o.customMetadata.muhr).toBe(A);
  });
});
