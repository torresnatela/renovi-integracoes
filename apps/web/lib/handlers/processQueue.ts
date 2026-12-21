import {
  claimNext,
  getActiveDestination,
  getNextPendingAt,
  markFailed,
  markSent,
  type Database,
} from "@renovi/db";

const DEFAULT_BACKOFF_MS = 60_000;

export interface TickDeps {
  db: Database;
  fetchFn: typeof fetch;
  now?: Date;
  batchSize?: number;
  backoffMs?: number;
}

export interface TickResult {
  claimed: number;
  sent: number;
  failed: number;
  noDestination: boolean;
}

/**
 * Processa um "tick" da fila: pega o próximo item pendente e envia ao
 * BotConversa. Considera apenas sucesso HTTP (não interpreta a resposta de
 * negócio do BotConversa).
 */
export async function processQueueTick(deps: TickDeps): Promise<TickResult> {
  const now = deps.now ?? new Date();
  const backoffMs = deps.backoffMs ?? DEFAULT_BACKOFF_MS;

  const destination = await getActiveDestination(deps.db);
  if (!destination) {
    return { claimed: 0, sent: 0, failed: 0, noDestination: true };
  }

  const items = await claimNext(deps.db, {
    limit: deps.batchSize ?? 1,
    now,
  });

  let sent = 0;
  let failed = 0;

  for (const item of items) {
    try {
      const res = await deps.fetchFn(destination.webhookUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(item.payload),
      });
      if (res.ok) {
        await markSent(deps.db, item.id, now);
        sent++;
      } else {
        await markFailed(deps.db, item.id, {
          error: `HTTP ${res.status}`,
          now,
          backoffMs,
        });
        failed++;
      }
    } catch (err) {
      await markFailed(deps.db, item.id, {
        error: err instanceof Error ? err.message : String(err),
        now,
        backoffMs,
      });
      failed++;
    }
  }

  return { claimed: items.length, sent, failed, noDestination: false };
}

export interface LoopDeps {
  db: Database;
  fetchFn: typeof fetch;
  tickMs: number;
  maxRuntimeMs: number;
  batchSize?: number;
  backoffMs?: number;
  /** Relógio em ms (injetável para teste). Padrão: Date.now. */
  clock: () => number;
  /** Espera assíncrona (injetável). Padrão: setTimeout. */
  sleep: (ms: number) => Promise<void>;
}

export interface LoopResult {
  ticks: number;
  sent: number;
  failed: number;
}

/**
 * Esvazia a fila e PARA. Roda logo depois de cada evento que cria trabalho
 * (webhook, reenvio, troca de link) e, como rede de segurança, pelo cron.
 *
 * Com itens na fila mantém o ritmo de um tick a cada tickMs. Se só restam
 * retentativas futuras, espera o horário delas sem consultar o banco. Sem nada
 * pendente, encerra: é isso que deixa o Neon dormir (ele cobra por hora acordado).
 */
export async function drainQueue(deps: LoopDeps): Promise<LoopResult> {
  const start = deps.clock();
  let ticks = 0;
  let sent = 0;
  let failed = 0;

  while (deps.clock() - start < deps.maxRuntimeMs) {
    const result = await processQueueTick({
      db: deps.db,
      fetchFn: deps.fetchFn,
      now: new Date(deps.clock()),
      batchSize: deps.batchSize,
      backoffMs: deps.backoffMs,
    });
    ticks++;
    sent += result.sent;
    failed += result.failed;

    // Sem link ativo nada pode sair; salvar um link dispara outra drenagem.
    if (result.noDestination) break;

    const nextAt = await getNextPendingAt(deps.db);
    if (!nextAt) break;

    const now = deps.clock();
    const wait = Math.max(deps.tickMs, nextAt.getTime() - now);
    if (now - start + wait >= deps.maxRuntimeMs) break;
    await deps.sleep(wait);
  }

  return { ticks, sent, failed };
}
