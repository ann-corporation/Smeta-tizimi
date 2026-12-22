/**
 * Server chegarasi: sahifa holatidan kelgan YANGI maydonlar (filtr, holat belgilari, sahifa ko'rsatkichi) modelga
 * faqat foydalanuvchi ko'ra oladigan darajada kiradi (AI-SAHIFA-ULASH-20261222).
 */
import { describe, expect, it } from 'vitest';
import { sahifaHolati, umumiyKontekst, type SahifaKontekst } from '../../../src/lib/jarvis/sahifa-kontekst';
import type { RpcNatija } from '../agent-rpc';
import { sahifaKontekstBloki, sahifaKontekstRuxsat } from './sahifa-kontekst';

const men = (permissions = ['smeta.read', 'f2.read'], kompaniya = 17): RpcNatija => ({ ok: true, status: 200, data: {
  context_kompaniyalar: [{ kompaniya_id: kompaniya, effective_role: 'pto', permissions }],
} });
const hammasi = () => true;
/** Brauzer yuboradigan to'liq kontekst: URL + sahifa holati (useSahifaKontekst bilan bir xil birlashma). */
const f2 = (over: Partial<SahifaKontekst> = {}): SahifaKontekst => {
  const asos = umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/f2-tarix', search: '?obyekt=3&akt=41', obyektId: 3 })!;
  const q = sahifaHolati({ kalit: 'f2-tarix', kompaniyaId: 17, tanlangan: { tur: 'f2_akt', idlar: [41, 42] }, davr: '2026-06',
    filtr: { tab: 'tasdiq', qidiruv: 'beton' }, belgilar: { narxsiz_qator: true, qoralama_bor: true } })!;
  return { ...asos, tanlangan: q.tanlangan ? { tur: q.tanlangan.tur, idlar: [...q.tanlangan.idlar] } : null, davr: q.davr ?? null,
    filtr: q.filtr ?? undefined, belgilar: q.belgilar ? [...q.belgilar] : undefined, ...over };
};
const r = (o: Partial<Parameters<typeof sahifaKontekstRuxsat>[1]> = {}) => ({ kid: 17, sahifa: '/admin/f2-tarix', obyektId: 3, men: men(), toolVisible: hammasi, ...o });

describe('sahifaKontekstRuxsat — yangi maydonlar', () => {
  it('o‘z kompaniyasi: filtr va belgilar o‘tadi', () => {
    const k = sahifaKontekstRuxsat(f2(), r())!;
    expect(k.filtr).toEqual({ tab: 'tasdiq', qidiruv: 'beton' });
    expect(k.belgilar).toEqual(['narxsiz_qator', 'qoralama_bor']);
    expect(k.tanlangan).toEqual({ tur: 'f2_akt', idlar: [41, 42] });
  });
  it('boshqa kompaniya konteksti (filtr/belgi bilan ham) butunlay tashlanadi', () => {
    expect(sahifaKontekstRuxsat({ ...f2(), kompaniyaId: 39 }, r())).toBeNull();
    expect(sahifaKontekstRuxsat(f2(), r({ men: men(['smeta.read', 'f2.read'], 39) }))).toBeNull();
  });
  it('belgi javob beradigan vosita foydalanuvchiga ko‘rinmasa — belgi modelga bormaydi', () => {
    const k = sahifaKontekstRuxsat(f2(), r({ toolVisible: (n) => n !== 'f2_register' }))!;
    expect(k.belgilar).toBeUndefined();
    expect(sahifaKontekstBloki(k)).not.toContain('narxsiz_qator');
  });
  it('a’zolik tekshirilgan obyektdan farqli obyekt — obyekt, tanlangan qatorlar va hujjat havolasi olib tashlanadi', () => {
    const k = sahifaKontekstRuxsat(f2(), r({ obyektId: 8 }))!;
    expect([k.obyektId, k.tanlangan, k.hujjat]).toEqual([null, null, null]);
    const blok = sahifaKontekstBloki(k);
    expect(blok).not.toContain('41');
  });
  it('soxta filtr kalitlari (id / obyekt / kompaniya / actor) va oq ro‘yxatdan tashqari belgi serverda ham tashlanadi', () => {
    const xom = { ...f2(), filtr: { obyekt_id: '99', kompaniya: '39', actor: '1', tab: 'x' }, belgilar: ['xakker', 'qoralama_bor'] } as unknown;
    const k = sahifaKontekstRuxsat(xom, r())!;
    expect(k.filtr).toEqual({ tab: 'x' });
    expect(k.belgilar).toEqual(['qoralama_bor']);
  });
  it('sahifa qo‘shgan ko‘rsatkichi ruxsatsiz vosita bo‘lsa tashlanadi', () => {
    const xom = { ...f2(), korsatkichlar: [...f2().korsatkichlar, { kalit: 'yuk_kuzat', nom: 'Yuk holati', birlik: 'soni', manba: { vosita: 'yuk_holat', sorov: 'Yuk #12 holati' } }] };
    expect(sahifaKontekstRuxsat(xom, r({ toolVisible: (n) => n !== 'yuk_holat' }))!.korsatkichlar.map((x) => x.kalit)).not.toContain('yuk_kuzat');
    expect(sahifaKontekstRuxsat(xom, r())!.korsatkichlar.map((x) => x.kalit)).toContain('yuk_kuzat');
  });
  it('blok ixcham: filtr va belgilar bilan ham 900 belgidan kam, qiymat (summa) yo‘q', () => {
    const b = sahifaKontekstBloki(sahifaKontekstRuxsat(f2(), r())!);
    expect(b.length).toBeLessThan(900);
    expect(b).not.toMatch(/so‘m|сум|\d{5,}/);
  });
});
