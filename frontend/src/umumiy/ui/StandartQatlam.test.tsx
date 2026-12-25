// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AvtoMenyu } from './AvtoMenyu';
import { StandartQatlam, tooltipQoy } from './StandartQatlam';
import { DataTable, type Column } from './tizim';

type Q = { id: number; nom: string };
const ustun: Column<Q>[] = [{ key: 'nom', header: 'Nomi', value: (q) => q.nom }];
const qatorlar: Q[] = [{ id: 1, nom: 'Sement' }, { id: 2, nom: 'Armatura' }];
const ochir = vi.fn();
const ochildi = vi.fn();

function Sahna() {
  return (
    <MemoryRouter initialEntries={['/q/bosh']}>
      <StandartQatlam />
      <AvtoMenyu>
        <main>
          <h1>Bosh</h1>
          <DataTable label="J" columns={ustun} rows={qatorlar} rowKey={(q) => q.id} onRowClick={ochildi}
            rowMenu={(q) => [{ nom: 'O‘chirish', xavfli: true, bos: () => ochir(q.id) }]} />
          <div role="row">
            <span>Nom<button type="button">Filtr</button></span><span>Birlik<button type="button">Filtr</button><button type="button">Filtr</button><button type="button">Filtr</button></span>
          </div>
          <input aria-label="maydon" />
          <p>oddiy matn</p>
        </main>
      </AvtoMenyu>
    </MemoryRouter>
  );
}
const nomlar = () => within(screen.getByRole('menu')).getAllByRole('menuitem').map((b) => b.textContent);
const yop = () => fireEvent.keyDown(document, { key: 'Escape' });
const hodisa = vi.fn();

beforeEach(() => { window.history.pushState({}, '', '/q/bosh'); ochir.mockReset(); ochildi.mockReset(); hodisa.mockReset(); });
afterEach(() => { cleanup(); window.getSelection()?.removeAllRanges(); });

describe('Standart qatlam: o‘ng tugma hamma joyda foydali', () => {
  it('qator menyusi: sahifaning amali + Ochish, nusxa, AI; xavfli oxirida', () => {
    render(<Sahna />);
    fireEvent.contextMenu(screen.getByText('Sement'));
    expect(nomlar()).toEqual(['Ochish', 'Matnni nusxalash', 'AI dan so‘rash', 'O‘chirish']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ochish' }));
    expect(ochildi).toHaveBeenCalledOnce();
  });
  it('AI dan so‘rash panelni tayyor matn bilan ochadi, lekin yubormaydi', () => {
    render(<Sahna />);
    window.addEventListener('ai:ochish', hodisa);
    fireEvent.contextMenu(screen.getByText('Sement'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'AI dan so‘rash' }));
    window.removeEventListener('ai:ochish', hodisa);
    const { detail } = hodisa.mock.calls[0][0] as CustomEvent;
    expect(detail.qoralama).toContain('«Sement»');
    expect(detail.savol).toBeUndefined();
  });
  it('bo‘sh joy: orqaga, yangilash, havola, qidiruv, AI, kamchilik, yorliqlar', () => {
    render(<Sahna />);
    fireEvent.contextMenu(screen.getByRole('heading'));
    for (const n of ['Orqaga', 'Sahifani yangilash', 'Havolani nusxalash', 'Qidirish (Ctrl+K)', 'AI dan so‘rash', 'Kamchilik ayting', 'Klaviatura yorliqlari (?)']) expect(nomlar()).toContain(n);
    window.addEventListener('kamchilik:ochish', hodisa);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Kamchilik ayting' }));
    window.removeEventListener('kamchilik:ochish', hodisa);
    expect(hodisa).toHaveBeenCalledOnce();
  });
  it('maydon, belgilangan matn va Shift — brauzerning o‘z menyusi', () => {
    render(<Sahna />);
    expect(fireEvent.contextMenu(screen.getByLabelText('maydon'))).toBe(true);
    expect(fireEvent.contextMenu(screen.getByText('Sement'), { shiftKey: true })).toBe(true);
    window.getSelection()!.selectAllChildren(screen.getByText('oddiy matn'));
    expect(fireEvent.contextMenu(screen.getByText('oddiy matn'))).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('klaviatura: Shift+F10 ochadi, strelka yuradi, Esc yopadi', () => {
    render(<Sahna />);
    const qator = screen.getByText('Sement').closest('tr')!;
    qator.focus();
    fireEvent.keyDown(qator, { key: 'F10', shiftKey: true });
    expect(document.activeElement?.textContent).toBe('Ochish');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toBe('Matnni nusxalash');
    yop();
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('sarlavha qatorida faqat bosilgan ustunning amali (takroriy «Filtr (2)…» yo‘q)', () => {
    render(<Sahna />);
    fireEvent.contextMenu(screen.getByText('Birlik'));
    expect(nomlar().filter((n) => n?.startsWith('Filtr'))).toEqual(['Filtr']);
  });
  it('qobiqdan tashqaridagi bo‘sh joy (body) ham sahifa menyusi', () => {
    render(<Sahna />);
    let oddiy = true;
    act(() => { oddiy = fireEvent.contextMenu(document.body); });
    expect(oddiy).toBe(false);
    expect(nomlar()).toContain('Sahifani yangilash');
  });
  it('internet uzilsa ogohlantirish chiqadi va qaytganda yo‘qoladi', () => {
    render(<Sahna />);
    expect(screen.queryByTestId('internet-yoq')).toBeNull();
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByTestId('internet-yoq')).toBeTruthy();
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.queryByTestId('internet-yoq')).toBeNull();
  });
  it('faqat belgili tugmaga tooltip; matnli tugmaga tegilmaydi', () => {
    const { container } = render(<><button type="button" aria-label="Yopish"><svg /></button><button type="button" aria-label="Boshqa">Matn</button></>);
    const [a, b] = Array.from(container.querySelectorAll('button'));
    tooltipQoy(a.firstChild); tooltipQoy(b);
    expect(a.title).toBe('Yopish');
    expect(b.title).toBe('');
  });
});

describe('DataTable saralash', () => {
  it('sarlavha: o‘sish, kamayish, asl tartib', () => {
    render(<DataTable label="S" columns={ustun} rows={qatorlar} rowKey={(q) => q.id} />);
    const tartib = () => screen.getAllByRole('cell').map((c) => c.textContent);
    const b = screen.getByRole('button', { name: 'Nomi' });
    fireEvent.click(b); expect(tartib()).toEqual(['Armatura', 'Sement']);
    fireEvent.click(b); expect(tartib()).toEqual(['Sement', 'Armatura']);
    fireEvent.click(b); expect(tartib()).toEqual(['Sement', 'Armatura']);
    expect(screen.getByRole('columnheader').getAttribute('aria-sort')).toBeNull();
  });
});
