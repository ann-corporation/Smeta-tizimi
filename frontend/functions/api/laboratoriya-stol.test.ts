import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../_shared/auth', () => ({ tekshir: vi.fn(async () => ({ foydalanuvchi_id: 7 })) }));

import { onRequestGet, onRequestPost, oqishYuki, yozishYuki } from './laboratoriya';
import { oqishYuki as tomonOqish, xatoJavobi } from './tomon';

const ENV = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_KEY: 'service-key', SESSIYA_KALIT: 'a'.repeat(32) };
const post = (body: unknown) => ({ request: new Request('https://x/api/laboratoriya', { method: 'POST', headers: { Cookie: 's=1' }, body: JSON.stringify(body) }), env: ENV }) as never;
const get = (qs: string) => ({ request: new Request('https://x/api/laboratoriya?' + qs, { headers: { Cookie: 's=1' } }), env: ENV }) as never;
const UUID = '00000000-0000-4000-8000-000000000001';
const asos = { kompaniya_id: 3, aloqa_id: 2, obyekt_id: 100, sinov_turi: 'beton_kub', natija: 'nomalum', protokol_raqam: ' P-1 ', document_ids: [5], operation_id: UUID };

afterEach(() => vi.unstubAllGlobals());

describe('laboratoriya stoli — shlyuz yuklari', () => {
  it('protokol_yukla: metadata tozalanadi, pul qabul qilinmaydi, actor almashtirib bo‘lmaydi', () => {
    const y = yozishYuki('protokol_yukla', { ...asos, aosr_id: 9, namuna: ' Kub №1 ', namuna_soni: 3, summa: 1000000, invoys_raqam: 'X', p_actor_id: 99, xulosa: 'o‘qib bo‘lmadi' }) as Record<string, any>;
    expect(y).toMatchObject({ p_kompaniya_id: 3, p_aloqa_id: 2, p_obyekt_id: 100, p_sinov_turi: 'beton_kub', p_aosr_id: 9, p_namuna: 'Kub №1', p_natija: 'nomalum', p_document_ids: [5], p_operation_id: UUID });
    expect(y.p_malumot).toMatchObject({ protokol_raqam: 'P-1', xulosa: 'o‘qib bo‘lmadi', namuna_soni: 3 });
    expect(JSON.stringify(y)).not.toMatch(/summa|invoys|1000000/);
    expect(y).not.toHaveProperty('p_actor_id');
  });

  it('protokol_yukla: natija, fayl, tur va sana majburiy tekshiruvlari', () => {
    expect(yozishYuki('protokol_yukla', { ...asos, natija: 'kutilmoqda' })).toMatch(/natija/);   // «kutilmoqda» yuklab bo‘lmaydi
    expect(yozishYuki('protokol_yukla', { ...asos, natija: 'yaxshi' })).toMatch(/natija/);
    expect(yozishYuki('protokol_yukla', { ...asos, document_ids: [] })).toMatch(/document_ids/);   // PDF majburiy
    expect(yozishYuki('protokol_yukla', { ...asos, document_ids: Array.from({ length: 11 }, (_, i) => i + 1) })).toMatch(/document_ids/);
    expect(yozishYuki('protokol_yukla', { ...asos, sinov_turi: undefined })).toMatch(/sinov_turi/);
    expect(yozishYuki('protokol_yukla', { ...asos, sinov_turi: undefined, asl_sorov_id: 4 })).toMatchObject({ p_asl_sorov_id: 4, p_sinov_turi: null });   // qayta sinov
    expect(yozishYuki('protokol_yukla', { ...asos, protokol_sana: '1-1-2027' })).toMatch(/protokol_sana/);
    expect(yozishYuki('protokol_yukla', { ...asos, aloqa_id: undefined })).toMatch(/aloqa_id/);
    expect(yozishYuki('protokol_yukla', { ...asos, kompaniya_id: undefined })).toMatch(/kompaniya_id/);
    expect(yozishYuki('protokol_yukla', { ...asos, maydon: { ab: { b: 1 } } })).toMatch(/matn yoki son/);
    expect(yozishYuki('protokol_yukla', { ...asos, namuna_soni: 0 })).toMatch(/namuna/);
  });

  it('natija: «nomalum» ham qabul qilinadi, qayta yuborish murojaat_id talab qiladi', () => {
    expect(yozishYuki('natija', { kompaniya_id: 3, murojaat_id: 8, versiya: 1, natija: 'nomalum', document_ids: [5] })).toMatchObject({ p_malumot: { natija: 'nomalum' } });
    expect(yozishYuki('protokol_qayta_yubor', { kompaniya_id: 3 })).toMatch(/murojaat_id/);
    expect(yozishYuki('protokol_qayta_yubor', { kompaniya_id: 3, murojaat_id: 8, operation_id: UUID })).toMatchObject({ p_murojaat_id: 8, p_operation_id: UUID });
  });

  it('o‘qish: stol filtri oq ro‘yxat, obyektlar va aosr_lab', () => {
    expect(oqishYuki('stol', new URLSearchParams('kompaniya_id=3&filtr=nomos'))).toMatchObject({ p_kompaniya_id: 3, p_filtr: 'nomos', p_limit: 100 });
    expect(oqishYuki('stol', new URLSearchParams('kompaniya_id=3'))).toMatchObject({ p_filtr: 'hammasi' });
    expect(oqishYuki('stol', new URLSearchParams('kompaniya_id=3&filtr=drop'))).toMatch(/filtr/);
    expect(oqishYuki('obyektlar', new URLSearchParams('kompaniya_id=3'))).toEqual({ p_kompaniya_id: 3 });
    expect(oqishYuki('aosr_lab', new URLSearchParams('kompaniya_id=2&aosr_id=9'))).toMatchObject({ p_aosr_id: 9 });
    expect(oqishYuki('aosr_lab', new URLSearchParams('kompaniya_id=2'))).toMatch(/aosr_id/);
    expect(tomonOqish('nazorat_aosr_stol', new URLSearchParams('kompaniya_id=2&filtr=lab'))).toMatchObject({ p_filtr: 'lab' });
  });

  it('RPC ga actor sessiyadan boradi; ochiq bo‘lmagan amal rad etiladi', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, id: 1 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect((await onRequestPost(post({ amal: 'taqdim_ochir', kompaniya_id: 3 }))).status).toBe(400);
    expect((await onRequestPost(post({ ...asos, amal: 'protokol_yukla', p_actor_id: 99 }))).status).toBe(200);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('/rest/v1/rpc/t2_lab_protokol_yukla_v1');
    expect(JSON.parse(String(init.body))).toMatchObject({ p_actor_id: 7, p_kompaniya_id: 3 });
    fetchMock.mockClear();
    expect((await onRequestGet(get('bolim=stol&kompaniya_id=3&filtr=tuzatish'))).status).toBe(200);
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toContain('/rpc/t2_lab_stol_v1');
  });

  it('АОСР tasdiq qorovuli xatolari: LAB_MOS_EMAS dan oldin AOSR_LAB_* tanilishi kerak', () => {
    const a = xatoJavobi(JSON.stringify({ code: '23514', message: 'AOSR_LAB_MOS_EMAS: majburiy sinov natijasi mos emas yoki noma\'lum (Beton)' }));
    expect(a.status).toBe(409); expect(a.body).toMatchObject({ code: 'AOSR_LAB_MOS_EMAS' });
    expect(xatoJavobi(JSON.stringify({ code: '23514', message: 'AOSR_LAB_KUTILMOQDA: x' })).body).toMatchObject({ code: 'AOSR_LAB_KUTILMOQDA' });
    expect(xatoJavobi(JSON.stringify({ code: '23514', message: 'LAB_MOS_EMAS: x' })).body).toMatchObject({ code: 'LAB_MOS_EMAS' });
  });
});
