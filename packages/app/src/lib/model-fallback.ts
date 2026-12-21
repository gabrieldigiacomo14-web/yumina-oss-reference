import { DEFAULT_MODEL_FALLBACK_POLICY, OTHER_MAKER_BACKUP_MODEL, applyModelRedirect, type ModelFallbackPolicy, type ModelFallbackReason, type ModelFallbackRecord } from "@yumina/shared";

export interface ModelFallbackRetry {
  requestedModel: string;
  reason: ModelFallbackReason;
  automatic: boolean;
  attemptedFallback: boolean;
  userMessageId?: string;
}

export function fallbackRecord(retry: ModelFallbackRetry | undefined, model: string): ModelFallbackRecord | undefined {
  if (!retry || retry.requestedModel === model) return undefined;
  return { requestedModel: retry.requestedModel, reason: retry.reason, automatic: retry.automatic };
}

export function parseFallbackError(error: string) {
  try {
    const data = JSON.parse(error.replace(/^HTTP \d+: /, ""));
    const f = data?.fallback;
    if (data.code !== "MODEL_FALLBACK_REQUIRED" || !f ||
        typeof f.requestedModel !== "string" || !f.requestedModel ||
        !["unavailable", "policy", "capacity"].includes(f.reason) ||
        !["official", "private"].includes(f.provider)) return null;
    return {
      requestedModel: f.requestedModel as string,
      reason: f.reason as ModelFallbackReason,
      provider: f.provider as "official" | "private",
      userMessageId: typeof data.userMessageId === "string" ? data.userMessageId : undefined,
    };
  } catch { return null; }
}

const maker = (id: string) => applyModelRedirect(id).split("/")[0] ?? "";

/** The official backup to offer. A backup the player picked is kept unless it is the model that
 * just failed; the default one gives way to another maker's model when it shares the failed
 * model's maker, since an outage usually takes down every model of that maker. */
function officialBackup(saved: string, failedModel: string, requestedModel: string): string {
  const tried = new Set([applyModelRedirect(failedModel), applyModelRedirect(requestedModel)]);
  const candidate = applyModelRedirect(saved);
  const isDefault = candidate === applyModelRedirect(DEFAULT_MODEL_FALLBACK_POLICY.officialModel);
  const usable = (id: string) => !!id && !tried.has(id);
  const other = usable(OTHER_MAKER_BACKUP_MODEL) ? OTHER_MAKER_BACKUP_MODEL : "";
  if (!isDefault) return usable(candidate) ? candidate : other;
  if (usable(candidate) && maker(candidate) !== maker(failedModel)) return candidate;
  return other || (usable(candidate) ? candidate : "");
}

export function fallbackDecision(
  policy: ModelFallbackPolicy | undefined,
  provider: "official" | "private",
  activeKeyId: string | null,
  failedModel: string,
  attemptedFallback: boolean,
  requestedModel: string = failedModel,
) {
  const p = policy ?? DEFAULT_MODEL_FALLBACK_POLICY;
  // A backup saved before its model retired is offered under the successor's name.
  const candidate = provider === "official" ? officialBackup(p.officialModel, failedModel, requestedModel)
    : activeKeyId && activeKeyId === p.privateKeyId ? p.privateModel : "";
  const suggestedModel = candidate && candidate !== failedModel && candidate !== requestedModel ? candidate : "";
  return {
    suggestedModel,
    autoRetry: p.mode === "auto" && !!suggestedModel && !attemptedFallback,
    status: attemptedFallback ? "failed" as const : p.mode === "stop" ? "stopped" as const : "ask" as const,
  };
}
