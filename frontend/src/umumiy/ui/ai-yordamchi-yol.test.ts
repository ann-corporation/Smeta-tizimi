import { describe, expect, it } from 'vitest';
import { aiYordamchiKerakmi } from './ai-yordamchi-yol';

describe('aiYordamchiKerakmi', () => {
  it('ommaviy bosh sahifa va admin — yuklanmaydi; boshqa sahifalar — yuklanadi', () => {
    expect(aiYordamchiKerakmi('/')).toBe(false);
    expect(aiYordamchiKerakmi('/admin')).toBe(false);
    expect(aiYordamchiKerakmi('/admin/holat')).toBe(false);
    expect(aiYordamchiKerakmi('/tender')).toBe(true);
    expect(aiYordamchiKerakmi('/adminlar')).toBe(true);
    expect(aiYordamchiKerakmi('/q/suhbatlar')).toBe(false);
    expect(aiYordamchiKerakmi('/qoshil/abc')).toBe(true);
  });
});
