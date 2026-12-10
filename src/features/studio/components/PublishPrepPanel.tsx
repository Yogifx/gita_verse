"use client";

import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import type { ContentItem } from "@/types/content";
import type { ContentOutput } from "@/types/content-output";
import {
  captionFromOutput,
  contentSummaryFromOutput,
  hashtagsForItem,
  publishDestinationsForFormat,
} from "@/features/studio/lib/creation-status";

type PublishPrepPanelProps = {
  item: ContentItem;
  output: ContentOutput;
};

export function PublishPrepPanel({ item, output }: PublishPrepPanelProps) {
  const [copiedPlatform, setCopiedPlatform] = useState<string | null>(null);
  const caption = captionFromOutput(output);
  const hashtags = hashtagsForItem(item);
  const contentSummary = contentSummaryFromOutput(output);
  const destinations = publishDestinationsForFormat(item.format);

  async function handleCopyCaption(platform: string) {
    const fullText = `${caption}\n\n${hashtags}`.trim();
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedPlatform(platform);
      setTimeout(() => setCopiedPlatform((curr) => (curr === platform ? null : curr)), 2000);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-panel border border-primary-muted bg-surface p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-h3 text-foreground">Ready to publish</h2>
          <p className="mt-1 text-caption text-foreground-secondary">
            Approved for publishing. Copy platform captions or download production files below.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/content/${item.id}/export?format=html`}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-background px-3 py-1.5 text-caption font-medium text-foreground hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" />
            HTML Visual
          </a>
          <a
            href={`/api/content/${item.id}/export?format=md`}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-background px-3 py-1.5 text-caption font-medium text-foreground hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" />
            Script (MD)
          </a>
          <a
            href={`/api/content/${item.id}/export?format=json`}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-background px-3 py-1.5 text-caption font-medium text-foreground hover:bg-muted"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {destinations.map((destination) => {
          const copied = copiedPlatform === destination.platform;
          return (
            <article
              key={destination.platform}
              className="flex flex-col gap-3 rounded-control border border-border bg-background p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-foreground">{destination.label}</p>
                  <p className="mt-0.5 text-caption text-foreground-muted">{destination.format}</p>
                </div>
                <span className="rounded-full bg-success-muted px-2.5 py-1 text-small font-medium text-success">
                  Ready
                </span>
              </div>

              <Meta label="Content" value={contentSummary} />
              <Meta label="Caption" value={caption || "Add a title and close to form the caption."} />
              <Meta label="Hashtags" value={hashtags} />
              <Meta label="Format" value={destination.format} />

              <button
                type="button"
                onClick={() => void handleCopyCaption(destination.platform)}
                className="mt-auto inline-flex items-center justify-center gap-1.5 rounded-control border border-border px-3 py-2 text-caption font-medium text-foreground-secondary transition-colors duration-fast hover:bg-muted hover:text-foreground"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied Caption & Tags" : "Copy Caption & Tags"}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-small font-medium text-foreground-muted">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-caption text-foreground">{value}</p>
    </div>
  );
}
