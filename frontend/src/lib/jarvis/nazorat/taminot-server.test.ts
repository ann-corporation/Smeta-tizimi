// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { nazoratOqi, type NazoratCtx } from './korinishlar';

/* Yordamchi va MCP sahifa ko'rsatadigan server natijasini aytadi, o'zi hisoblamaydi. Faqat sintetik ma'lumot. */
const HAMMA = ['document.read', 'smeta.read', 'narx.read', 'f2.read', 'financial.read'];
const uz = (s: string, _ru: string, q?: Record<string, string | number>) => (q ? s.replace(/\{([a-z]+)\}/g, (t, n: string) => String(q[n] ?? t)) : s);
const JAVOB = { ok: true, narxRuxsat: true, materiallar: [], taminotchilar: [], darajalar: { shubhali: 0, kuzatuv: 0, normal: 0, kam: 0 }, materialSoni: 0, taminotchiSoni: 0,
  kirimSoni: 10, narxliSoni: 6, tashlangan: 0, chetda: 1, nomalum: 0, taxminiy: 0, ortiqcha: { summa: 1500, solishtirilgan: 6, kerak: 5 }, jamiSumma: null,
  sabab: { nomsiz: 0, nomTopilmadi: 2, yozilmagan: 0, sanaUzoq: 1 } };
const oqi = vi.fn();
function ctx(javob: unknown, ruxsat = HAMMA) {
  const rpc = vi.fn(async (nom: string, _a?: unknown) => ({ status: 200, data: nom === 't2_modul_holat_v1' ? { ok: true, modullar: [] } : javob }));
  return { rpc, c: { kompaniyaId: 7, actorId: 3, bugun: '2026-12-23', text: uz, rpc, oqi, ruxsat: (p: string) => ruxsat.includes(p) } as unknown as NazoratCtx };
}

describe('taminot: server natijasi', () => {
  it('raqamlar server javobidan, xom jadval o‘qilmaydi', async () => {
    const { c, rpc } = ctx(JAVOB); const j = await nazoratOqi(c, 'taminot_narx');
    expect(j.raqamlar.map((r) => r.qiymat)).toEqual([10, 7, 3, 1500]);
    expect(rpc).toHaveBeenCalledWith('t2_kesh_pul_taminot_v1', { p_kompaniya_id: 7, p_actor_id: 3, p_davr: '12' });
    expect(oqi).not.toHaveBeenCalled();
  });
  it('narx ruxsati yo‘q - soni noma’lum (0 emas)', async () => {
    const j = await nazoratOqi(ctx({ ...JAVOB, narxRuxsat: false, narxliSoni: 0, chetda: 0, ortiqcha: { summa: null, solishtirilgan: 0, kerak: 5 } }, ['document.read']).c, 'taminot_narx');
    expect(j.raqamlar.map((r) => r.qiymat)).toEqual([10, null, null, null]);
  });
  it('chala javob ({ok:true}) - noma’lum', async () => {
    const j = await nazoratOqi(ctx({ ok: true }).c, 'taminot_narx');
    expect([j.holat, j.raqamlar.length]).toEqual(['nomalum', 0]);
  });
});
