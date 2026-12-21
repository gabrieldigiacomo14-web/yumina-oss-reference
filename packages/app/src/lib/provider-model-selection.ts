import { DEFAULT_MODEL, PLAY_MODELS, PLAN_HIERARCHY } from "@yumina/shared";
import { composeSelectedModelId } from "./model-id";
import { isLocalModelId } from "@/features/local-model/enabled-flag";

type PlanId = (typeof PLAN_HIERARCHY)[number];

export interface ApiKeyModelProfile {
  id: string;
  provider: string;
  /** The name the player gave the profile in Settings. */
  label?: string;
  metadata: {
    defaultModel?: string;
    models?: string[];
  } | null;
  createdAt?: string;
}

function planRank(plan: string): number {
  const idx = PLAN_HIERARCHY.indexOf(plan as PlanId);
  return idx >= 0 ? idx : 0;
}

function canAccess(minPlan: string, userPlan: string): boolean {
  return planRank(userPlan) >= planRank(minPlan);
}

export function isAccessibleOfficialModel(modelId: string, userPlan: string): boolean {
  const model = PLAY_MODELS.find((m) => m.id === modelId);
  return !!model && canAccess(model.minPlan, userPlan);
}

export function resolveOfficialSelectedModel(currentModel: string, userPlan: string): string {
  // A local model survives the switch to official. It isn't in PLAY_MODELS and
  // never will be, but the server routes `local/` by prefix ahead of the
  // provider branch — so the only thing this rewrite would accomplish is
  // silently swapping the player's own GPU for a paid model on their way back
  // from BYOK.
  if (isLocalModelId(currentModel)) return currentModel;
  if (isAccessibleOfficialModel(currentModel, userPlan)) return currentModel;

  const defaultModel = PLAY_MODELS.find(
    (model) => model.id === DEFAULT_MODEL && canAccess(model.minPlan, userPlan),
  );
  if (defaultModel) return defaultModel.id;

  return PLAY_MODELS.find((model) => canAccess(model.minPlan, userPlan))?.id ?? DEFAULT_MODEL;
}

export function resolvePrivateSelectedModel(
  profiles: ApiKeyModelProfile[],
  activeKeyId: string | null | undefined,
): string {
  const ordered = [...profiles].sort(
    (a, b) => Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? ""),
  );
  const target =
    (activeKeyId ? ordered.find((profile) => profile.id === activeKeyId) : null)
    ?? ordered[0]
    ?? null;
  if (!target) return "";

  const raw =
    target.metadata?.defaultModel?.trim()
    || target.metadata?.models?.find((model) => model.trim().length > 0)
    || "";

  return raw ? composeSelectedModelId(target.provider, raw) : "";
}

/** Settings saves an unnamed profile as "Default". */
function isUnnamedProfileLabel(label: string | undefined): boolean {
  const trimmed = label?.trim() ?? "";
  return trimmed === "" || trimmed.toLowerCase() === "default";
}

/**
 * What the chat's profile switch calls each saved profile: the provider first
 * ("OpenRouter"), then the player's own name for it when they gave one
 * ("OpenRouter · Relay"). Two unnamed profiles of one provider are numbered
 * in the order they were made ("OpenRouter", "OpenRouter 2").
 */
export function connectionLabels(
  profiles: ApiKeyModelProfile[],
  providerName: (provider: string) => string,
): Map<string, string> {
  const byAge = [...profiles].sort(
    (a, b) => Date.parse(a.createdAt ?? "") - Date.parse(b.createdAt ?? ""),
  );
  const base = new Map<string, string>();
  for (const p of byAge) {
    // "Custom (OpenAI-compatible)" is too long for a header switch.
    const name = providerName(p.provider).replace(/\s*[(（].*[)）]\s*$/, "").trim() || p.provider;
    base.set(p.id, isUnnamedProfileLabel(p.label) ? name : `${name} · ${p.label!.trim()}`);
  }
  const seen = new Map<string, number>();
  const out = new Map<string, string>();
  for (const p of byAge) {
    const label = base.get(p.id)!;
    const n = (seen.get(label) ?? 0) + 1;
    seen.set(label, n);
    out.set(p.id, n === 1 ? label : `${label} ${n}`);
  }
  return out;
}

export async function fetchApiKeyModelProfiles(apiBase = ""): Promise<ApiKeyModelProfile[]> {
  const res = await fetch(`${apiBase}/api/keys`, { credentials: "include" });
  if (!res.ok) return [];
  const { data } = await res.json();
  return Array.isArray(data) ? data : [];
}
