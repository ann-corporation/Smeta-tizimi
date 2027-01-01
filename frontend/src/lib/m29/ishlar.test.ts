import { describe, expect, it } from 'vitest';
import type { M29IziChiqim, M29IziQator } from '../../api/t2-m29';
import { m29Hisobla, type M29SmetaQator } from './index';
import { m29IshKesimi } from './ishlar';

const bl = (id: number): M29SmetaQator => ({ id, ota_id: null, tur: 'bl', kod: `E${id}`, nom: `ИШ ${id}`, birlik: 'М3', hajm: 10, narx: null, kat: null });
const mat = (id: number, ota: number, nom: string): M29SmetaQator => ({ id, ota_id: ota, tur: 'mat', kod: null, nom, birlik: 'Т', hajm: 20, narx: 100, norma: 2, kat: 'МАТ' });
const F = [1, 2].map((id) => ({ qator_id: id, oy: '2026-09-01', hajm: 5, akt_holat: 'tasdiqlangan', akt_id: 7 }));
const n = m29Hisobla({ smeta: [bl(1), bl(2), bl(3), mat(11, 1, 'ЦЕМЕНТ'), mat(12, 2, 'ЦЕМЕНТ'), mat(13, 3, 'ЦЕМЕНТ')], f2: F, sklad: [] }, '2026-09');
const q = (qator_id: number, ish: number, miqdor: number | null): M29IziQator => ({ qator_id, kod: null, nom: 'ЦЕМЕНТ', birlik: 'Т', ish_qator_id: ish, ish_kod: `E${ish}`, ish_nom: `ИШ ${ish}`, miqdor, usul: miqdor == null ? 'taqsimlanmagan' : 'qolda' });
const ch = (qatorlar: M29IziQator[], x: Partial<M29IziChiqim> = {}): M29IziChiqim => ({ sklad_harakat_id: 1, sana: '2026-09-10', nomi: 'Цемент', birligi: 'т', miqdor: 0, manba: 'm29', m29_hujjat_id: 1, qatorlar, ...x });
const ol = (izi: M29IziChiqim[], blId: number) => m29IshKesimi(n, izi).find((g) => g.blId === blId)?.materiallar[0];

describe('M-29 ishlar bo‘yicha', () => {
  it('taqsimlangan chiqim — ish bo‘yicha fakt va farq (norma 5 × 2 = 10)', () => {
    const izi = [ch([q(11, 1, 12), q(12, 2, 9)]), ch([q(11, 1, 1)], { sana: '2026-08-30' }), ch([q(11, 1, 500)], { sana: '2026-10-01' })];
    expect(ol(izi, 1)).toMatchObject({ normaOy: 10, oy: { fakt: 12, farq: 2 }, jami: { fakt: 13, farq: 3 } });
    expect(ol(izi, 2)).toMatchObject({ oy: { fakt: 9, farq: -1 } });
  });
  it('bir nechta ishga taqsimsiz chiqim — noma’lum, norma ulushi bo‘yicha bo‘linmaydi; ma’lum qismi «kamida»', () => {
    const izi = [ch([q(11, 1, null), q(12, 2, null)], { miqdor: 20 }), ch([q(11, 1, 3)])];
    expect(ol(izi, 1)!.oy).toEqual({ fakt: null, farq: null, kamida: 3, sabab: 'taqsimlanmagan' });
    expect(ol(izi, 2)!.oy).toEqual({ fakt: null, farq: null, kamida: null, sabab: 'taqsimlanmagan' });
  });
  it('ishga bog‘lanmagan chiqim bor — shu material hamma ishlarda noma’lum', () => {
    expect(ol([ch([q(11, 1, 12)]), ch([], { miqdor: 4 })], 1)!.oy).toMatchObject({ fakt: null, kamida: 12, sabab: 'boglanmagan' });
  });
  it('ishga chiqim yozilmagan — 0 emas, noma’lum', () => {
    expect(ol([ch([q(11, 1, 12)])], 2)!.oy).toMatchObject({ fakt: null, sabab: 'chiqim_yoq' });
  });
  it('birlik aylantiriladi (12 000 kg = 12 t); tasdiqlangan F-2 da yo‘q ish ham ko‘rinadi (norma 0)', () => {
    expect(ol([ch([q(11, 1, 12000)], { birligi: 'кг' })], 1)!.oy).toMatchObject({ fakt: 12, farq: 2 });
    expect(ol([ch([q(13, 3, 4)])], 3)).toMatchObject({ normaOy: 0, oy: { fakt: 4, farq: 4 } });
  });
});
