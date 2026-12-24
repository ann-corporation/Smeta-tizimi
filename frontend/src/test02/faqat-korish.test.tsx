import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoyihasizObyektlar } from '../components/pto-workspace/LoyihasizObyektlar';
import { HrXodimlar } from '../admin/hr/HrXodimlar';
import { Yozadi } from '../umumiy/ui/FaqatKorish';
import type { HrXodimlarJavob } from '../api/t2-hr';
import { ProjectNavigator } from '../components/pto-workspace/ProjectNavigator';
import type { T2Obyekt } from '../api/supabase';

/** Faqat ko‘rish huquqi bilan yozish boshqaruvlari umuman chizilmaydi; yozish huquqi bilan avvalgidek. */
let permissions: string[] = [];
const line = { loyihalar: [{ id: 1, nom: 'P' }], shartnomalar: [{ id: 100, loyiha_id: 1, raqam: '1', nom: 'Asosiy', obyektlar: [10], tomonlar: [] }], obyektlar: [{ id: 10, nom: 'Blok B', loyiha_id: 1 }] };
vi.mock('../components/pto-workspace/useLineage', () => ({ useCompanyLineage: () => ({ data: line, isPending: false, error: null, refetch: vi.fn() }) }));
vi.mock('../components/pto-workspace/useOstatkaPaketlari', () => ({ useOstatkaPaketlari: () => new Map() }));
vi.mock('../components/pto-workspace/useObjectFinancials', () => ({ useObjectFinancials: () => ({ loading: false, failed: false, retry: vi.fn(), state: () => 'loading', sum: () => ({ smeta: {}, fakt: {}, f2: {}, ostatka: {}, legacy: 0 }) }) }));
vi.mock('../api/t2-rahbar-panel', () => ({ useRahbarPanel: () => ({ data: undefined }) }));
vi.mock('../umumiy/kontekst/KompaniyaKontekst', () => ({
  useKompaniya: () => ({ superadmin: false, joriy: { id: 17, nom: 'Sinov', rol: 'kuzatuvchi', permissions } }),
}));

afterEach(() => cleanup());

const loyihasiz = () => render(<MemoryRouter><LoyihasizObyektlar companyId={17} obyektlar={[{ id: 5, nom: 'Blok A' }]} loyihalar={[{ id: 1, nom: 'P' }]} /></MemoryRouter>);

const xodim = { kadr_id: 3, ism: 'Sinov Xodim', lavozim: 'Usta', hr_bor: true, rol: 'ishchi', grafik: 5, baza_turi: 'oylik', baza_summa: null, sxema_id: null, obyektlar: [], versiya: 1 };
const hr = { xodimlar: [xodim], sxemalar: [], obyektlar: [], sozlama: null, maosh_yopiq: true, pii_yopiq: true } as unknown as HrXodimlarJavob;

describe('faqat ko‘rish', () => {
  it('loyihasiz obyekt ko‘rinadi, biriktirish boshqaruvi yo‘q', () => {
    permissions = ['project.read'];
    loyihasiz();
    expect(screen.getByText('Blok A')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Loyihaga biriktirish/ })).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('project.write bilan biriktirish avvalgidek', () => {
    permissions = ['project.read', 'project.write'];
    loyihasiz();
    expect(screen.getByRole('button', { name: /Loyihaga biriktirish/ })).toBeTruthy();
  });

  it('HR: hr.read — xodim ko‘rinadi, qo‘shish va tahrirlash yo‘q', () => {
    permissions = ['hr.read'];
    render(<HrXodimlar kid={17} d={hr} qayta={async () => {}} />);
    expect(screen.getByText('Sinov Xodim')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Xodim qo‘shish/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tahrirlash' })).toBeNull();
    expect(screen.getByTestId('faqat-korish')).toBeTruthy();
  });

  it('HR: hr.write bilan tugmalar avvalgidek', () => {
    permissions = ['hr.read', 'hr.write'];
    render(<HrXodimlar kid={17} d={hr} qayta={async () => {}} />);
    expect(screen.getByRole('button', { name: /Xodim qo‘shish/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tahrirlash' })).toBeTruthy();
    expect(screen.queryByTestId('faqat-korish')).toBeNull();
  });

  const kartalar = () => render(<MemoryRouter initialEntries={['/admin/obyektlar?loyiha=1&shartnoma=100']}><ProjectNavigator companyId={17} objects={[{ id: 10, nom: 'Blok B', loyiha_id: 1 } as T2Obyekt]} onOpen={vi.fn()} onEdit={vi.fn()} onArchive={vi.fn()} onShare={vi.fn()} /></MemoryRouter>);
  const yozuvTugmalari = () => [screen.queryByRole('link', { name: /Smeta yuklash/ }), screen.queryByRole('button', { name: 'Obyektni tahrirlash: Blok B' }), screen.queryByRole('button', { name: 'Obyektni arxivlash: Blok B' })];

  it('obyekt kartasi: faqat o‘qish huquqida ochish qoladi, yozish tugmalari yo‘q', () => {
    permissions = ['object.read', 'smeta.read'];
    kartalar();
    expect(screen.getByRole('button', { name: 'Smetani ochish' })).toBeTruthy();
    expect(yozuvTugmalari()).toEqual([null, null, null]);
    expect(screen.queryByRole('button', { name: 'Ulashish: Blok B' })).toBeNull();
  });

  it('obyekt kartasi: yozish huquqlari bilan yuklash, tahrirlash va korzinka joyida', () => {
    permissions = ['object.read', 'smeta.write', 'object.write', 'document.write'];
    kartalar();
    expect(yozuvTugmalari().map((x) => !!x)).toEqual([true, true, true]);
  });

  it('Yozadi: huquq bo‘lmasa ichidagi tugma chizilmaydi', () => {
    permissions = ['document.read'];
    render(<Yozadi kod="document.write"><button type="button">Saqlash</button></Yozadi>);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
