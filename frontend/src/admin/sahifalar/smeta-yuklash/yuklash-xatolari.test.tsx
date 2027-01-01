/** Birinchi marta kirgan foydalanuvchi yo'li: yuklash yiqilganda ekranda nima deyiladi va nimani bosish mumkin. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

type Varaq = { name: string; rows: unknown[][]; merges: []; formulalar: [] };
const h = vi.hoisted(() => ({ kitob: null as unknown, xato: null as Error | null, obyekt: { id: 5, nom: 'Obyekt', loyiha_id: 1, qator_soni: 0 }, daraxt: { ok: true } as Record<string, unknown> }));

vi.mock('../../../umumiy/kontekst/KompaniyaKontekst', () => ({ useKompaniya: () => ({ joriy: { id: 17 }, yuklanmoqda: false }) }));
vi.mock('../../../umumiy/kontekst/PTOWorkspaceContext', () => ({ usePTOWorkspace: () => ({ scope: { objectId: 5 }, setObjectId: vi.fn() }) }));
vi.mock('../../../api/supabase', async (asl) => {
  let n = 0;
  return { ...(await asl<typeof import('../../../api/supabase')>()), sbT2ObyektlarOlKomp: async () => ({ ok: true, qatorlar: [h.obyekt] }), sbT2DaraxtOl: async () => h.daraxt, sbT2ResursKategoriyaBelgila: async () => ({ ok: true }), yangiOperationId: () => `op-${++n}` };
});
vi.mock('../../../api/t2-narx-dalil', () => ({ obyektHududOl: async () => null, obyektHududBelgila: async () => ({ ok: true }) }));
vi.mock('../../../lib/f2-import-parse/xlsxFonda', () => ({ readXlsxFonda: async () => { if (h.xato) throw h.xato; return h.kitob; } }));
vi.mock('../SmetaPodvalNakrutka', () => ({ SmetaPodvalNakrutka: () => null, podvalniAvtoYoz: async () => ({ holat: 'otkazildi' }) }));
vi.mock('../../../hujjat-maydoni/DiskdanTanlash', () => ({ DiskdanTanlashTugma: () => null }));

import SmetaYuklaNative from '../SmetaYuklaNative';

const kitob = (...varaqlar: Array<[string, unknown[][]]>) => {
  const sheets: Varaq[] = varaqlar.map(([name, rows]) => ({ name, rows, merges: [], formulalar: [] }));
  return { sheets, sheet: (n: string) => sheets.find((s) => s.name === n) ?? null };
};
const LRV: unknown[][] = [
  ['ЛОКАЛЬНАЯ РЕСУРСНАЯ ВЕДОМОСТЬ № 1'],
  ['№№', 'ОБОСНОВАНИЕ', 'НАИМЕНОВАНИЕ РАБОТ И РЕСУРСОВ', 'ЕД.ИЗМ', 'КОЛ-ВО', null, 'ЦЕНА', 'СУММА'],
  [null, null, null, null, 'НА ЕДИНИЦУ', 'ПО ПРОЕКТУ', null, null],
  [1, 2, 3, 4, 5, 6, 7, 8],
  ['РАЗДЕЛ: ПОЛЫ'],
  ['1', 'E11-1-1', 'УСТРОЙСТВО ПОЛОВ', 'М2', null, 20, null, null],
  ['1.1', '000010', 'ЦЕМЕНТ', 'Т', 2, 40, 500, 20000],
  ['1.2', '000011', 'ПЕСОК', 'М3', 1, 20, 100, 2000],
];
const fayl = (nom = 'SMETA_2026.xlsx', mazmun = 'PK') => new File([mazmun], nom);
const javob = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => { if (b === undefined) throw new Error('not JSON'); return b; } });

/** `/api/smeta-yukla` amallari bo'yicha javoblar; hujjat-yukla doim muvaffaqiyatli. */
function server(amallar: Record<string, (b: Record<string, unknown>) => unknown>) {
  const chaqiriqlar: Array<Record<string, unknown>> = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes('hujjat-yukla')) return amallar.hujjat ? amallar.hujjat({}) : javob({ ok: true, document_id: 9 });
    const b = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    chaqiriqlar.push(b);
    return (amallar[String(b.amal)] ?? (() => javob({ ok: false, code: 'BAD_AMAL' }, 400)))(b);
  }));
  return chaqiriqlar;
}
/** Bo'lak qabuli: jami — haqiqatan kelgan qatorlar soni (bitta bo'lak). */
const qabul = (b: Record<string, unknown>) => javob({ ok: true, jami: (b.qatorlar as unknown[]).length });
async function tanla(f = fayl(), props: Record<string, unknown> = {}) {
  render(<SmetaYuklaNative obyektId={5} {...props} />);
  fireEvent.change(await screen.findByLabelText(h.obyekt.qator_soni ? 'Smeta revision fayli' : 'Smeta fayli'), { target: { files: [f] } });
}
async function importBos() {
  const b = await screen.findByText('Smetani yuklash');
  await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(b);
}
const xatoMatni = async (qism: string) => waitFor(() => { const a = screen.getAllByRole('alert').map((x) => x.textContent).join(' | '); expect(a).toContain(qism); return a; });

