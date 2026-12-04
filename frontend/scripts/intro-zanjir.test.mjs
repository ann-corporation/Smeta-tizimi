import { describe, expect, it } from 'vitest';
import { BYUDJET, introZanjir } from './intro-zanjir.mjs';

const chunk = (name, imports = [], extra = {}) => ({ file: `assets/${name}.js`, name, imports, ...extra });
const asos = () => ({
  'index.html': chunk('index', ['_proxy'], { isEntry: true, dynamicImports: ['src/App.tsx'] }),
  _proxy: chunk('proxy'),
  'src/App.tsx': chunk('App', ['_proxy'], { src: 'src/App.tsx', isDynamicEntry: true, dynamicImports: ['src/admin/AdminShell.tsx', 'src/umumiy/ui/AiHelper.tsx'] }),
  'src/admin/AdminShell.tsx': chunk('AdminShell', ['_supabase'], { src: 'src/admin/AdminShell.tsx' }),
  'src/umumiy/ui/AiHelper.tsx': chunk('AiHelper', ['_supabase'], { src: 'src/umumiy/ui/AiHelper.tsx' }),
  _supabase: chunk('supabase'),
});

describe('introZanjir', () => {
  it('kirish + App statik zanjiri; dinamik (lazy) admin/AiHelper chunklari kirmaydi', () => {
    const r = introZanjir(asos());
    expect([...r.chunklar].sort()).toEqual(['_proxy', 'index.html', 'src/App.tsx']);
    expect(r.taqiqli).toEqual([]);
    expect(r.chunklar.length).toBeLessThanOrEqual(BYUDJET.maxChunk);
  });

  it('App statik ravishda admin sahifa yoki ma\'lumot qatlamini import qilsa — taqiqli deb topiladi', () => {
    const m = asos();
    m['src/App.tsx'].imports.push('src/admin/AdminShell.tsx');
    const r = introZanjir(m);
    expect(r.taqiqli).toEqual(expect.arrayContaining(['src/admin/AdminShell.tsx', '_supabase']));
  });
});
