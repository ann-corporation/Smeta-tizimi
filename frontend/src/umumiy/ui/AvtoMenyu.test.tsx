// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ tasdiq: vi.fn(), toast: vi.fn() }));
vi.mock('./tasdiq-yadro', () => ({ tasdiqSora: m.tasdiq }));
vi.mock('./Toast', () => ({ toast: m.toast }));
import { AvtoMenyu } from './AvtoMenyu';

const h = { och: vi.fn(), ochir: vi.fn(), bekor: vi.fn(), yuklab: vi.fn(), ochiqQator: vi.fn() };
const nusxa = vi.fn(async () => {});
function Sahna() {
  return (
    <AvtoMenyu>
      <main>
        <h1>Hisobot</h1>
        <table>
          <thead><tr><th>Nom</th><th>Summa</th></tr></thead>
          <tbody>
            <tr><td>Sement</td><td>100</td></tr>
            <tr><td>Qum</td><td>200</td></tr>
            <tr className="cursor-pointer" onClick={() => h.ochiqQator()}><td>G‘isht</td><td>300</td></tr>
          </tbody>
        </table>
        <ul>
          <li>Ish 1
            <button type="button" onClick={() => h.och()}>Ochish</button>
            <button type="button" onClick={() => h.ochir()}>O‘chirish</button>
            <button type="button" data-sorovli="" onClick={() => h.bekor()}>Bekor qilish</button>
            <button type="button" disabled>Tasdiqlash</button>
            <button type="button" hidden>Yashirin</button>
          </li>
          <li>Ish 2</li>
        </ul>
        <button type="button" onClick={() => h.yuklab()}>XLSX eksport</button>
        <input aria-label="maydon" />
      </main>
    </AvtoMenyu>
  );
}
const menyu = () => screen.getByRole('menu');
const bandlar = () => within(menyu()).getAllByRole('menuitem').map((b) => b.textContent);
const bos = (nom: string) => fireEvent.click(within(menyu()).getByRole('menuitem', { name: nom }));
const qator = (matn: string) => screen.getByText(matn, { selector: 'td, li' }).closest('tr, li') as HTMLElement;
const belgilansin = () => act(() => new Promise<void>((r) => setTimeout(r, 90)));

beforeEach(() => {
  Object.values(h).forEach((f) => f.mockReset()); m.tasdiq.mockReset(); nusxa.mockClear();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: nusxa } });
});
afterEach(cleanup);

