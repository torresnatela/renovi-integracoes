import { drainNow } from "@/lib/drain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Rede de segurança: o envio normal acontece logo após o webhook. Este cron só
 * recolhe o que sobrou de uma execução interrompida. Não volte a rodá-lo a cada
 * minuto: isso mantém o Neon acordado 24h.
 */
async function handle(): Promise<Response> {
  const result = await drainNow();
  return Response.json({ ok: true, ...result });
}

// Vercel Cron dispara via GET; agendadores externos costumam usar GET ou POST.
export const GET = handle;
export const POST = handle;
