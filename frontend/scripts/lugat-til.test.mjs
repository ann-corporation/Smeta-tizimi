import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { LUGAT_EN, LUGAT_RU } from '../src/i18n/lugat';
import { lugatTilPlagini, lugatYig } from './lugat-til.mjs';

const DIR = resolve(import.meta.dirname, '../src/i18n/lugat');

describe('bir tilli lug‘at (yig‘ish)', () => {
  it('ru va en jadvali to‘liq lug‘at bilan aynan bir xil', () => {
    expect(lugatYig(DIR, 'ru')).toEqual(LUGAT_RU);
    expect(lugatYig(DIR, 'en')).toEqual(LUGAT_EN);
  });

  it('plagin faqat til-ru/til-en modulini almashtiradi va faqat o‘sha tilni qo‘yadi', async () => {
    const { load } = lugatTilPlagini(DIR);
    expect(load('/x/src/i18n/lugat/index.ts')).toBeNull();
    const kod = load('D:\\x\\src\\i18n\\lugat\\til-ru.ts');
    const { default: ru } = await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(kod)}`);
    expect(ru).toEqual(LUGAT_RU);
  });
});