beforeEach(() => {
  h.kitob = kitob(['ЛРВ', LRV]); h.xato = null; h.obyekt = { id: 5, nom: 'Obyekt', loyiha_id: 1, qator_soni: 0 }; h.daraxt = { ok: true, qatorlar: [] };
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  server({});
});

describe('fayl bosqichi', () => {
  it('PDF tashlansa — PDF ekani va Excel kerakligi aytiladi, fayl maydoni qoladi', async () => {
    h.xato = new Error('XLSX_NOT_A_ZIP: End-of-central-directory record not found');
    await tanla(fayl('smeta.pdf', '%PDF-1.7'));
    expect(await xatoMatni('PDF')).not.toMatch(/XLSX_|directory/);
    expect(screen.getByLabelText('Smeta fayli')).toBeTruthy();
  });

  it('bo‘sh kitob — «Fayl bo‘sh» va «Boshqa fayl tanlash» fayl maydonini qaytaradi', async () => {
    h.kitob = kitob(['Лист1', []]);
    await tanla();
    expect((await screen.findByTestId('fayl-bosh')).textContent).toContain('yozuv yo‘q');
    fireEvent.click(screen.getByText('Boshqa fayl tanlash'));
    expect(await screen.findByLabelText('Smeta fayli')).toBeTruthy();
  });

  it('smeta bo‘lmagan jadval — sabab bitta marta, boshqa faylga yo‘l bor (oldin tugma yo‘q edi)', async () => {
    h.kitob = kitob(['Xodimlar', [['Ism', 'Telefon'], ['Ali', '1'], ['Vali', '2']]]);
    await tanla();
    expect((await screen.findByTestId('bos-daraxt')).textContent).toContain('ish qatori o‘qilmadi');
    expect(screen.getByTestId('smeta-tahlil').textContent).not.toContain('kamida bitta varaqni');
    fireEvent.click(screen.getByText('Boshqa fayl tanlash'));
    expect(await screen.findByLabelText('Smeta fayli')).toBeTruthy();
  });

  it('joriy smeta o‘qilmasa — fayl ayblanmaydi, tarmoq aytiladi', async () => {
    h.obyekt = { ...h.obyekt, qator_soni: 30 }; h.daraxt = { ok: false, code: 'NETWORK' };
    server({ smeta_bogliqlik: () => javob({ ok: false, code: 'X' }) });
    await tanla();
    expect(await xatoMatni('Internet')).not.toContain('Excelda ochib');
  });
});

