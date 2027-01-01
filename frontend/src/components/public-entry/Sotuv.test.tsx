import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { PublicEntry } from './PublicEntry';
import { RozilikQatori } from '../../kirish/RozilikQatori';
import { tilQoy } from '../../i18n/til';

vi.mock('./AppDownloads', () => ({ AppDownloads: () => null }));
vi.mock('./DesktopDownload', () => ({ DesktopDownload: () => null }));

beforeEach(() => { tilQoy('uz'); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); tilQoy('uz'); });

describe('Landing: sotuv hero, kimlar uchun, pastki qism', () => {
  it('3 foyda, «kimlar uchun» bloki va CTA tugmalari', () => {
    render(<PublicEntry onChooseAuth={vi.fn()}><span>Form</span></PublicEntry>);
    const foyda = within(screen.getByTestId('entry-benefits')).getAllByRole('listitem');
    expect(foyda).toHaveLength(3);
    expect(foyda[0].textContent).toContain('Smeta importi');
    expect(foyda[1].textContent).toContain('Hajmni yozing, F-2 hisoblanadi');
    expect(foyda[2].textContent).toContain('bitta suhbatda');
    expect(within(screen.getByTestId('entry-audience')).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getAllByRole('button').some((b) => /Hisob ochish/.test(b.textContent ?? ''))).toBe(true);
  });
  it('pastki qism: aloqa, oferta/shartlar/maxfiylik/narx havolalari va Demo so\'rash (Telegram, shaxsiy ma\'lumot yig\'ilmaydi)', () => {
    render(<PublicEntry onChooseAuth={vi.fn()}><span>Form</span></PublicEntry>);
    const docs = within(screen.getByTestId('entry-footer-docs'));
    expect(docs.getByRole('link', { name: 'Oferta' }).getAttribute('href')).toBe('/oferta');
    expect(docs.getByRole('link', { name: 'Foydalanish shartlari' }).getAttribute('href')).toBe('/shartlar');
    expect(docs.getByRole('link', { name: 'Maxfiylik siyosati' }).getAttribute('href')).toBe('/maxfiylik');
    expect(docs.getByRole('link', { name: 'Narxlar' }).getAttribute('href')).toBe('/narx');
    const kontakt = within(screen.getByTestId('entry-footer-contacts'));
    expect(kontakt.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['tel:+998505012566', 'https://t.me/qurai_uz', 'mailto:support@qurai.uz']);
    expect(screen.getByTestId('entry-demo').getAttribute('href')).toMatch(/^https:\/\/t\.me\/qurai_uz\?text=/);
    expect(document.querySelector('footer form, footer input, footer textarea')).toBeNull();
  });
  it('rus tilida: ru foyda matni va /ru havolalari', () => {
    tilQoy('ru');
    render(<PublicEntry onChooseAuth={vi.fn()}><span>Form</span></PublicEntry>);
    expect(screen.getByTestId('entry-benefits').textContent).toContain('Импорт сметы — за минуты');
    expect(within(screen.getByTestId('entry-footer-docs')).getByRole('link', { name: 'Оферта' }).getAttribute('href')).toBe('/ru/oferta');
  });
});

describe('Ro\'yxatdan o\'tish: rozilik qatori', () => {
  it('uz: Oferta va Maxfiylik siyosati havolalari', () => {
    render(<RozilikQatori />);
    const p = screen.getByTestId('rozilik-qatori');
    expect(p.textContent).toBe("Ro'yxatdan o'tib, Oferta va Maxfiylik siyosatiga rozilik bildirasiz.");
    const a = within(p).getAllByRole('link');
    expect(a.map((x) => x.getAttribute('href'))).toEqual(['/oferta', '/maxfiylik']);
  });
  it('ru: tarjima va /ru/oferta', () => {
    tilQoy('ru');
    render(<RozilikQatori />);
    const p = screen.getByTestId('rozilik-qatori');
    expect(p.textContent).toContain('Оферта');
    expect(within(p).getAllByRole('link')[0].getAttribute('href')).toBe('/ru/oferta');
  });
});
