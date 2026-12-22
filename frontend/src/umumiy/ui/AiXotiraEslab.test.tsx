import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AiXotira } from './AiXotira';

const YOZUVLAR = [
  { id: 1, doira: 'foydalanuvchi', kompaniya_id: 3, foydalanuvchi_id: 10, mazmun: 'javoblarni qisqa yoz', manba: 'qolda', muallif_ozi: true, tahrir_mumkin: true, yangilandi: '2026-12-22T09:00:00Z' },
  { id: 2, doira: 'obyekt', kompaniya_id: 3, obyekt_id: 5, obyekt_nom: 'Sinov obyekti', tur: 'ochiq_masala', mazmun: 'tom chizmasi kutilmoqda', manba: 'suhbat', muallif_ozi: false, tahrir_mumkin: true, yangilandi: '2026-12-21T09:00:00Z' },
  { id: 3, doira: 'tizim', mazmun: 'QQS alohida ko‘rsatiladi', manba: 'actor:1', tahrir_mumkin: false },
];
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function server(royxat: unknown) {
  const calls: Array<Record<string, unknown>> = [];
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body)); calls.push(b);
    if (b.amal === 'ai_xotira') return new Response(JSON.stringify(royxat));
    if (b.amal === 'xotira') return new Response(JSON.stringify({ ok: true, tizim: [], kompaniya: [{ kalit: 'smeta.a', mazmun: 'eski ekran yozuvi' }], foydalanuvchi: [] }));
    return new Response(JSON.stringify({ ok: true, id: 9 }));
  }));
  return calls;
}

describe('«Nimani eslab qoldim» ekrani', () => {
  it('funksiya yo‘q — bugungi ekran', async () => {
    server({ ok: false, code: 'FUNKSIYA_YOQ' });
    render(<AiXotira kompaniyaId={3} />);
    expect(await screen.findByText('eski ekran yozuvi')).toBeTruthy();
    expect(screen.queryByTestId('ai-xotira-eslab')).toBeNull();
  });
  it('{ ok: true } yolg‘iz — sahifa yiqilmaydi, bugungi ekran', async () => {
    server({ ok: true });
    render(<AiXotira kompaniyaId={3} />);
    expect(await screen.findByTestId('ai-xotira')).toBeTruthy();
  });
  it('manba, muallif, sana va doira ko‘rinadi; o‘chirish tasdiq bilan', async () => {
    const calls = server({ ok: true, yozuvlar: YOZUVLAR });
    render(<AiXotira kompaniyaId={3} />);
    expect(await screen.findByText('javoblarni qisqa yoz')).toBeTruthy();
    expect(screen.getByText(/Sinov obyekti/)).toBeTruthy();
    expect(screen.getByText(/2026-12-21/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /O‘chirish|Удалить|Delete/ })).toHaveLength(2); // tizim yozuvi o'chirilmaydi
    fireEvent.click(screen.getAllByRole('button', { name: /O‘chirish|Удалить|Delete/ })[0]);
    expect(calls.some((c) => c.amal === 'ai_xotira_ochir')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /O‘chirilsin|Удалить|Delete/ }));
    await waitFor(() => expect(calls.some((c) => c.amal === 'ai_xotira_ochir' && c.id === 1)).toBe(true));
  });
  it('maxfiy matn serverga yuborilmaydi; rekvizit — havola taklifi', async () => {
    const calls = server({ ok: true, yozuvlar: [] });
    render(<AiXotira kompaniyaId={3} />);
    const kirish = await screen.findByLabelText(/Yangi xotira|Новая запись памяти|New memory/);
    fireEvent.change(kirish, { target: { value: 'SMS kod 482913' } });
    fireEvent.click(screen.getByRole('button', { name: /^(Eslab qol|Запомнить|Remember)$/ }));
    expect(calls.some((c) => c.amal === 'ai_xotira_yoz')).toBe(false);
    fireEvent.change(kirish, { target: { value: 'bizning STIR 301234567' } });
    fireEvent.click(screen.getByRole('button', { name: /^(Eslab qol|Запомнить|Remember)$/ }));
    expect(await screen.findByRole('status')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Havolani eslab qol|Запомнить ссылку|Remember the link/ }));
    await waitFor(() => expect(calls.find((c) => c.amal === 'ai_xotira_yoz')).toMatchObject({ tur: 'havola', havola: { yol: '/admin/kompaniya' } }));
    expect(JSON.stringify(calls)).not.toContain('301234567');
  });
});
