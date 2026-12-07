import { sarfTekshirBoshla } from '../agent-hisob';
import type { AgentRpcEnv, RpcNatija } from '../agent-rpc';
import type { AiEnv } from '../ai';

type PreflightEnv = AiEnv & AgentRpcEnv & { AI?: unknown };

export const hasExternalKey = (env: AiEnv) => [env.OPENROUTER_API_KEY, env.GEMINI_API_KEY, env.GROQ_API_KEY, env.OPENAI_API_KEY, env.ANTHROPIC_API_KEY]
  .some(key => !!key?.trim());

/** Tashqi provayder yo'lida limit tekshiruvini (sarf_tekshir) erta boshlaydi; Workers AI yo'lida kerak emas (o'z hisobi bor). */
export function jarvisPreflightBoshla(env: PreflightEnv, actor: number, company: number | null): Promise<RpcNatija> | undefined {
  if (!(hasExternalKey(env) || !env.AI || company == null)) return undefined;
  const p = sarfTekshirBoshla(env, actor, company);
  p.catch(() => undefined); // chaqiruvchi kutmasa ham "unhandled rejection" bo'lmasin
  return p;
}
