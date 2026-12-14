import { afterEach, describe, expect, it, vi } from 'vitest';
import { PushMarkaz, YOPISH_KECHIKISH_MS, type UlanishYarat } from './pushMarkaz';
import type { WsKlient, WsServer } from '../../../workers/suhbat/src/kontrakt';

function yasa() {
  const holat = { f: (_: WsServer) => {}, h: (_: boolean) => {}, ulan: 0, yop: 0, qayta: 0, yuborilgan: [] as WsKlient[], ochiq: false };
  const yarat: UlanishYarat = (f, h) => {
    holat.f = f; holat.h = h;
    return { ulan: () => { holat.ulan++; }, yop: () => { holat.yop++; }, qaytaUlan: () => { holat.qayta++; }, yubor: (x) => { if (!holat.ochiq) return false; holat.yuborilgan.push(x); return true; } };
  };
  return { holat, m: new PushMarkaz(yarat) };
}
const element = (suhbat: string, oqilmagan: number) => ({ t: 'royxat' as const, element: { suhbat, turi: 'dm' as const, nom: null, kompaniya_id: null, hamroh: 2, oxirgi_seq: 1, oxirgi_vaqt: 1, oxirgi_muallif: 2, oxirgi_korinish: 'x', oqilgan: 0, oqilmagan } });

afterEach(() => { vi.useRealTimers(); });

describe('PushMarkaz', () => {
  it('bitta ulanish: ko\'p abunachi bitta socket ochadi, oxirgisi ketgach kechikib yopiladi', () => {
    vi.useFakeTimers();
    const { holat, m } = yasa();
    const a = m.abuna(); const b = m.abuna();
    expect(holat.ulan).toBe(1);
    a(); expect(holat.yop).toBe(0);
    b(); expect(holat.yop).toBe(0);
    vi.advanceTimersByTime(YOPISH_KECHIKISH_MS + 1);
    expect(holat.yop).toBe(1);
  });

  it('sahifa almashishda (tez qayta abuna) ulanish uzilmaydi', () => {
    vi.useFakeTimers();
    const { holat, m } = yasa();
    m.abuna()();
    vi.advanceTimersByTime(1000);
    m.abuna();
    vi.advanceTimersByTime(YOPISH_KECHIKISH_MS * 2);
    expect(holat.yop).toBe(0);
    expect(holat.ulan).toBe(1);
  });

  it('o\'qilmaganlar: salom{oq} + royxat freymlari yig\'indisi (HTTP yo\'q)', () => {
    const { holat, m } = yasa();
    m.abuna();
    holat.f({ t: 'salom', v: 1, u: 1, oq: { 'dm-1-2': 2, 'dm-1-3': 1 } });
    expect(m.snap().oqilmagan).toBe(3);
    holat.f(element('dm-1-2', 0));
    expect(m.snap().oqilmagan).toBe(1);
    holat.f(element('dm-1-4', 5));
    expect(m.snap().oqilmagan).toBe(6);
    holat.f({ t: 'salom', v: 1, u: 1 });
    expect(m.snap().oqilmagan).toBe(0);
  });

  it('signal faqat o\'z turiga yetadi; kompaniya va versiya uzatiladi', () => {
    const { holat, m } = yasa();
    m.abuna();
    const balans = vi.fn(); const versiya = vi.fn();
    m.signalTingla('balans', balans); m.signalTingla('versiya', versiya);
    holat.f({ t: 'signal', k: 'balans', kompaniya_id: 7 });
    holat.f({ t: 'signal', k: 'bildirish' });
    holat.f({ t: 'signal', k: 'versiya', v: 'abc' });
    expect(balans).toHaveBeenCalledTimes(1);
    expect(balans).toHaveBeenCalledWith(7, undefined);
    expect(versiya).toHaveBeenCalledWith(null, 'abc');
  });

  it('qayta ulanish tinglovchisi faqat uzilib QAYTA ulanganda chaqiriladi (birinchi ulanishda emas)', () => {
    const { holat, m } = yasa();
    m.abuna();
    const qayta = vi.fn();
    m.qaytaTingla(qayta);
    holat.h(true); expect(qayta).not.toHaveBeenCalled();
    holat.h(false); expect(m.snap().ochiq).toBe(false);
    holat.h(true); expect(qayta).toHaveBeenCalledTimes(1);
    expect(m.snap().ochiq).toBe(true);
  });

  it('yubor: ulanish ochiq bo\'lmasa false (HTTP zaxira), ochiqda true', () => {
    const { holat, m } = yasa();
    m.abuna();
    const f: WsKlient = { t: 'oqildi', suhbat: 'dm-1-2', seq: 1 };
    expect(m.yubor(f)).toBe(false);
    holat.ochiq = true;
    expect(m.yubor(f)).toBe(true);
  });
});