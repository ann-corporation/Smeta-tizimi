import { describe, expect, it, vi } from 'vitest';
import { PROFILLAR, sorovTayyorla, umumiyKontekst, type SahifaKontekst } from '../../../src/lib/jarvis/sahifa-kontekst';
import type { JarvisToolName } from '../../../src/lib/jarvis/tool-registry';
import type { RpcNatija } from '../agent-rpc';
import { readToolCall } from './read-tools';
import { jarvisText } from './reply-language';
import { korsatkichIzohi, sahifaKontekstBloki, sahifaKontekstRuxsat } from './sahifa-kontekst';

const men = (permissions = ['smeta.read', 'f2.read'], kompaniya = 17): RpcNatija => ({ ok: true, status: 200, data: {
  context_kompaniyalar: [{ kompaniya_id: kompaniya, effective_role: 'pto', permissions }],
} });
const f2 = (kid = 17): SahifaKontekst => umumiyKontekst({ kompaniyaId: kid, pathname: '/admin/f2-tarix', search: '?obyekt=3&akt=41', obyektId: 3 })!;
const hammasi = () => true;
const text = jarvisText();

describe('profil manbalari mavjud o‘qish vositalariga tushadi', () => {
  const manbalar = Object.entries(PROFILLAR).flatMap(([kalit, p]) => (p.korsatkichlar ?? []).filter((x) => x.manba).map((x) => [kalit, x.kalit, x.manba!.vosita, x.manba!.sorov] as const));
  it('kamida 15 ta manbali ko‘rsatkich', () => { expect(manbalar.length).toBeGreaterThanOrEqual(15); });
  it.each(manbalar)('%s/%s -> %s', (_s, _k, vosita, sorov) => {
    expect(readToolCall(vosita as JarvisToolName, sorovTayyorla(sorov, null))).not.toBeNull();
    expect(readToolCall(vosita as JarvisToolName, sorovTayyorla(sorov, '2026-06'))).not.toBeNull();
  });
});

describe('sahifaKontekstRuxsat — modelga faqat foydalanuvchi ko‘ra oladigan narsa', () => {
  it('o‘z kompaniyasi va ko‘rinadigan sahifa: o‘tadi', () => {
    const k = sahifaKontekstRuxsat(f2(), { kid: 17, sahifa: '/admin/f2-tarix', obyektId: 3, men: men(), toolVisible: hammasi });
    expect(k).toMatchObject({ kalit: 'f2-tarix', obyektId: 3, hujjat: { tur: 'f2', id: 41 } });
  });
  it('boshqa kompaniyaning konteksti butunlay tashlanadi', () => {
    expect(sahifaKontekstRuxsat(f2(39), { kid: 17, sahifa: '/admin/f2-tarix', obyektId: 3, men: men(), toolVisible: hammasi })).toBeNull();
    // Foydalanuvchi 39-kompaniyada a'zo emas: 39-kompaniya so'rovi bilan ham o'tmaydi.
    expect(sahifaKontekstRuxsat(f2(39), { kid: 39, sahifa: '/admin/f2-tarix', obyektId: 3, men: men(), toolVisible: hammasi })).toBeNull();
  });
  it('sahifa menyu filtri bo‘yicha ko‘rinmasa (ruxsat yo‘q / taqiq) — kontekst yo‘q', () => {
    expect(sahifaKontekstRuxsat(f2(), { kid: 17, sahifa: '/admin/f2-tarix', obyektId: 3, men: men(['smeta.read']), toolVisible: hammasi })).toBeNull();
    expect(sahifaKontekstRuxsat(f2(), { kid: 17, sahifa: '/admin/f2-tarix', obyektId: 3, men: null, toolVisible: hammasi })).toBeNull();
  });
  it('yo‘l boshqa sahifa bo‘lsa (soxta kalit) — tashlanadi', () => {
    expect(sahifaKontekstRuxsat(f2(), { kid: 17, sahifa: '/admin/holat', obyektId: 3, men: men(), toolVisible: hammasi })).toBeNull();
  });
  it('ruxsatsiz vosita manbali ko‘rsatkich modelga bormaydi', () => {
    const k = sahifaKontekstRuxsat(f2(), { kid: 17, sahifa: '/admin/f2-tarix', obyektId: 3, men: men(), toolVisible: (n) => n !== 'forma3_royxat' })!;
    expect(k.korsatkichlar.map((x) => x.kalit)).toEqual(['f2_holat']);
    expect(sahifaKontekstBloki(k)).not.toContain('forma3');
  });
  it('so‘rovdagi (a’zolik tekshiriladigan) obyektdan farqli obyekt olib tashlanadi', () => {
    expect(sahifaKontekstRuxsat(f2(), { kid: 17, sahifa: '/admin/f2-tarix', obyektId: 8, men: men(), toolVisible: hammasi })!.obyektId).toBeNull();
  });
  it('blok ixcham: qiymat yo‘q, faqat havolalar', () => {
    const b = sahifaKontekstBloki(f2());
    expect(b.length).toBeLessThan(600);
    expect(JSON.parse(b)).toEqual({ sahifa: 'F2 tarixi va tasdiqlash', kalit: 'f2-tarix', domen: 'f2', obyekt_id: 3, hujjat: { tur: 'f2', id: 41 },
      korsatkichlar: [{ kalit: 'f2_holat', nom: 'F2 holati', birlik: 'pul', manba: 'f2_register' }, { kalit: 'f3', nom: 'F-3 holati', birlik: 'pul', manba: 'forma3_royxat' }] });
  });
});

describe('korsatkichIzohi — raqam hisoblanmaydi, noma’lum noma’lumligicha', () => {
  it('manba natijasi o‘zgartirilmasdan qaytadi', async () => {
    const run = vi.fn(async () => ({ javob: 'F2 № S-5: 1 234 567,89 so‘m', dalil: { id: 41 } }));
    const a = await korsatkichIzohi(f2(), 'f2_holat', run, text);
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ name: 'f2_register' }));
    expect(a.javob).toContain('F2 № S-5: 1 234 567,89 so‘m');
    expect(a.javob).toContain('f2_register');
    expect(a.dalil).toEqual({ id: 41 });
  });
  it('manba e’lon qilinmagan — noma’lum, vosita chaqirilmaydi', async () => {
    const k = umumiyKontekst({ kompaniyaId: 17, pathname: '/admin/yuk-birjasi' })!;
    const run = vi.fn();
    const a = await korsatkichIzohi(k, 'reys', run, text);
    expect(run).not.toHaveBeenCalled();
    expect(a.javob).toMatch(/noma’lum/);
    expect(a.javob).not.toMatch(/\d/);
  });
  it('kontekstda yo‘q (yoki ruxsat tufayli tashlangan) ko‘rsatkich — rad', async () => {
    const run = vi.fn();
    expect(await korsatkichIzohi(f2(), 'boshqa', run, text)).toMatchObject({ rad: true });
    expect(await korsatkichIzohi(null, 'f2_holat', run, text)).toMatchObject({ rad: true });
    expect(run).not.toHaveBeenCalled();
  });
  it('vosita rad etsa — rad o‘zgarmaydi; javob bermasa — noma’lum', async () => {
    expect(await korsatkichIzohi(f2(), 'f2_holat', async () => ({ rad: true, javob: 'ruxsat kerak' }), text)).toEqual({ rad: true, javob: 'ruxsat kerak' });
    expect((await korsatkichIzohi(f2(), 'f2_holat', async () => null, text)).javob).toMatch(/noma’lum/);
  });
});
