import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

// Prod 2026-12-03: t2_qator_holat joined only by qator_id cannot push the object filter into the view's zamena subquery —
// the «ortiqcha»/«mumkin» query for one object read the whole t2_qator (28–90 s under load). Every per-object join must also
// filter h.obyekt_id (the view header 20261203001600_t2_qator_holat_tezlik_v1.sql: the object filter reaches zm only this way).
describe('t2_qator_holat joins carry the object filter', () => {
  // ish-oqimi.ts (MUMKIN/ORTIQCHA) needs the same: it is locked by ANTIGRAVITY-MCP-AI-V040-20261203, add it here when that lands.
  for (const fayl of ['qidiruv.ts']) {
    it(fayl, () => {
      const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'tools', fayl), 'utf8');
      const joins = src.match(/join public\.t2_qator_holat h on h\.qator_id = q\.id[^\n]*/g) ?? [];
      expect(joins.length).toBeGreaterThan(0);
      for (const j of joins) expect(j).toContain('h.obyekt_id = $1');
    });
  }
});
