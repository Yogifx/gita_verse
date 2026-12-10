"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { PanelRightClose, Sparkles, Wand2 } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import type { AiProviderStatus } from "@/lib/ai/generation-env";
import { useShellStore } from "@/stores/shell-store";

export function PropertiesPanel() {
  const propertiesOpen = useShellStore((s) => s.propertiesOpen);
  const toggleProperties = useShellStore((s) => s.toggleProperties);
  const theme = useShellStore((s) => s.theme);
  const [aiStatus, setAiStatus] = useState<AiProviderStatus | null>(null);

  useEffect(() => {
    if (!propertiesOpen) return;
    void apiGet<AiProviderStatus>("/api/ai/status")
      .then(setAiStatus)
      .catch(() => setAiStatus(null));
  }, [propertiesOpen]);

  return (
    <AnimatePresence initial={false}>
      {propertiesOpen ? (
        <motion.aside
          key="properties-panel"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 280, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.2, 0, 0, 1] }}
          className="hidden shrink-0 overflow-hidden border-l border-border bg-surface md:block"
          aria-label="Properties Panel"
        >
          <div className="flex h-full w-[280px] flex-col">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <h2 className="text-caption font-medium text-foreground">
                Studio Inspector
              </h2>
              <button
                type="button"
                onClick={toggleProperties}
                className="rounded-control p-2 text-foreground-secondary transition-colors duration-fast hover:bg-muted hover:text-foreground"
                aria-label="Collapse properties panel"
              >
                <PanelRightClose className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 text-caption">
              <div className="rounded-control border border-border bg-background p-3">
                <p className="text-small font-medium uppercase tracking-wider text-foreground-muted">
                  AI Provider
                </p>
                <p className="mt-1 font-medium text-gold uppercase">
                  {aiStatus ? aiStatus.activeAdapter : "Checking…"}
                </p>
                <p className="mt-1 text-small text-foreground-secondary">
                  {aiStatus?.note ?? "Loading engine status…"}
                </p>
              </div>

              <div className="rounded-control border border-border bg-background p-3">
                <p className="text-small font-medium uppercase tracking-wider text-foreground-muted">
                  Master Theme (GDCE)
                </p>
                <ul className="mt-2 space-y-1 text-small text-foreground-secondary">
                  <li>Mode: {theme}</li>
                  <li>Display: Cormorant Garamond</li>
                  <li>UI: Outfit / Inter</li>
                  <li>Palette: Deep Indigo · Antique Gold</li>
                </ul>
              </div>

              <div className="flex flex-col gap-2">
                <p className="text-small font-medium uppercase tracking-wider text-foreground-muted">
                  Quick Launch
                </p>
                <Link
                  href="/studio/auto"
                  className="inline-flex items-center gap-2 rounded-control bg-primary px-3 py-2 text-caption font-medium text-foreground-on-primary hover:bg-primary-hover"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  Auto Batch Pipeline
                </Link>
                <Link
                  href="/studio/create"
                  className="inline-flex items-center gap-2 rounded-control border border-border bg-background px-3 py-2 text-caption font-medium text-foreground hover:bg-muted"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Create from Any Verse
                </Link>
              </div>
            </div>
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  );
}
