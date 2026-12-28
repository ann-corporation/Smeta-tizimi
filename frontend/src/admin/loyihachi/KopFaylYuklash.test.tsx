/**
 * Ko'p faylli chizma yuklash: asl fayl `aslFaylSaqla` (haqiqiy) orqali, varaq/revizya mavjud /api/loyihachi yo'li (haqiqiy klient va shlyuz
 * yuk yasovchisi) orqali. RPC argumentlari migratsiya SQL imzosiga qarab tekshiriladi.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ToplamKorinishi } from '../../api/t2-loyihachi';
import { KopFaylYuklash } from './KopFaylYuklash';
import { faylNomidan, reyestrNomi } from './fayl-nomidan';
import { CHIZMA_MARKALARI } from '../../lib/loyihachi/chizma-revizya';
import { hujjatKodi } from '../../lib/hujjat-katalog/turlar';

const m = vi.hoisted(() => ({ toast: vi.fn(), hujjatYukla: vi.fn() }));
vi.mock('../../umumiy/ui/Toast', () => ({ toast: m.toast }));
vi.mock('../../api/t2-loyiha', () => ({ sbLoyihaUmumiy: async () => ({ ok: true, id: 55 }) }));
vi.mock('../../api/t2-hujjat-canonical', () => ({
  hujjatYukla: m.hujjatYukla,
  faylSha256: async (f: File) => Array.from(f.name).reduce((s, c) => s + c.charCodeAt(0).toString(16), '').padEnd(64, '0').slice(-64),
}));

const migratsiyalar = join(process.cwd(), '..', 'supabase', 'migrations');
const oxirgiTana = (fn: string): string => {
  let tana = '';
  for (const f of readdirSync(migratsiyalar).filter((x) => x.endsWith('.sql') && !/\.(rollback|acceptance)\.sql$/.test(x)).sort()) {
    const x = new RegExp(`create or replace function public\\.${fn}\\(([\\s\\S]*?)\\)\\s*returns[\\s\\S]*?end \\$\\$;`, 'i').exec(readFileSync(join(migratsiyalar, f), 'utf8'));
    if (x) tana = x[0];
  }
  return tana;
};
const sqlArglari = (fn: string) => {
  const t = oxirgiTana(fn);
  return t.slice(t.indexOf('(') + 1, t.indexOf(')')).split(',').map((a) => a.trim().split(/\s+/)[0]).sort();
};

type Javob = Record<string, unknown>;
let yozuvlar: Javob[] = [];
let royxat: ToplamKorinishi[] = [];
let javoblar: Record<string, Javob[]> = {};

const varaq = (revizyalar: Array<Partial<ToplamKorinishi['revizyalar'][number]>> = []): ToplamKorinishi => ({
  id: 9, bosqich: 'RD', marka: 'КЖ', varaq: '1', nom: 'Plan', obyekt_id: 100, obyekt_nom: 'A', aloqa_id: 2, egasi: true, egasi_nom: 'L', boglanish_soni: 0,
  revizyalar: revizyalar as ToplamKorinishi['revizyalar'],
});
const fayl = (nom: string) => new File(['%PDF'], nom, { type: 'application/pdf' });
const tanla = (...nomlar: string[]) => fireEvent.change(screen.getByLabelText(/Bir nechta chizma fayli/), { target: { files: nomlar.map(fayl) } });
const onTayyor = vi.fn();
const qur = (borlar: ToplamKorinishi[] = royxat) => render(<KopFaylYuklash kompaniyaId={3} aloqaId={2} obyektId={100} bosqich="RD" borlar={borlar} onTayyor={onTayyor} />);
const yubor = () => fireEvent.click(screen.getByText('Hammasiga qoralama yaratish'));

beforeEach(() => {
  yozuvlar = []; royxat = []; javoblar = {};
  m.toast.mockReset(); m.hujjatYukla.mockReset(); onTayyor.mockReset();
  let docId = 70; let id = 0;
  m.hujjatYukla.mockImplementation(async () => ({ ok: true, data: { document_id: ++docId } }));
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    let javob: Javob;
    if (init?.method === 'POST') {
      const tana = JSON.parse(String(init.body)) as Javob;
      yozuvlar.push(tana);
      javob = javoblar[String(tana.amal)]?.shift() ?? { ok: true, id: ++id };
    } else {
      expect(url).toContain('bolim=royxat');
      javob = javoblar.royxat?.shift() ?? { ok: true, toplamlar: royxat };
    }
    return new Response(JSON.stringify(javob));
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('fayl nomidan', () => {
  it('marka, varaq, nom; tanilmagan nom bo‘sh qoladi', () => {
    expect(faylNomidan('КЖ-12 План фундамента.pdf', CHIZMA_MARKALARI)).toEqual({ marka: 'КЖ', varaq: '12', nom: 'План фундамента' });
    expect(faylNomidan('АР_3.pdf', CHIZMA_MARKALARI)).toEqual({ marka: 'АР', varaq: '3', nom: '' });
    expect(faylNomidan('scan_0001.pdf', CHIZMA_MARKALARI)).toMatchObject({ marka: '', varaq: '' });
    expect(reyestrNomi('КЖ-1 План.pdf')).toBe('кж-1_план.pdf');
  });
});

describe('ko‘p faylli yuklash', () => {
  it('har fayl aslFaylSaqla bilan saqlanadi va o‘z varag‘iga revizya bo‘ladi', async () => {
    qur();
    tanla('КЖ-1 План.pdf', 'АР-2 Фасад.pdf');
    yubor();
    await waitFor(() => expect(onTayyor).toHaveBeenCalled());
    expect(m.hujjatYukla).toHaveBeenCalledTimes(2);
    expect(m.hujjatYukla.mock.calls[0][0]).toMatchObject({ kompaniyaId: 3, loyihaId: 55, obyektId: null, documentType: hujjatKodi('chizma') });
    expect((m.hujjatYukla.mock.calls[0][0] as { file: File }).file.name).toBe('КЖ-1 План.pdf');
    expect(yozuvlar.map((y) => y.amal)).toEqual(['toplam_saqla', 'revizya_yarat', 'toplam_saqla', 'revizya_yarat']);
    expect(yozuvlar[0]).toMatchObject({ aloqa_id: 2, obyekt_id: 100, bosqich: 'RD', marka: 'КЖ', varaq: '1', nom: 'План' });
    expect(yozuvlar[1]).toMatchObject({ toplam_id: 1, document_id: 71, ozgarish_izohi: null });
  });

  it('brauzer yuki -> shlyuz -> RPC argumentlari migratsiya imzosiga mos; ro‘yxat `fayl` va `document_id` beradi', async () => {
    qur();
    tanla('КЖ-1.pdf');
    yubor();
    await waitFor(() => expect(onTayyor).toHaveBeenCalled());
    /* Shlyuz matndan o'qiladi: u Cloudflare tiplarida, ilova tsc siga kirmaydi. */
    const shlyuz = readFileSync(join(process.cwd(), 'functions', 'api', 'loyihachi.ts'), 'utf8');
    for (const [amal, fn] of [['toplam_saqla', 't2_chizma_toplam_saqla_v1'], ['revizya_yarat', 't2_chizma_revizya_yarat_v1']]) {
      expect(shlyuz).toContain(`${amal}: '${fn}'`);
      const boshi = shlyuz.indexOf(`case '${amal}':`);
      const holat = shlyuz.slice(boshi, shlyuz.indexOf("case '", boshi + 10));
      const rpcArg = [...holat.slice(holat.indexOf('return {')).matchAll(/\bp_[a-z_]+/g)].map((x) => x[0]);
      expect([...new Set(rpcArg), 'p_actor_id'].sort()).toEqual(sqlArglari(fn));
      /* Brauzer yuborgan har kalitni shlyuz o'qiydi. */
      for (const kalit of Object.keys(yozuvlar.find((y) => y.amal === amal)!).filter((x) => x !== 'amal' && x !== 'kompaniya_id')) expect(holat).toContain(`so.${kalit}`);
    }
    const r = oxirgiTana('t2_chizma_royxat_v1');
    expect(r).toContain("'document_id', r.document_id");
    expect(r).toContain("'fayl', (select dd.original_filename");
  });

  it('server chizma turini qabul qiladi (cheklov yo‘q) va mazmun bo‘yicha shu turdagi eski hujjatni qaytaradi', () => {
    const r = oxirgiTana('t2_document_canonical_reserve_v1');
    expect(r).toContain('btrim(p_document_type)');
    /* Bitta faylli yo'l ham shu kalitda yozadi (umumiy loyiha, obyektsiz, 'chizma', revision null) -> o'sha document_id. */
    expect(r).toContain('loyiha_id is not distinct from p_loyiha_id and obyekt_id is not distinct from p_obyekt_id');
    expect(r).toContain('document_type=btrim(p_document_type) and revision is not distinct from p_revision');
    expect(r).toContain('sha256=btrim(p_client_sha256)');
    const hammasi = readdirSync(migratsiyalar).filter((x) => x.endsWith('.sql')).map((f) => readFileSync(join(migratsiyalar, f), 'utf8')).join('\n');
    expect(hammasi).not.toMatch(/check\s*\([^)]*\bdocument_type\b/i);
    expect(readFileSync(join(process.cwd(), 'src', 'admin', 'loyihachi', 'ChizmaReestri.tsx'), 'utf8')).toContain("documentType: hujjatKodi(hujjatTuri) ?? 'chizma'");
  });

  it('mavjud varaq: yangi revizya, izoh majburiy; nomdosh fayl saqlashdan oldin ogohlantiriladi', async () => {
    royxat = [varaq([{ id: 1, revizya: 0, holat: 'ruxsat', document_id: 5, fayl: 'КЖ-1_План.pdf' }])];
    qur();
    tanla('КЖ-1 План.pdf');
    expect(screen.getByText(/Shu nomdagi fayl bor: КЖ-1, rev. 0/)).toBeTruthy();
    expect(screen.getByText('mavjud varaqqa yangi revizya')).toBeTruthy();
    expect(screen.getByText('Hammasiga qoralama yaratish').closest('button')!.disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText('Nima o‘zgardi? (majburiy)'), { target: { value: 'O‘q ko‘chdi' } });
    yubor();
    await waitFor(() => expect(onTayyor).toHaveBeenCalled());
    expect(yozuvlar).toHaveLength(1);
    expect(yozuvlar[0]).toMatchObject({ amal: 'revizya_yarat', toplam_id: 9, ozgarish_izohi: 'O‘q ko‘chdi' });
  });

  it('aynan shu hujjat revizyada bor — hech narsa yozilmaydi', async () => {
    royxat = [varaq([{ id: 1, revizya: 2, holat: 'qoralama', document_id: 71, fayl: 'boshqa.pdf' }])];
    qur();
    tanla('КЖ-7.pdf');
    yubor();
    expect(await screen.findByText(/Bu fayl allaqachon yuklangan: КЖ-1, rev. 2/)).toBeTruthy();
    expect(yozuvlar).toHaveLength(0);
    expect(m.toast).not.toHaveBeenCalled();
  });

  it('bir fayl xatosi boshqasini to‘xtatmaydi; qayta urinish faqat o‘sha faylni yuboradi', async () => {
    m.hujjatYukla.mockImplementationOnce(async () => ({ ok: false, code: 'NETWORK', xato: 'Tarmoq uzildi' }));
    qur();
    tanla('КЖ-1.pdf', 'КЖ-2.pdf');
    yubor();
    expect(await screen.findByText('Tarmoq uzildi')).toBeTruthy();
    await waitFor(() => expect(onTayyor).toHaveBeenCalledTimes(1));
    expect(yozuvlar.filter((y) => y.amal === 'revizya_yarat')).toHaveLength(1);
    fireEvent.click(screen.getByText('Qayta urinish'));
    await waitFor(() => expect(onTayyor).toHaveBeenCalledTimes(2));
    expect(yozuvlar.filter((y) => y.amal === 'toplam_saqla').map((y) => y.varaq)).toEqual(['2', '1']);
    expect(screen.queryByText('Tarmoq uzildi')).toBeNull();
  });

  it('tanlovda bir varaq ikki marta yoki marka bo‘sh — yuborib bo‘lmaydi', () => {
    qur();
    tanla('КЖ-1.pdf', 'КЖ-1 v2.pdf');
    expect(screen.getAllByText('Bu varaq tanlovda ikki marta')).toHaveLength(2);
    expect(screen.getByText('Hammasiga qoralama yaratish').closest('button')!.disabled).toBe(true);
    tanla('scan.pdf');
    expect(screen.getByText('Hammasiga qoralama yaratish').closest('button')!.disabled).toBe(true);
  });

  it.each(['royxat', 'toplam_saqla', 'revizya_yarat', 'fayl'])('faqat { ok: true } javobi (%s) — soxta muvaffaqiyat yo‘q', async (qaysi) => {
    if (qaysi === 'fayl') m.hujjatYukla.mockResolvedValue({ ok: true, data: { ok: true } });
    else javoblar[qaysi] = [{ ok: true }];
    qur();
    tanla('КЖ-1.pdf');
    yubor();
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(m.toast).not.toHaveBeenCalled();
    expect(onTayyor).not.toHaveBeenCalled();
  });
});
