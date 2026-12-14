/** qurai-suhbat Worker kirish nuqtasi: marshrut (marshrut.ts, runtime'siz test qilinadi) + DO stub'lari. */
import { aktorOl, marshrut, type Bogliqlik } from './marshrut';
import { chatStub, userStub, type Env } from './do';

export { SuhbatChat, SuhbatUser } from './do';

/** DO stub'lari — RPC usullari xizmat bilan bir xil nomda (do.ts). */
export function bogliqlik(env: Env): Bogliqlik {
  return {
    chat: id => chatStub(env, id) as unknown as ReturnType<Bogliqlik['chat']>,
    user: u => userStub(env, u) as unknown as ReturnType<Bogliqlik['user']>,
    signal: async (users, f) => { await Promise.allSettled(users.map(u => userStub(env, u).signal(f))); },
    ws: (u, req) => {
      const h = new Headers(req.headers);
      h.set('x-suhbat-aktor', JSON.stringify({ u, k: aktorOl(req.headers)!.kompaniyalar }));
      return userStub(env, u).fetch(new Request(req.url, { method: 'GET', headers: h }));
    },
  };
}

export default {
  fetch: (req: Request, env: Env) => marshrut(req, bogliqlik(env)),
} satisfies ExportedHandler<Env>;
