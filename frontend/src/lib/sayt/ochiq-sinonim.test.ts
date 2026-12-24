import { describe, expect, it } from 'vitest';
import { ochiqSinonim } from './ochiq-sinonim';

describe('ochiq sayt: boshqa nomlar', () => {
  it('statik sahifalarga, til saqlanadi', () => {
    expect(ochiqSinonim('/narxlar')).toEqual({ yol: '/narx', statik: true });
    expect(ochiqSinonim('/ru/narxlar/')).toEqual({ yol: '/ru/narx', statik: true });
    expect(ochiqSinonim('/yuklab-olish')).toEqual({ yol: '/ilova', statik: true });
    expect(ochiqSinonim('/ru/privacy')).toEqual({ yol: '/maxfiylik#ru', statik: true });
    expect(ochiqSinonim('/ru/yuk')).toEqual({ yol: '/yuk?til=ru', statik: true });
  });
  it('ilova ichidagi yo‘llar', () => {
    expect(ochiqSinonim('/haydovchi')).toEqual({ yol: '/yuk', statik: false });
    expect(ochiqSinonim('/login')).toEqual({ yol: '/#kirish', statik: false });
    expect(ochiqSinonim('/ru/register')).toEqual({ yol: '/?til=ru#entry-account', statik: false });
    expect(ochiqSinonim('/ru/haydovchi')).toEqual({ yol: '/yuk?til=ru', statik: false });
  });
  it('noma’lum manzil va mavjud sahifa nomi yo‘naltirilmaydi (aylanma yo‘q)', () => {
    for (const y of ['/yoq-sahifa', '/narx', '/maxfiylik', '/ru', '/a/narxlar', '/constructor', '/yuk']) expect(ochiqSinonim(y)).toBeNull();
  });
});
