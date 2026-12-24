// @vitest-environment jsdom
/** OSM qatlami haqiqiy Leaflet bilan: ishoralar yoqilgan, tugmalar zoomni o'zgartiradi, chegara ko'rinadi. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import L from 'leaflet';

vi.mock('../../lib/logistika/xarita', async (asl) => ({ ...(await asl<typeof import('../../lib/logistika/xarita')>()), xaritaBloklangan: async () => false }));

import OsmXarita from './OsmXarita';

const xaritalar: L.Map[] = [];
L.Map.addInitHook(function (this: L.Map) { xaritalar.push(this); });
afterEach(() => { cleanup(); xaritalar.length = 0; });

const ol = (zoom: number) => render(<OsmXarita markaz={{ lat: 40, lng: 65 }} zoom={zoom} yorliq="Sinov xaritasi" />);

describe('OSM xaritasi', () => {
  it('g‘ildirak, ikki barmoq, ikki marta bosish, surish va klaviatura yoqilgan; atribut OpenStreetMap', () => {
    ol(10);
    const m = xaritalar[0];
    for (const k of ['scrollWheelZoom', 'touchZoom', 'doubleClickZoom', 'dragging', 'keyboard'] as const) expect(m.options[k], k).toBeTruthy();
    expect(screen.getByRole('application', { name: 'Sinov xaritasi' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '© OpenStreetMap' })).toBeTruthy();
  });
  it('+ va − zoomni o‘zgartiradi', () => {
    ol(10);
    fireEvent.click(screen.getByRole('button', { name: 'Yaqinlashtirish' }));
    expect(xaritalar[0].getZoom()).toBe(11);
    fireEvent.click(screen.getByRole('button', { name: 'Uzoqlashtirish' }));
    expect(xaritalar[0].getZoom()).toBe(10);
  });
  it('eng katta zoomda + o‘chiq deb belgilanadi', () => {
    ol(18);
    const plus = screen.getByRole('button', { name: 'Yaqinlashtirish' });
    fireEvent.click(plus);
    expect(xaritalar[0].getZoom()).toBe(19);
    expect(plus.getAttribute('aria-disabled')).toBe('true');
  });
});