describe('AvtoMenyu: ulanmagan joylarda o‘ng tugma', () => {
  it('faqat o‘qiladigan qator: qiymat va qator nusxasi, eksport tugmasi', () => {
    render(<Sahna />);
    fireEvent.contextMenu(screen.getByText('100'));
    expect(bandlar()).toEqual(['Qiymatni nusxalash', 'Qatorni nusxalash', 'XLSX eksport']);
    bos('Qatorni nusxalash'); expect(nusxa).toHaveBeenCalledWith('Sement\t100');
    fireEvent.contextMenu(screen.getByText('100')); bos('XLSX eksport'); expect(h.yuklab).toHaveBeenCalledTimes(1);
  });
  it('qator tugmalari o‘sha handlerni chaqiradi; o‘chiq va yashirin tugma menyuda yo‘q', () => {
    render(<Sahna />);
    fireEvent.contextMenu(qator('Ish 2'));
    expect(bandlar()).not.toContain('Ochish');
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.contextMenu(screen.getAllByRole('listitem')[0]);
    expect(bandlar()).not.toContain('Tasdiqlash'); expect(bandlar()).not.toContain('Yashirin');
    bos('Ochish'); expect(h.och).toHaveBeenCalledTimes(1);
  });
  it('xavfli amal: o‘zi so‘ramaydigan tugmada menyu avval so‘raydi, so‘raydiganida ikki marta so‘ramaydi', async () => {
    render(<Sahna />);
    const li = screen.getAllByRole('listitem')[0];
    m.tasdiq.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    fireEvent.contextMenu(li); bos('O‘chirish'); await waitFor(() => expect(m.tasdiq).toHaveBeenCalledTimes(1)); expect(h.ochir).not.toHaveBeenCalled();
    fireEvent.contextMenu(li); bos('O‘chirish'); await waitFor(() => expect(h.ochir).toHaveBeenCalledTimes(1));
    fireEvent.contextMenu(li); bos('Bekor qilish'); expect(h.bekor).toHaveBeenCalledTimes(1); expect(m.tasdiq).toHaveBeenCalledTimes(2);
  });
  it('bo‘sh joy: sahifa amallari (brauzer menyusi emas); maydonda brauzer menyusi qoladi', () => {
    render(<Sahna />);
    expect(fireEvent.contextMenu(screen.getByRole('heading'))).toBe(false);
    expect(bandlar()).toEqual(['Nusxalash', 'XLSX eksport', 'Orqaga', 'Sahifani yangilash', 'Yangi tabda ochish', 'Havolani nusxalash']);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(fireEvent.contextMenu(screen.getByLabelText('maydon'))).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
  });
  it('telefon: butun sahifa touchstart hodisasini to‘xtatmaydi', () => {
    render(<Sahna />);
    const tinglovchi = vi.fn(); document.addEventListener('touchstart', tinglovchi);
    fireEvent.touchStart(screen.getByRole('heading'), { touches: [{ clientX: 1, clientY: 1 }] });
    document.removeEventListener('touchstart', tinglovchi);
    expect(tinglovchi).toHaveBeenCalledTimes(1);
  });
  it('kontent o‘zi siljisa menyu yopilmaydi, foydalanuvchi aylantirsa yopiladi', async () => {
    render(<Sahna />);
    fireEvent.contextMenu(screen.getByText('100'));
    await act(async () => { document.body.appendChild(document.createElement('div')); });
    fireEvent.scroll(document); expect(screen.queryByRole('menu')).toBeTruthy();
    fireEvent.wheel(document.body); expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('Klaviatura', () => {
  it('har guruhda bitta Tab to‘xtashi; ↑/↓/Home/End yuradi', async () => {
    render(<Sahna />); await belgilansin();
    const [a, b, c] = ['Sement', 'Qum', 'G‘isht'].map(qator);
    expect([a, b, c].map((q) => q.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
    a.focus(); fireEvent.keyDown(a, { key: 'ArrowDown' }); expect(document.activeElement).toBe(b); expect(b.getAttribute('tabindex')).toBe('0'); expect(a.getAttribute('tabindex')).toBe('-1');
    fireEvent.keyDown(b, { key: 'End' }); expect(document.activeElement).toBe(c);
    fireEvent.keyDown(c, { key: 'Home' }); expect(document.activeElement).toBe(a);
    expect(screen.getByText('Nom').closest('tr')!.hasAttribute('tabindex')).toBe(false);
  });
  it('Shift+F10 va Menu tugmasi fokuslanadigan narsasi yo‘q qatorda ham ochadi; Esc fokusni qaytaradi', async () => {
    render(<Sahna />); await belgilansin();
    const a = qator('Sement'); a.focus();
    fireEvent.keyDown(a, { key: 'F10', shiftKey: true });
    expect(bandlar()).toContain('Qatorni nusxalash');
    expect(menyu().contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' }); expect(document.activeElement).toBe(a);
    fireEvent.keyDown(a, { key: 'ContextMenu' }); expect(screen.getByRole('menu')).toBeTruthy();
  });
  it('Enter: bosiladigan qator o‘zi, aks holda «Ochish» tugmasi', async () => {
    render(<Sahna />); await belgilansin();
    const c = qator('G‘isht'); c.focus(); fireEvent.keyDown(c, { key: 'Enter' }); expect(h.ochiqQator).toHaveBeenCalledTimes(1);
    const li = screen.getAllByRole('listitem')[0]; li.focus(); fireEvent.keyDown(li, { key: 'Enter' }); expect(h.och).toHaveBeenCalledTimes(1);
  });
});

describe('AvtoMenyu: portaldagi oyna', () => {
  it('oyna ichidagi qatorda ham amallar va nusxa bor', () => {
    render(<AvtoMenyu>{createPortal(<div role="dialog"><ul><li>Fayl 1<button type="button" onClick={() => h.och()}>Ochish</button></li></ul></div>, document.body)}</AvtoMenyu>);
    fireEvent.contextMenu(screen.getByText('Fayl 1', { selector: 'li' }));
    expect(bandlar()).toContain('Ochish');
    bos('Ochish');
    expect(h.och).toHaveBeenCalledTimes(1);
  });
});