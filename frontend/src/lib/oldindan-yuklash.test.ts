import { describe, expect, it, vi, beforeEach } from 'vitest';
import { oldindanReja, qobiqReja } from './oldindan-yuklash';

const m = vi.hoisted(() => ({ ol: vi.fn() }));
vi.mock('../api/t2-obyekt-paket', () => ({ obyektPaketOl: m.ol }));

describe('oldindan yuklash rejasi', () => {
  it('faqat smeta/Fakt sahifasi va manzildagi obyekt', () => {
    expect(oldindanReja({ pathname: '/q/a/fakt', search: '?obyekt=8' })).toEqual({ sahifa: 'fakt', obyektId: 8 });
    expect(oldindanReja({ pathname: '/admin/holat', search: '?obyekt=8' })).toEqual({ sahifa: 'holat', obyektId: 8 });
    expect(oldindanReja({ pathname: '/q/a/fakt', search: '' })).toBeNull();
    expect(oldindanReja({ pathname: '/q/a/moliya', search: '?obyekt=8' })).toBeNull();
    expect(oldindanReja({ pathname: '/admin/fakt', search: '?obyekt=-1' })).toBeNull();
  });
});

describe('qobiq bo‘laklari rejasi', () => {
  it('Bosh va Suhbat — suhbat bo‘lagi bilan; asbob — sahifaning o‘z yo‘li; boshqa manzil — hech narsa', () => {
    expect(qobiqReja('/q')).toEqual({ bosh: true, asbob: null });
    expect(qobiqReja('/q/bosh')).toEqual({ bosh: true, asbob: null });
    expect(qobiqReja('/q/a/holat/12')).toEqual({ bosh: false, asbob: '/admin/holat/12' });
    expect(qobiqReja('/q/tarmoq')).toEqual({ bosh: false, asbob: null });
    expect(qobiqReja('/')).toBeNull();
    expect(qobiqReja('/qoshil/abc')).toBeNull();
  });
});

describe('oldindan so‘ralgan paket', () => {
  beforeEach(() => m.ol.mockReset());
  it('rad etilgan/yiqilgan oldindan so‘rov saqlanmaydi — sahifa qayta so‘raydi', async () => {
    const { paketniOldindanOl, paketdanDaraxtHolatOl } = await import('../api/t2-paket-oqish');
    m.ol.mockResolvedValue({ ok: false, status: 403, error: 'x' });
    paketniOldindanOl(5);
    await new Promise((f) => setTimeout(f, 0));
    expect(await paketdanDaraxtHolatOl(5)).toBeNull();
    expect(m.ol).toHaveBeenCalledTimes(2);
  });
  it('uchib turgan so‘rov bo‘lishiladi (ikkinchi chaqiruv yo‘q)', async () => {
    const { paketniOldindanOl, paketdanDaraxtHolatOl } = await import('../api/t2-paket-oqish');
    let tugat!: (v: unknown) => void;
    m.ol.mockReturnValue(new Promise((f) => { tugat = f; }));
    paketniOldindanOl(6);
    const p = paketdanDaraxtHolatOl(6);
    tugat({ ok: false, status: 502, error: 'x' });
    expect(await p).toBeNull();
    expect(m.ol).toHaveBeenCalledTimes(1);
  });
});