describe('server bosqichi', () => {
  it('smeta allaqachon bor — faylni versiya sifatida saqlash tugmasi chiqadi', async () => {
    const versiya = vi.fn(); const f = fayl();
    server({ import_boshla: () => javob({ ok: false, code: 'SMETA_ALREADY_EXISTS' }, 409) });
    await tanla(f, { onVersiyaSaqla: versiya });
    await importBos();
    fireEvent.click(await screen.findByTestId('xato-versiya'));
    expect(versiya).toHaveBeenCalledWith(f);
  });

  it('ruxsat yo‘q / sessiya tugagan / 5xx — kodsiz matn', async () => {
    server({ hujjat: () => javob({ ok: false, code: 'PERMISSION_DENIED', error: 'x' }, 403) });
    await tanla();
    await importBos();
    expect(await xatoMatni('ruxsati yo‘q')).not.toContain('PERMISSION');
    server({ hujjat: () => javob(undefined, 401) });
    await importBos();
    await xatoMatni('qaytadan kiring');
    server({ import_boshla: () => javob(undefined, 502) });
    await importBos();
    await xatoMatni('Server javob bermadi');
  });

  it('qism yetib bormagan — CHALA smetani yakunlash taklif qilinmaydi, davom ettirish o‘sha amal ID bilan', async () => {
    let yiq = true;
    const ch = server({
      import_boshla: () => javob({ ok: true, sessiya_id: 3 }),
      import_bolak: (b) => (yiq ? javob({ ok: false, code: 'IMPORT_RPC_FAILED', xato: 'Kanonik smeta importi bajarilmadi. (57014)' }, 502) : qabul(b)),
      import_yakunla: () => javob({ ok: true, qator_soni: 4 }),
    });
    const f2 = vi.fn();
    await tanla(fayl(), { onF2Tayyorlash: f2 });
    await importBos();
    const davom = await screen.findByTestId('import-davom');
    expect(screen.queryByText('Yakunlashni qayta urinish')).toBeNull();
    expect(await xatoMatni('1-qism yuborilmadi')).not.toMatch(/57014|Kanonik/);
    yiq = false;
    fireEvent.click(davom);
    fireEvent.click(await screen.findByTestId('natija-f2'));
    expect(f2).toHaveBeenCalled();
    const ids = ch.filter((x) => x.amal === 'import_boshla').map((x) => x.operationId);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(1);
  });

  it('hammasi yetgan, yakunlash yiqilgan — «Yakunlashni qayta urinish»; bekor qilingach yangi amal ID ochiladi', async () => {
    const ch = server({
      import_boshla: () => javob({ ok: true, sessiya_id: 3 }), import_bolak: qabul,
      import_yakunla: () => javob(undefined, 502), import_bekor: () => javob({ ok: true }),
    });
    await tanla();
    await importBos();
    await screen.findByText('Yakunlashni qayta urinish');
    expect(screen.queryByTestId('import-davom')).toBeNull();
    fireEvent.click(screen.getByText('Importni bekor qilish'));
    await waitFor(() => expect(screen.queryByText('Yakunlashni qayta urinish')).toBeNull());
    await importBos();
    await screen.findByText('Yakunlashni qayta urinish');
    const ids = ch.filter((x) => x.amal === 'import_boshla').map((x) => x.operationId);
    expect(new Set(ids).size).toBe(2);
  });

  it('0 qator yozilsa — natija ekrani yo‘q, sabab va «Kamchilik ayting» bor', async () => {
    server({ import_boshla: () => javob({ ok: true, sessiya_id: 3 }), import_bolak: qabul, import_yakunla: () => javob({ ok: true, qator_soni: 0 }) });
    await tanla();
    await importBos();
    await xatoMatni('bitta ham qator tushmadi');
    expect(screen.getByTestId('bos-import-kamchilik')).toBeTruthy();
    expect(screen.queryByTestId('yuklash-natija')).toBeNull();
  });

  it('serverdagi qatorlar soni yuborilganidan farq qilsa yakunlanmaydi, sessiya bekor qilinadi', async () => {
    const ch = server({ import_boshla: () => javob({ ok: true, sessiya_id: 3 }), import_bolak: () => javob({ ok: true, jami: 9999 }), import_bekor: () => javob({ ok: true }), import_yakunla: () => javob({ ok: true, qator_soni: 9999 }) });
    await tanla();
    await importBos();
    await xatoMatni('teng chiqmadi');
    expect(ch.map((x) => x.amal)).toContain('import_bekor');
    expect(ch.map((x) => x.amal)).not.toContain('import_yakunla');
  });

  it('varaq tanlovi o‘zgarsa davom ettirish eski sessiyani bekor qilib, yangisini ochadi (eski varaq qatorlari aralashmaydi)', async () => {
    h.kitob = kitob(['ЛРВ', LRV], ['ЛРВ 2', LRV]);
    let yiq = true; let sess = 0;
    const ch = server({ import_boshla: () => javob({ ok: true, sessiya_id: ++sess }), import_bolak: qabul, import_bekor: () => javob({ ok: true }),
      import_yakunla: () => (yiq ? javob(undefined, 502) : javob({ ok: true, qator_soni: 4 })) });
    await tanla();
    await importBos();
    await screen.findByText('Yakunlashni qayta urinish');
    yiq = false;
    fireEvent.change(screen.getByLabelText('ЛРВ 2 — varaq turi'), { target: { value: 'etibor_bermaslik' } });
    await importBos();
    await screen.findByTestId('yuklash-natija');
    const bosh = ch.filter((x) => x.amal === 'import_boshla'); const bolak = ch.filter((x) => x.amal === 'import_bolak');
    expect(new Set(bosh.map((x) => x.operationId)).size).toBe(2);
    expect(ch.find((x) => x.amal === 'import_bekor')?.sessiyaId).toBe(1);
    expect(bolak.map((x) => x.sessiyaId)).toEqual([1, 2]);
    expect((bolak[1].qatorlar as unknown[]).length).toBeLessThan((bolak[0].qatorlar as unknown[]).length);
  });

  it('boshqa fayl tanlansa eski faylning «Yakunlashni qayta urinish» tugmasi qolmaydi', async () => {
    server({ import_boshla: () => javob({ ok: true, sessiya_id: 3 }), import_bolak: qabul, import_yakunla: () => javob(undefined, 502) });
    await tanla();
    await importBos();
    await screen.findByText('Yakunlashni qayta urinish');
    fireEvent.click(screen.getAllByText('Boshqa fayl tanlash')[0]);
    fireEvent.change(await screen.findByLabelText('Smeta fayli'), { target: { files: [fayl('BOSHQA.xlsx')] } });
    await screen.findByText('Smetani yuklash');
    expect(screen.queryByText('Yakunlashni qayta urinish')).toBeNull();
  });
});
