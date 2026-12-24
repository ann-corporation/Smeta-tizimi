import { describe, expect, it, vi } from 'vitest';
import { onRequestPost, oqishYuki, yozishYuki } from './loyihachi';

describe('loyihachi shlyuzi: buyurtmachi orqali chiqarish', () => {
  it('shlyuz yuki: buyurtmachi bo‘limi va chiqar parametri', () => {
    expect(oqishYuki('buyurtmachi', new URLSearchParams({ kompaniya_id: '5', toplam_id: '9' }))).toEqual({ p_kompaniya_id: 5, p_toplam_id: 9 });
    expect(oqishYuki('buyurtmachi', new URLSearchParams({ kompaniya_id: '5' }))).toBe('toplam_id kerak');
    expect(yozishYuki('chiqar', { kompaniya_id: 1, revizya_id: 4, aloqa_idlar: [7] })).not.toHaveProperty('p_buyurtmachi_aloqa_id');
    expect(yozishYuki('chiqar', { kompaniya_id: 1, revizya_id: 4, aloqa_idlar: [7], buyurtmachi_aloqa_id: 3 })).toMatchObject({ p_buyurtmachi_aloqa_id: 3 });
    expect(yozishYuki('chiqar', { kompaniya_id: 1, revizya_id: 4, aloqa_idlar: [7], buyurtmachi_aloqa_id: 'x' })).toBe('buyurtmachi_aloqa_id noto‘g‘ri');
  });
  it('shlyuz buyurtmachi bilan boshqa RPC ni chaqiradi; bo‘lmasa avvalgisini', async () => {
    const manzillar: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (u: string) => { manzillar.push(u); return new Response('{"ok":true}'); }));
    const chaqir = (tana: unknown) => onRequestPost({
      request: new Request('https://x.test/api/loyihachi', { method: 'POST', body: JSON.stringify(tana) }),
      env: { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k', SESSIYA_KALIT: 's' },
      data: { authority: { foydalanuvchi_id: 1 } },
    } as never);
    const permission = await import('../_shared/permission-policy');
    vi.spyOn(permission, 'cachedAuthority').mockReturnValue({ foydalanuvchi_id: 1 } as never);
    await chaqir({ amal: 'chiqar', kompaniya_id: 1, revizya_id: 4, aloqa_idlar: [7], buyurtmachi_aloqa_id: 3 });
    await chaqir({ amal: 'chiqar', kompaniya_id: 1, revizya_id: 4, aloqa_idlar: [7] });
    await chaqir({ amal: 'chiqar', kompaniya_id: 1, revizya_id: 4, aloqa_idlar: [7], togridan: true });
    await chaqir({ amal: 'chiqar', kompaniya_id: 1, revizya_id: 4, aloqa_idlar: [7], togridan: 'true' });
    expect(manzillar.map((u) => u.split('/rpc/')[1])).toEqual(['t2_chizma_buyurtmachiga_chiqar_v1', 't2_chizma_chiqar_v1', 't2_chizma_togridan_chiqar_v1', 't2_chizma_chiqar_v1']);
    expect(yozishYuki('chiqar', { kompaniya_id: 1, revizya_id: 4, togridan: true, buyurtmachi_aloqa_id: 3 })).toBe('togridan va buyurtmachi_aloqa_id birga bo‘lmaydi');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});
