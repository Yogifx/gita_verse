"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  LoaderCircle,
  Megaphone,
  Sparkles,
  Wand2,
} from "lucide-react";
import { BRIEF_AUDIENCES, BRIEF_TONES } from "@/constants/briefs";
import { useContentStore } from "@/features/content/store/use-content-store";
import { useProjectsStore } from "@/features/projects/store/use-projects-store";
import { getActiveProjects } from "@/features/projects/lib/selectors";
import { studioHref } from "@/features/studio/lib/studio-routes";
import { apiGet, apiPost, ApiError } from "@/lib/api/client";
import type { AiProviderStatus } from "@/lib/ai/generation-env";
import type { AnnouncementResult } from "@/server/content/announcement";
import type { AutoProduceFormat, AutoProduceResult } from "@/server/content/auto-produce";
import type { BriefAudience, BriefTone } from "@/types/brief";
import { cn } from "@/lib/utils/cn";

const FORMAT_CHOICES: { value: AutoProduceFormat; label: string }[] = [
  { value: "reel", label: "Reel (9:16)" },
  { value: "carousel", label: "Carousel (4:5)" },
  { value: "post", label: "Post (1:1 / 4:5)" },
];

export function AutoPipelineStudio() {
  const projects = useProjectsStore((s) => s.projects);
  const prependItems = useContentStore((s) => s.prependItems);
  const activeProjects = useMemo(() => getActiveProjects(projects), [projects]);

  const [aiStatus, setAiStatus] = useState<AiProviderStatus | null>(null);
  const [projectId, setProjectId] = useState("");
  const [mode, setMode] = useState<"uncovered" | "chapter" | "custom">("uncovered");
  const [chapter, setChapter] = useState(2);
  const [customVerses, setCustomVerses] = useState("2.47, 2.48, 3.27");
  const [count, setCount] = useState(3);
  const [formats, setFormats] = useState<AutoProduceFormat[]>(["reel", "carousel", "post"]);
  const [audience, setAudience] = useState<BriefAudience>("general_audience");
  const [tone, setTone] = useState<BriefTone>("reflective");
  const [generateVisual, setGenerateVisual] = useState(true);
  const [running, setRunning] = useState(false);
  const [runningAnnouncement, setRunningAnnouncement] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AutoProduceResult | null>(null);
  const [announcement, setAnnouncement] = useState<AnnouncementResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId && activeProjects[0]) {
      setProjectId(activeProjects[0].id);
    }
  }, [activeProjects, projectId]);

  useEffect(() => {
    void apiGet<AiProviderStatus>("/api/ai/status")
      .then(setAiStatus)
      .catch(() => setAiStatus(null));
  }, []);

  function toggleFormat(format: AutoProduceFormat) {
    setFormats((prev) =>
      prev.includes(format)
        ? prev.length > 1
          ? prev.filter((f) => f !== format)
          : prev
        : [...prev, format],
    );
  }

  async function handleRunPipeline() {
    if (running) return;
    setRunning(true);
    setError(null);

    try {
      const verses =
        mode === "custom"
          ? customVerses
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean)
          : undefined;

      const response = await apiPost<AutoProduceResult>("/api/content/auto-produce", {
        projectId: projectId || undefined,
        mode,
        chapter: mode === "chapter" ? chapter : undefined,
        verses,
        count: mode === "custom" ? verses?.length ?? 1 : count,
        formats,
        audience,
        tone,
        generateVisual,
      });

      prependItems(response.items);
      setResult(response);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Auto-production pipeline failed. Check inputs and try again.",
      );
    } finally {
      setRunning(false);
    }
  }

  function handleDownloadBatchJson() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `gitaverse-batch-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleGenerateAnnouncement() {
    if (runningAnnouncement) return;
    setRunningAnnouncement(true);
    setError(null);
    try {
      const response = await apiPost<AnnouncementResult>("/api/content/announcement", {
        projectId: projectId || undefined,
      });
      prependItems(response.items);
      setAnnouncement(response);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not create launch announcement pack.",
      );
    } finally {
      setRunningAnnouncement(false);
    }
  }

  async function handleCopySocialCaption(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Link
        href="/dashboard"
        className="inline-flex w-fit items-center gap-1.5 text-caption font-medium text-foreground-secondary transition-colors duration-fast hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Dashboard
      </Link>

      <section className="rounded-panel border border-border bg-surface p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-caption font-medium text-gold">Automation · Batch Studio</p>
            <h1 className="mt-1 font-display text-h2 text-foreground">
              Automatic Content Production Pipeline
            </h1>
            <p className="mt-2 max-w-2xl text-caption text-foreground-secondary">
              Automatically pick verified Bhagavad Gita verses (across all 701 verses), synthesize
              teachings and hooks, generate multi-format outputs (Reel, Carousel, Post), create
              background visuals, and download ready files online.
            </p>
          </div>
          {aiStatus ? (
            <div className="rounded-control border border-border bg-background px-3.5 py-2.5 text-caption">
              <p className="font-medium text-foreground">
                AI Engine:{" "}
                <span className="text-gold uppercase">{aiStatus.activeAdapter}</span>
              </p>
              <p className="mt-0.5 max-w-xs text-small text-foreground-muted">{aiStatus.note}</p>
            </div>
          ) : null}
        </div>
      </section>

      <section className="flex flex-col gap-4 rounded-panel border border-primary-muted bg-surface p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-caption font-medium text-gold">Brand Launch Kit</p>
            <h2 className="mt-0.5 font-display text-h3 text-foreground">
              GitaVerse Official Announcement Pack
            </h2>
            <p className="mt-1 max-w-2xl text-caption text-foreground-secondary">
              Generates art-directed launch backgrounds (via Gemini Creative Designer prompt
              improvisation) plus a coordinated Post, 5-slide Carousel, Reel script, and copy-ready
              captions for Instagram, LinkedIn, YouTube Shorts, Facebook, and X/Threads.
            </p>
          </div>
          <button
            type="button"
            disabled={runningAnnouncement}
            onClick={() => void handleGenerateAnnouncement()}
            className="inline-flex shrink-0 items-center gap-2 rounded-control bg-primary px-4 py-2.5 text-caption font-medium text-foreground-on-primary transition-colors duration-fast hover:bg-primary-hover disabled:opacity-50"
          >
            {runningAnnouncement ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Megaphone className="h-4 w-4" />
            )}
            {runningAnnouncement ? "Designing Launch Pack…" : "Create Launch Announcement Pack"}
          </button>
        </div>

        {announcement ? (
          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {announcement.visuals.map((v) => (
                <div
                  key={v.asset.id}
                  className="flex gap-3 rounded-control border border-border bg-background p-3"
                >
                  {v.asset.previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={v.asset.previewUrl}
                      alt={v.asset.name}
                      className="h-20 w-20 shrink-0 rounded-control object-cover"
                    />
                  ) : null}
                  <div className="min-w-0 text-small">
                    <p className="font-medium text-foreground">{v.conceptTitle}</p>
                    <p className="mt-0.5 text-foreground-muted">
                      Source: {v.source}
                      {v.modelUsed ? ` (${v.modelUsed})` : ""}
                    </p>
                    <p className="mt-1 line-clamp-2 text-foreground-secondary">
                      Designer prompt: {v.artDirectedPrompt}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {announcement.items.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col gap-2 rounded-control border border-border bg-background p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-primary-muted px-2.5 py-0.5 text-small font-medium uppercase text-gold">
                      {item.format}
                    </span>
                    <span className="text-small text-foreground-muted">BG 2.47</span>
                  </div>
                  <p className="font-medium text-foreground">{item.title}</p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    <Link
                      href={studioHref(item)}
                      className="inline-flex items-center gap-1 rounded-control bg-primary px-3 py-1.5 text-small font-medium text-foreground-on-primary hover:bg-primary-hover"
                    >
                      Review & Export PNG
                    </Link>
                    <a
                      href={`/api/content/${item.id}/export?format=html`}
                      className="inline-flex items-center gap-1 rounded-control border border-border px-2.5 py-1.5 text-small text-foreground-secondary hover:bg-muted"
                    >
                      HTML
                    </a>
                  </div>
                </article>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {(
                [
                  ["instagram", "Instagram", announcement.socialCaptions.instagram],
                  ["linkedin", "LinkedIn", announcement.socialCaptions.linkedin],
                  ["youtubeShorts", "YouTube Shorts", announcement.socialCaptions.youtubeShorts],
                  ["facebook", "Facebook", announcement.socialCaptions.facebook],
                  ["xThreads", "X / Threads", announcement.socialCaptions.xThreads],
                ] as const
              ).map(([key, label, text]) => (
                <div
                  key={key}
                  className="flex flex-col gap-2 rounded-control border border-border bg-background p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-caption font-medium text-gold">{label}</span>
                    <button
                      type="button"
                      onClick={() => void handleCopySocialCaption(key, text)}
                      className="inline-flex items-center gap-1 rounded-control border border-border px-2.5 py-1 text-small text-foreground-secondary hover:bg-muted hover:text-foreground"
                    >
                      {copiedKey === key ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === key ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="whitespace-pre-wrap text-small text-foreground-secondary">{text}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section className="grid grid-cols-1 gap-4 rounded-panel border border-border bg-surface p-4 md:grid-cols-2 md:p-6">
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-foreground-secondary">
              Target Knowledge Project
            </span>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="rounded-control border border-border bg-background px-3 py-2 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-foreground-secondary">
              Verse Selection Mode
            </span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "uncovered", label: "Uncovered Chapters" },
                { id: "chapter", label: "Specific Chapter" },
                { id: "custom", label: "Custom Verses" },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setMode(option.id as typeof mode)}
                  className={cn(
                    "rounded-control border px-3 py-2 text-caption font-medium transition-colors duration-fast",
                    mode === option.id
                      ? "border-primary bg-primary-muted text-gold"
                      : "border-border bg-background text-foreground-secondary hover:bg-muted",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {mode === "chapter" ? (
            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-foreground-secondary">
                Chapter (1–18)
              </span>
              <input
                type="number"
                min={1}
                max={18}
                value={chapter}
                onChange={(e) => setChapter(Math.min(18, Math.max(1, Number(e.target.value) || 1)))}
                className="rounded-control border border-border bg-background px-3 py-2 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          ) : null}

          {mode === "custom" ? (
            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-foreground-secondary">
                Comma-separated Verse References
              </span>
              <input
                type="text"
                value={customVerses}
                onChange={(e) => setCustomVerses(e.target.value)}
                placeholder="e.g. 2.47, 3.27, 6.5, 18.66"
                className="rounded-control border border-border bg-background px-3 py-2 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          ) : (
            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-foreground-secondary">
                Batch Size (Verses / Days)
              </span>
              <select
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="rounded-control border border-border bg-background px-3 py-2 text-body text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value={1}>1 verse (Single Day Bundle)</option>
                <option value={3}>3 verses (3-Day Sprint)</option>
                <option value={5}>5 verses (Workweek Batch)</option>
                <option value={7}>7 verses (Full Week Schedule)</option>
              </select>
            </label>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-foreground-secondary">
              Formats to Auto-Generate per Verse
            </span>
            <div className="grid grid-cols-3 gap-2">
              {FORMAT_CHOICES.map((choice) => {
                const active = formats.includes(choice.value);
                return (
                  <button
                    key={choice.value}
                    type="button"
                    onClick={() => toggleFormat(choice.value)}
                    className={cn(
                      "rounded-control border px-3 py-2 text-caption font-medium transition-colors duration-fast",
                      active
                        ? "border-primary bg-primary-muted text-gold"
                        : "border-border bg-background text-foreground-secondary hover:bg-muted",
                    )}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-foreground-secondary">Audience</span>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as BriefAudience)}
                className="rounded-control border border-border bg-background px-3 py-2 text-caption text-foreground"
              >
                {BRIEF_AUDIENCES.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-caption font-medium text-foreground-secondary">Tone</span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as BriefTone)}
                className="rounded-control border border-border bg-background px-3 py-2 text-caption text-foreground"
              >
                {BRIEF_TONES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex items-center gap-2.5 rounded-control border border-border bg-background px-3 py-2.5 text-caption text-foreground">
            <input
              type="checkbox"
              checked={generateVisual}
              onChange={(e) => setGenerateVisual(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span>
              Auto-generate background visual per verse (uses Gemini image model if active, or
              branded editorial SVG backdrop)
            </span>
          </label>

          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunPipeline()}
            className="mt-auto inline-flex items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-caption font-medium text-foreground-on-primary transition-colors duration-fast hover:bg-primary-hover disabled:opacity-50"
          >
            {running ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4" />
            )}
            {running ? "Producing Content Batch…" : "Run Auto-Production Pipeline"}
          </button>
        </div>
      </section>

      {error ? (
        <p className="rounded-control border border-danger-muted bg-danger-muted/40 px-4 py-3 text-caption text-danger">
          {error}
        </p>
      ) : null}

      {result ? (
        <section className="flex flex-col gap-4 rounded-panel border border-primary-muted bg-surface p-4 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success" />
              <div>
                <h2 className="font-display text-h3 text-foreground">
                  Generated {result.summary.itemsCreated} content items across{" "}
                  {result.summary.versesProcessed.length} verse(s)
                </h2>
                <p className="text-caption text-foreground-secondary">
                  Adapter: {result.summary.adapterUsed} · Visuals created:{" "}
                  {result.summary.visualsGenerated}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadBatchJson}
              className="inline-flex items-center gap-2 rounded-control border border-border bg-background px-3.5 py-2 text-caption font-medium text-foreground transition-colors duration-fast hover:bg-muted"
            >
              <Download className="h-4 w-4" />
              Download Batch JSON
            </button>
          </div>

          {result.summary.warnings.length > 0 ? (
            <div className="rounded-control border border-warning/40 bg-warning/10 px-4 py-3 text-caption text-foreground-secondary">
              <p className="font-medium text-gold">Provider fallback notes:</p>
              <ul className="mt-1 list-disc pl-5 text-small">
                {result.summary.warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {result.items.map((item) => (
              <article
                key={item.id}
                className="flex flex-col gap-3 rounded-control border border-border bg-background p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-primary-muted px-2.5 py-0.5 text-small font-medium uppercase text-gold">
                    {item.format}
                  </span>
                  <span className="text-small text-foreground-muted">
                    BG {item.reference.chapter}.{item.reference.verseLabel}
                  </span>
                </div>
                <p className="font-medium text-foreground">{item.title}</p>
                <p className="line-clamp-2 text-caption text-foreground-secondary">
                  {item.keyLearning}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
                  <Link
                    href={studioHref(item)}
                    className="inline-flex items-center gap-1 rounded-control bg-primary px-3 py-1.5 text-small font-medium text-foreground-on-primary hover:bg-primary-hover"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Review & Visuals
                  </Link>
                  <a
                    href={`/api/content/${item.id}/export?format=html`}
                    className="inline-flex items-center gap-1 rounded-control border border-border px-2.5 py-1.5 text-small text-foreground-secondary hover:bg-muted hover:text-foreground"
                  >
                    <Download className="h-3.5 w-3.5" />
                    HTML
                  </a>
                  <a
                    href={`/api/content/${item.id}/export?format=md`}
                    className="inline-flex items-center gap-1 rounded-control border border-border px-2.5 py-1.5 text-small text-foreground-secondary hover:bg-muted hover:text-foreground"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    MD
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
