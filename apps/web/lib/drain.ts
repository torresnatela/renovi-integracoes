import { after } from "next/server";
import { getDb } from "@renovi/db";
import { drainQueue, type LoopResult } from "@/lib/handlers/processQueue";

/** Abaixo do maxDuration (300s) das rotas; cobre as 5 tentativas de 60 em 60s. */
const DEFAULT_MAX_RUNTIME_MS = 290_000;

export function drainNow(): Promise<LoopResult> {
  return drainQueue({
    db: getDb(),
    fetchFn: fetch,
    tickMs: Number(process.env.CRON_TICK_MS ?? 5_000),
    maxRuntimeMs: Number(
      process.env.QUEUE_MAX_RUNTIME_MS ?? DEFAULT_MAX_RUNTIME_MS,
    ),
    batchSize: Number(process.env.CRON_BATCH_SIZE ?? 1),
    clock: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  });
}

/** Envia a fila depois de responder, sem atrasar quem chamou. */
export function drainAfterResponse(): void {
  after(async () => {
    try {
      await drainNow();
    } catch (err) {
      // O item continua na fila; o cron de segurança tenta de novo.
      console.error("[queue] erro ao drenar após a resposta", err);
    }
  });
}
