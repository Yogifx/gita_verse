"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, LoaderCircle, Sparkles } from "lucide-react";
import { SectionCard } from "@/components/shared/SectionCard";
import { apiGet, apiPost, ApiError } from "@/lib/api/client";
import {
  GEMINI_IMAGE_MODELS,
  GEMINI_TEXT_MODELS,
  type AiProviderStatus,
  type GenerationAdapterName,
} from "@/lib/ai/generation-env";

export function AiProviderSettingsCard() {
  const [status, setStatus] = useState<AiProviderStatus | null>(null);
  const [adapter, setAdapter] = useState<GenerationAdapterName>("gemini");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState<string>("gemini-4-hydrogen");
  const [geminiImageModel, setGeminiImageModel] = useState<string>("gemini-nano-banana-2.1");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    void apiGet<AiProviderStatus>("/api/ai/status")
      .then((loaded) => {
        setStatus(loaded);
        setAdapter(loaded.activeAdapter);
        setGeminiModel(loaded.geminiModel);
        setGeminiImageModel(loaded.geminiImageModel);
      })
      .catch(() => setStatus(null));
  }, []);

  async function handleSave(testConnection: boolean) {
    if (saving || testing) return;
    setFeedback(null);
    if (testConnection) setTesting(true);
    else setSaving(true);

    try {
      const res = await apiPost<{
        status: AiProviderStatus;
        persistedToEnvFile?: boolean;
        testResult?: { ok: boolean; model: string; reply: string };
      }>("/api/ai/config", {
        adapter,
        geminiApiKey: geminiApiKey.trim() || undefined,
        geminiModel,
        geminiImageModel,
        testConnection,
      });

      setStatus(res.status);
      if (geminiApiKey.trim()) {
        setGeminiApiKey("");
      }

      const persistNote =
        res.persistedToEnvFile === false
          ? "Active in memory (set GEMINI_API_KEY in your host's Environment Variables for permanent cloud persistence)."
          : "Saved to .env.local.";

      if (res.testResult) {
        setFeedback({
          kind: "ok",
          text: `Connected to ${res.testResult.model} (${res.testResult.reply}). ${persistNote}`,
        });
      } else {
        setFeedback({
          kind: "ok",
          text: `AI provider settings updated. ${persistNote}`,
        });
      }
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof ApiError ? caught.message : "Could not save AI provider settings.",
      });
    } finally {
      setSaving(false);
      setTesting(false);
    }
  }

  return (
    <SectionCard
      title="AI Provider & Gemini Studio"
      description="Connect your Google AI Studio (Gemini) key once to enable automatic brief synthesis, script writing, and Nano Banana background visuals."
    >
      <div className="flex flex-col gap-4">
        {status ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-background px-3.5 py-2.5 text-caption">
            <div>
              <span className="font-medium text-foreground">Active Mode: </span>
              <span className="font-semibold uppercase text-gold">{status.activeAdapter}</span>
              <p className="mt-0.5 text-small text-foreground-muted">{status.note}</p>
            </div>
            {status.geminiConfigured ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-success-muted px-2.5 py-1 text-small font-medium text-success">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Gemini Key Saved
              </span>
            ) : (
              <span className="rounded-full bg-muted px-2.5 py-1 text-small text-foreground-muted">
                No Key Saved Yet
              </span>
            )}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-foreground-secondary">
              Generation Engine
            </span>
            <select
              value={adapter}
              onChange={(e) => setAdapter(e.target.value as GenerationAdapterName)}
              className="rounded-control border border-border bg-background px-3 py-2 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="gemini">Google Gemini (Interactions API)</option>
              <option value="deterministic">Offline Corpus Mode (No API Key)</option>
              <option value="openai">OpenAI (gpt-4o-mini)</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-foreground-secondary">
              Google AI Studio API Key
            </span>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-foreground-muted" />
              <input
                type="password"
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                placeholder={
                  status?.geminiConfigured
                    ? "•••••••••••• (saved — paste new key to replace)"
                    : "Paste GEMINI_API_KEY from aistudio.google.com"
                }
                className="w-full rounded-control border border-border bg-background py-2 pl-9 pr-3 text-caption text-foreground placeholder:text-foreground-muted focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-foreground-secondary">
              Text & Script Model
            </span>
            <select
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value)}
              className="rounded-control border border-border bg-background px-3 py-2 text-caption text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {GEMINI_TEXT_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-foreground-secondary">
              Background Visual Model
            </span>
            <select
              value={geminiImageModel}
              onChange={(e) => setGeminiImageModel(e.target.value)}
              className="rounded-control border border-border bg-background px-3 py-2 text-caption text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {GEMINI_IMAGE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {feedback ? (
          <p
            className={`rounded-control border px-3 py-2 text-caption ${
              feedback.kind === "ok"
                ? "border-success-muted bg-success-muted/30 text-success"
                : "border-danger-muted bg-danger-muted/30 text-danger"
            }`}
          >
            {feedback.text}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving || testing}
            onClick={() => void handleSave(true)}
            className="inline-flex items-center gap-2 rounded-control border border-primary-muted bg-primary-muted/40 px-4 py-2 text-caption font-medium text-gold hover:bg-primary-muted disabled:opacity-50"
          >
            {testing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {testing ? "Testing…" : "Save & Test Gemini Connection"}
          </button>
          <button
            type="button"
            disabled={saving || testing}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-2 rounded-control bg-primary px-4 py-2 text-caption font-medium text-foreground-on-primary hover:bg-primary-hover disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save Configuration"}
          </button>
        </div>
      </div>
    </SectionCard>
  );
}
