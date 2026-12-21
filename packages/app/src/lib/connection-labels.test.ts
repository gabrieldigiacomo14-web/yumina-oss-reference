import assert from "node:assert/strict";
import { test } from "node:test";
import { connectionLabels, type ApiKeyModelProfile } from "./provider-model-selection";

const names: Record<string, string> = {
  openrouter: "OpenRouter",
  anthropic: "Anthropic",
  custom: "Custom (OpenAI-compatible)",
  ollama: "Ollama（远程 URL）",
};
const providerName = (p: string) => names[p] ?? p;

function profile(id: string, provider: string, label: string | undefined, createdAt: string): ApiKeyModelProfile {
  return { id, provider, label, metadata: null, createdAt };
}

test("unnamed profiles show their provider, not four times Default", () => {
  const labels = connectionLabels([
    profile("a", "openrouter", "Default", "2026-12-01"),
    profile("b", "anthropic", "Default", "2026-12-02"),
    profile("c", "custom", "default", "2026-12-03"),
    profile("d", "ollama", "", "2026-12-04"),
  ], providerName);
  assert.equal(labels.get("a"), "OpenRouter");
  assert.equal(labels.get("b"), "Anthropic");
  assert.equal(labels.get("c"), "Custom");
  assert.equal(labels.get("d"), "Ollama");
});

test("a name the player gave follows the provider", () => {
  const labels = connectionLabels([profile("a", "openrouter", "  Relay ", "2026-12-01")], providerName);
  assert.equal(labels.get("a"), "OpenRouter · Relay");
});

test("two unnamed profiles of one provider are numbered oldest first", () => {
  const labels = connectionLabels([
    profile("new", "openrouter", "Default", "2026-12-05"),
    profile("old", "openrouter", "Default", "2026-12-01"),
  ], providerName);
  assert.equal(labels.get("old"), "OpenRouter");
  assert.equal(labels.get("new"), "OpenRouter 2");
});
