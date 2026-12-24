// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { yolMasofaMatni } from '../../lib/logistika/masofa';
import XaritaTugmalar from './XaritaTugmalar';

afterEach(cleanup);
const ol = (surilgan: boolean, hammasi: boolean) => render(<XaritaTugmalar quti={{ current: null }} surilgan={surilgan} hammasi={hammasi} onZoom={() => undefined} onQaytar={() => undefined} />);
const qaytish = () => screen.queryByRole('button', { name: 'Yo‘l va joylarni to‘liq ko‘rsatish' });

describe('xarita tugmalari', () => {
  it('yo‘l yo‘q bo‘lsa «yo‘lga qaytish» ko‘rinmaydi', () => { ol(true, false); expect(qaytish()).toBeNull(); });
  it('yo‘l bor va surilgan bo‘lsa — nomi va izohi bilan', () => { ol(true, true); expect(qaytish()?.getAttribute('title')).toBe('Yo‘l va joylarni to‘liq ko‘rsatish'); });
});

describe('yo‘l masofasi', () => {
  it('faqat taxmin ekani ma’lum bo‘lsa «taxminan» yoziladi; noma’lum masofa yozilmaydi', () => {
    expect(yolMasofaMatni(120, true)).toBe('taxminan 120 km');
    expect(yolMasofaMatni(120, false)).toBe('120 km');
    expect(yolMasofaMatni(120, undefined)).toBe('120 km');
    expect(yolMasofaMatni(null, true)).toBeNull();
  });
});
