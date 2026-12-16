import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { LiveTour } from './LiveTour';
import { PartyNetwork } from './PartyNetwork';
import { FLOW, tourScenes } from './tour-scenes';
import { tourImage } from './tour-media';
import type { EntryCopy } from '../product-scope';

const uz = (s: EntryCopy) => s[0];
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('Jonli sayohat (hero)', () => {
  it('har sahna haqiqiy lokal lavhaga ishora qiladi (AVIF + WebP, o‘lchami bilan)', () => {
    expect(tourScenes.length).toBeGreaterThan(0);
    for (const s of tourScenes) {
      const img = tourImage(s.image, { w: 16, h: 10 });
      expect(img, s.image).not.toBeNull();
      // Small 640w for phones plus at least one ≥ 960w source; crops of a 2560-px capture stay below 2560.
      expect(img!.avif).toMatch(/640w, .+ (9[6-9]\d|1\d{3})w/);
      expect(img!.webp).toMatch(/640w, .+ (9[6-9]\d|1\d{3})w/);
      expect(img!.width).toBeGreaterThanOrEqual(960);
      expect(img!.height).toBe(Math.round(img!.width * 10 / 16));
      if (s.mobile) expect(tourImage(s.mobile, { w: 390, h: 520 }), s.mobile).not.toBeNull();
    }
  });
  it('birinchi lavha darhol (eager, yuqori ustuvorlik) yuklanadi, keyingilari esa hali DOMda yo‘q', () => {
    render(<LiveTour local={uz} />);
    const imgs = screen.getAllByRole('img', { hidden: true }).filter(i => i.tagName === 'IMG');
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute('loading')).toBe('eager');
    expect(imgs[0].getAttribute('fetchpriority')).toBe('high');
    expect(imgs[0].getAttribute('alt')).toBe(tourScenes[0].alt[0]);
    expect(screen.getByText(tourScenes[0].caption[0])).toBeTruthy();
  });
  it('zanjir tasmasi 5 bosqich; bosqich bosilganda shu sahnaga o‘tadi va aria-current yangilanadi', () => {
    render(<LiveTour local={uz} />);
    const flow = screen.getByRole('list', { name: 'Smetadan tomonlargacha zanjir' });
    const buttons = [...flow.querySelectorAll<HTMLElement>('.entry-tour-step')];
    expect(buttons.map(b => b.textContent)).toEqual(FLOW.map(f => f.label[0]));
    // Sahnasi hali yo'q bosqich o'lik tugma emas — tushuntiruvchi bo'limga havola.
    for (const f of FLOW.filter(x => !tourScenes.some(s => s.step === x.id))) {
      expect(within(flow).getByRole('link', { name: f.label[0] }).getAttribute('href')).toBe(f.href);
    }
    expect(buttons[0].getAttribute('aria-current')).toBe('step');
    const last = [...tourScenes].reverse().find(s => s.step !== tourScenes[0].step);
    if (!last) return;
    const k = FLOW.findIndex(f => f.id === last.step);
    fireEvent.click(buttons[k]);
    expect(buttons[k].getAttribute('aria-current')).toBe('step');
    const first = tourScenes.find(s => s.step === last.step)!;
    expect(screen.getByText(first.caption[0])).toBeTruthy();
  });
  it('to‘xtatish tugmasi bor (WCAG 2.2.2) va holatini almashtiradi', () => {
    render(<LiveTour local={uz} />);
    const b = screen.getByRole('button', { name: 'Sayohatni to‘xtatish' });
    fireEvent.click(b);
    expect(screen.getByRole('button', { name: 'Sayohatni davom ettirish' }).getAttribute('aria-pressed')).toBe('true');
  });
  it('prefers-reduced-motion: avtomatik o‘ynamaydi, pauza tugmasi ham kerak emas', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
    const { container } = render(<LiveTour local={uz} />);
    expect(container.querySelector('.entry-tour')?.getAttribute('data-playing')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Sayohatni to‘xtatish' })).toBeNull();
  });
});

describe('Tomonlar tarmog‘i', () => {
  it('bitta tavsiflangan rasm sifatida o‘qiladi va 10 tomonni ko‘rsatadi', () => {
    render(<PartyNetwork local={uz} />);
    const svg = screen.getByRole('img', { name: /Tomonlar tarmog‘i/ });
    for (const name of ['Buyurtmachi', 'Texnadzor', 'Loyihachi', 'Laboratoriya', 'Yetkazuvchi', 'Subpudratchi', 'Bank', 'Sug‘urta', 'Inspeksiya', 'Ekspertiza']) {
      expect(within(svg).getByText(name)).toBeTruthy();
    }
    expect(within(svg).getByText('Bosh pudratchi')).toBeTruthy();
  });
});
