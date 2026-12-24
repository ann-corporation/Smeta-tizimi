// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useKontekstMenyu, type Band } from './KontekstMenyu';
import { sinovUlagichOrnat } from './tasdiq-yadro';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); window.getSelection()?.removeAllRanges(); });

function Sinov({ ochir = vi.fn(), och = vi.fn(), bosh = false, yol }: { ochir?: () => void; och?: () => void; bosh?: boolean; yol?: string }) {
  const { bog, menyu } = useKontekstMenyu();
  const bandlar = (): Band[] => (bosh ? [] : [{ nom: 'O‘chirish', xavfli: true, bos: ochir }, { nom: 'Ochish', bos: och }, { nom: 'Nusxa', bos: () => {} }]);
  return (<><button type="button">tashqi</button>
    <div data-testid="qator" tabIndex={0} {...bog(bandlar, { nom: 'Qator 1', yol })}><span>matn</span><input aria-label="maydon" /></div>{menyu}</>);
}
const qator = () => screen.getByTestId('qator');
const nomlar = () => screen.getAllByRole('menuitem').map((e) => e.textContent);
/** `false` — brauzer menyusi bostirildi. */
const ongTugma = (el: Element, o: object = {}) => fireEvent.contextMenu(el, { clientX: 40, clientY: 50, ...o });

describe('KontekstMenyu', () => {
  it('o‘ng tugma bizning menyuni ochadi; xavfli band oxirida, ajratilgan', () => {
    render(<Sinov />);
    expect(ongTugma(screen.getByText('matn'))).toBe(false);
    expect(nomlar()).toEqual(['Ochish', 'Nusxa', 'O‘chirish']);
    const ajratgich = screen.getByRole('separator');
    expect(ajratgich.nextElementSibling?.textContent).toBe('O‘chirish');
  });

  it('strelkalar yuradi, band bosilsa bajariladi va yopiladi', () => {
    const ochir = vi.fn();
    render(<Sinov ochir={ochir} />);
    ongTugma(qator());
    expect(document.activeElement?.textContent).toBe('Ochish');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(document.activeElement?.textContent).toBe('O‘chirish');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    fireEvent.click(document.activeElement!); // tugmada Enter = click
    expect(ochir).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Shift+F10 va Menu tugmasi ochadi; Esc yopadi va fokus qaytadi', () => {
    render(<Sinov />);
    qator().focus();
    fireEvent.keyDown(qator(), { key: 'F10', shiftKey: true });
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(qator());
    fireEvent.keyDown(qator(), { key: 'ContextMenu' });
    expect(screen.getByRole('menu')).toBeTruthy();
  });

  it('tashqariga bosish, aylantirish va blur yopadi', () => {
    render(<Sinov />);
    for (const yop of [() => fireEvent.pointerDown(screen.getByText('tashqi')), () => fireEvent.scroll(document), () => fireEvent.blur(window)]) {
      ongTugma(qator());
      expect(screen.getByRole('menu')).toBeTruthy();
      act(() => { yop(); });
      expect(screen.queryByRole('menu')).toBeNull();
    }
  });

  it('brauzer menyusi qoladi: maydon, belgilangan matn, Ctrl/Shift, band yo‘q', () => {
    const { rerender } = render(<Sinov />);
    expect(ongTugma(screen.getByLabelText('maydon'))).toBe(true);
    expect(ongTugma(qator(), { ctrlKey: true })).toBe(true);
    expect(ongTugma(qator(), { shiftKey: true })).toBe(true);
    window.getSelection()!.selectAllChildren(screen.getByText('matn'));
    expect(ongTugma(qator())).toBe(true);
    window.getSelection()!.removeAllRanges();
    rerender(<Sinov bosh />);
    expect(ongTugma(qator())).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('uzoq bosish ochadi; barmoq siljisa ochmaydi', () => {
    vi.useFakeTimers();
    render(<Sinov />);
    fireEvent.touchStart(qator(), { touches: [{ clientX: 10, clientY: 10 }] });
    fireEvent.touchMove(qator(), { touches: [{ clientX: 10, clientY: 60 }] });
    act(() => { vi.advanceTimersByTime(600); });
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.touchStart(qator(), { touches: [{ clientX: 10, clientY: 10 }] });
    act(() => { vi.advanceTimersByTime(600); });
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(fireEvent.touchEnd(qator())).toBe(false); // keyingi «bosildi» yutiladi
  });

  it('havolali qator: o‘rta tugma va Ctrl+bosish yangi tabda ochadi', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<Sinov yol="/admin/x?id=1" />);
    fireEvent(screen.getByText('matn'), new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }));
    fireEvent.click(screen.getByText('matn'), { ctrlKey: true });
    expect(open.mock.calls).toEqual([['/admin/x?id=1', '_blank', 'noopener'], ['/admin/x?id=1', '_blank', 'noopener']]);
  });

  it('tasdiqli band menyudan to‘g‘ridan bajarilmaydi: «yo‘q» — hech narsa, «ha» — bajariladi', async () => {
    const bos = vi.fn();
    function T() {
      const { bog, menyu } = useKontekstMenyu();
      return <><div data-testid="qator" {...bog(() => [{ nom: 'Savatga', xavfli: true, tasdiq: 'Rostdanmi?', bos }])}>x</div>{menyu}</>;
    }
    render(<T />);
    for (const ha of [false, true]) {
      const savol = vi.fn(() => ha);
      sinovUlagichOrnat({ tasdiq: savol });
      ongTugma(qator());
      await act(async () => { fireEvent.click(screen.getByRole('menuitem', { name: 'Savatga' })); });
      expect(savol).toHaveBeenCalledWith('Rostdanmi?');
      expect(bos).toHaveBeenCalledTimes(ha ? 1 : 0);
    }
    sinovUlagichOrnat(null);
  });

  /* Menyu chizilmasa o‘ng tugma «yutiladi»: brauzer menyusi ham, bizniki ham chiqmaydi (zayavka jadvalida shunday bo‘lgan). */
  it('hookni chaqirgan har komponent menyuni chizadi', () => {
    const manbalar = import.meta.glob<string>(['/src/**/*.tsx', '!/src/**/*.test.tsx'], { query: '?raw', import: 'default', eager: true });
    const chaqiruvlar = Object.entries(manbalar).flatMap(([yol, m]) => [...m.matchAll(/const \{ bog, menyu(?:: (\w+))? \} = useKontekstMenyu\(\);/g)]
      .map((x) => ({ yol, chizilgan: m.includes(`{${x[1] ?? 'menyu'}}`) })));
    expect(chaqiruvlar.length).toBeGreaterThan(5);
    expect(chaqiruvlar.filter((c) => !c.chizilgan)).toEqual([]);
  });
});
