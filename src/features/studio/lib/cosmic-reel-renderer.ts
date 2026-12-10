import type { MasterBorderStyle, MasterFontStyle, MasterPaletteId, MasterPaletteTokens } from "@/stores/master-theme-store";

export type VisualLayoutMode = "cosmic-sanctuary" | "editorial-card";

export type CosmicRenderInput = {
  width: number;
  height: number;
  elapsedSec: number;
  durationSec: number;
  badge: string;
  headline: string;
  sanskritLines: string[];
  body: string;
  cta?: string;
  showSanskrit: boolean;
  showWatermark: boolean;
  watermarkHandle: string;
  overlayOpacity: number;
  palette: MasterPaletteTokens;
  paletteId: MasterPaletteId;
  fontStyle: MasterFontStyle;
  borderStyle: MasterBorderStyle;
  layoutMode: VisualLayoutMode;
  bgImage: HTMLImageElement | null;
};

const STARDUST_PARTICLES = Array.from({ length: 42 }, (_, idx) => ({
  seedX: ((idx * 173 + 31) % 1000) / 1000,
  seedY: ((idx * 293 + 97) % 1000) / 1000,
  radius: 1.6 + (idx % 4) * 1.15,
  speed: 0.025 + (idx % 5) * 0.012,
  drift: ((idx % 7) - 3) * 0.008,
  phase: (idx * 0.7) % (Math.PI * 2),
}));

/**
 * Renders one frame of GitaVerse's visual canvas at exact 1080p proportions
 * for both real-time preview playback and 1080px PNG / WebM video export.
 */
export function renderGitaVerseFrame(
  ctx: CanvasRenderingContext2D,
  input: CosmicRenderInput,
): void {
  const { width, height, elapsedSec, durationSec } = input;
  const t = Math.max(0, Math.min(1, elapsedSec / Math.max(0.1, durationSec)));

  ctx.save();
  drawBackdropLayer(ctx, input, t);

  if (input.layoutMode === "cosmic-sanctuary") {
    drawCosmicSanctuaryLayers(ctx, input, elapsedSec, t);
  } else {
    drawEditorialCardLayers(ctx, input);
  }

  ctx.restore();
}

function drawBackdropLayer(
  ctx: CanvasRenderingContext2D,
  input: CosmicRenderInput,
  t: number,
): void {
  const { width, height, palette, paletteId, bgImage, overlayOpacity, layoutMode } = input;
  const isLight = paletteId === "aged-parchment";

  // Base atmospheric gradient
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * (layoutMode === "cosmic-sanctuary" ? 0.36 : 0.44),
    40,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.9,
  );
  if (layoutMode === "cosmic-sanctuary" && !isLight) {
    grad.addColorStop(0, "#1A3260");
    grad.addColorStop(0.5, "#0B162F");
    grad.addColorStop(1, "#030712");
  } else {
    grad.addColorStop(0, palette.bgInner);
    grad.addColorStop(1, palette.bgOuter);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle Ken-Burns zoom on the underlying plate/artwork
  if (bgImage && bgImage.width > 0 && bgImage.height > 0) {
    const kenBurns = layoutMode === "cosmic-sanctuary" ? 1 + Math.sin(t * Math.PI) * 0.04 : 1;
    const scale = Math.max(width / bgImage.width, height / bgImage.height) * kenBurns;
    const dw = bgImage.width * scale;
    const dh = bgImage.height * scale;
    ctx.drawImage(bgImage, (width - dw) / 2, (height - dh) / 2, dw, dh);
  }

  // Scrim overlay calibrated to preserve artwork highlights while keeping typography razor sharp
  if (isLight) {
    ctx.fillStyle = `rgba(245, 239, 226, ${Math.min(0.85, overlayOpacity * 0.85)})`;
    ctx.fillRect(0, 0, width, height);
  } else if (layoutMode === "cosmic-sanctuary") {
    const scrim = ctx.createLinearGradient(0, 0, 0, height);
    const alpha = Math.max(0.18, Math.min(0.75, overlayOpacity * 0.72));
    scrim.addColorStop(0, `rgba(4, 9, 20, ${alpha})`);
    scrim.addColorStop(0.38, `rgba(6, 13, 28, ${(alpha * 0.72).toFixed(2)})`);
    scrim.addColorStop(0.72, `rgba(5, 10, 22, ${alpha})`);
    scrim.addColorStop(1, `rgba(3, 6, 14, ${Math.min(0.88, alpha + 0.12).toFixed(2)})`);
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = `rgba(10, 17, 31, ${overlayOpacity})`;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawCosmicSanctuaryLayers(
  ctx: CanvasRenderingContext2D,
  input: CosmicRenderInput,
  elapsedSec: number,
  t: number,
): void {
  const { width, height, palette, paletteId, borderStyle } = input;
  const gold = paletteId === "aged-parchment" ? "#9C6E1F" : "#F7D273";
  const softGold = paletteId === "aged-parchment" ? "#B8862D" : "#E5C168";
  const ivory = paletteId === "aged-parchment" ? "#231B12" : "#F8F5EF";
  const centerX = width / 2;
  const mandalaY = Math.round(height * 0.33);

  // 1. Animated rotating sacred mandala halo behind Devanagari centerpiece
  const mandalaFade = smoothStep(0, 1.1, elapsedSec);
  const pulse = 0.88 + 0.12 * Math.sin(elapsedSec * 1.1);
  ctx.save();
  ctx.globalAlpha = mandalaFade;

  const haloGrad = ctx.createRadialGradient(centerX, mandalaY, 20, centerX, mandalaY, width * 0.36);
  haloGrad.addColorStop(0, "rgba(247, 210, 115, 0.22)");
  haloGrad.addColorStop(0.45, "rgba(200, 162, 75, 0.08)");
  haloGrad.addColorStop(1, "rgba(5, 9, 20, 0)");
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(centerX, mandalaY, width * 0.36, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(centerX, mandalaY);
  ctx.rotate(elapsedSec * 0.035);
  ctx.strokeStyle = softGold;

  [112, 168, 224, 276].forEach((r, idx) => {
    ctx.save();
    ctx.globalAlpha = mandalaFade * (0.24 - idx * 0.04) * pulse;
    ctx.lineWidth = idx % 2 === 0 ? 1.6 : 1.1;
    if (idx % 2 === 1) ctx.setLineDash([6, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * (width / 1080), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  // 16 sacred lotus petals
  const scaleFactor = width / 1080;
  for (let i = 0; i < 16; i += 1) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 8);
    ctx.globalAlpha = mandalaFade * 0.16 * pulse;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, -162 * scaleFactor, 20 * scaleFactor, 62 * scaleFactor, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 2. Sweeping stardust light arcs & rising golden bokeh embers
  drawStardustLayer(ctx, width, height, elapsedSec, t, gold);

  // 3. Delicate ornamental borders & corner filigree
  if (borderStyle !== "none") {
    ctx.save();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = borderStyle === "temple-ornament" ? 1.8 : 1;
    ctx.strokeRect(36 * scaleFactor, 36 * scaleFactor, width - 72 * scaleFactor, height - 72 * scaleFactor);
    if (borderStyle === "temple-ornament") {
      const c = 88 * scaleFactor;
      const m = 36 * scaleFactor;
      ctx.strokeStyle = softGold;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.6;
      [
        [m, m + c, m, m, m + c, m],
        [width - m - c, m, width - m, m, width - m, m + c],
        [m, height - m - c, m, height - m, m + c, height - m],
        [width - m - c, height - m, width - m, height - m, width - m, height - m - c],
      ].forEach(([x1, y1, cx1, cy1, x2, y2]) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(cx1, cy1, x2, y2);
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  // 4. Top header brand lockup + ॐ emblem
  if (input.showWatermark) {
    ctx.save();
    ctx.globalAlpha = smoothStep(0, 0.8, elapsedSec) * 0.92;
    ctx.fillStyle = gold;
    ctx.textAlign = "center";
    ctx.font = `500 ${Math.round(24 * scaleFactor)}px "Cinzel", "Cormorant Garamond", Georgia, serif`;
    drawTrackedCenteredText(
      ctx,
      "GITAVERSE STUDIO",
      centerX,
      Math.round(height * 0.075),
      Math.round(7 * scaleFactor),
    );
    ctx.restore();
  }

  // Sacred ॐ seal positioned right at apex of mandala
  ctx.save();
  ctx.globalAlpha = mandalaFade * 0.92;
  ctx.fillStyle = gold;
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(247, 210, 115, 0.45)";
  ctx.shadowBlur = 16;
  ctx.font = `600 ${Math.round(42 * scaleFactor)}px "Noto Serif Devanagari", "Nirmala UI", Georgia, serif`;
  ctx.fillText("ॐ", centerX, Math.round(mandalaY - 122 * scaleFactor));
  ctx.restore();

  // 5. Crisp Devanagari Sanskrit Shloka (upper-center sacred zone) — progressive line-by-line reveal
  const sanskritLines =
    input.sanskritLines.length > 0 ? input.sanskritLines : [input.headline];
  let englishStartY = Math.round(mandalaY + 32 * scaleFactor);

  if (input.showSanskrit && sanskritLines.length > 0) {
    const lineFontSize =
      height >= 1600
        ? sanskritLines.length > 3
          ? 42
          : 48
        : sanskritLines.length > 3
          ? 36
          : 42;
    const lineStep = Math.round(lineFontSize * 1.48 * scaleFactor);
    const totalHeight = sanskritLines.length * lineStep;
    const startY = Math.round(mandalaY - totalHeight * 0.34);

    ctx.save();
    ctx.textAlign = "center";
    ctx.font = `600 ${Math.round(lineFontSize * scaleFactor)}px "Noto Serif Devanagari", "Nirmala UI", "Cormorant Garamond", Georgia, serif`;
    ctx.shadowColor = "rgba(180, 130, 38, 0.55)";
    ctx.shadowBlur = 18;

    sanskritLines.forEach((line, idx) => {
      const revealStart = 0.8 + idx * 0.72;
      const alpha = smoothStep(revealStart, revealStart + 0.85, elapsedSec);
      const liftY = (1 - alpha) * 14 * scaleFactor;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = gold;
      ctx.fillText(line.trim(), centerX, startY + idx * lineStep + liftY);
    });
    ctx.restore();

    englishStartY = startY + sanskritLines.length * lineStep + Math.round(46 * scaleFactor);
  }

  // Subtle horizontal golden divider above English teaching
  const dividerAlpha = smoothStep(2.6, 3.6, elapsedSec);
  ctx.save();
  ctx.globalAlpha = dividerAlpha * 0.55;
  const divGrad = ctx.createLinearGradient(centerX - 180 * scaleFactor, 0, centerX + 180 * scaleFactor, 0);
  divGrad.addColorStop(0, "rgba(247, 210, 115, 0)");
  divGrad.addColorStop(0.5, gold);
  divGrad.addColorStop(1, "rgba(247, 210, 115, 0)");
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(centerX - 180 * scaleFactor, englishStartY - 26 * scaleFactor);
  ctx.lineTo(centerX + 180 * scaleFactor, englishStartY - 26 * scaleFactor);
  ctx.stroke();
  ctx.restore();

  // 6. Clean, non-overlapping English meaning / headline & CTA below the divider
  const englishAlpha = smoothStep(3.3, 4.4, elapsedSec);
  const englishLift = (1 - englishAlpha) * 18 * scaleFactor;
  ctx.save();
  ctx.globalAlpha = englishAlpha;
  ctx.textAlign = "center";

  // Headline / Title line
  ctx.fillStyle = gold;
  ctx.font = `600 ${Math.round(30 * scaleFactor)}px "Cormorant Garamond", Georgia, serif`;
  let cursorY = drawCenteredWrappedText(
    ctx,
    input.headline,
    centerX,
    englishStartY + 12 * scaleFactor + englishLift,
    width - 210 * scaleFactor,
    Math.round(38 * scaleFactor),
    2,
  );

  // Translation / Body text (left-safe from lower-right Krishna rim highlight via generous bottom margin)
  cursorY += Math.round(42 * scaleFactor);
  ctx.fillStyle = ivory;
  ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
  ctx.shadowBlur = 14;
  ctx.font = `500 ${Math.round(32 * scaleFactor)}px "Cormorant Garamond", Georgia, serif`;
  cursorY = drawCenteredWrappedText(
    ctx,
    input.body,
    centerX,
    cursorY,
    width - 220 * scaleFactor,
    Math.round(44 * scaleFactor),
    4,
  );

  // Scripture reference pill + CTA cleanly in lower-left/center safe zone
  const footerAlpha = smoothStep(5.2, 6.2, elapsedSec);
  ctx.globalAlpha = footerAlpha * 0.9;
  ctx.fillStyle = softGold;
  ctx.font = `500 ${Math.round(21 * scaleFactor)}px Inter, sans-serif`;
  const bottomY = Math.round(height - (height >= 1600 ? 118 : 92) * scaleFactor);
  ctx.fillText(input.badge.toUpperCase(), centerX, bottomY);

  if (input.cta) {
    ctx.globalAlpha = footerAlpha * 0.78;
    ctx.fillStyle = ivory;
    ctx.font = `400 ${Math.round(20 * scaleFactor)}px Inter, sans-serif`;
    ctx.fillText(input.cta, centerX, bottomY + Math.round(32 * scaleFactor));
  }
  ctx.restore();
}

function drawStardustLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsedSec: number,
  t: number,
  gold: string,
): void {
  const scaleFactor = width / 1080;

  // Two gentle golden orbital light sweeps
  ctx.save();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.6 * scaleFactor;
  ctx.globalAlpha = 0.24 + 0.1 * Math.sin(elapsedSec * 0.8);
  ctx.beginPath();
  ctx.moveTo(-40, height * 0.13);
  ctx.quadraticCurveTo(width * 0.48, height * 0.02 + Math.sin(t * Math.PI) * 18, width + 40, height * 0.24);
  ctx.stroke();

  ctx.globalAlpha = 0.2 + 0.08 * Math.cos(elapsedSec * 0.7);
  ctx.beginPath();
  ctx.moveTo(-40, height * 0.79);
  ctx.quadraticCurveTo(width * 0.36, height * 0.89 - Math.sin(t * Math.PI) * 16, width + 40, height * 0.68);
  ctx.stroke();
  ctx.restore();

  // Floating golden stardust bokeh particles
  ctx.save();
  for (const p of STARDUST_PARTICLES) {
    const px = ((p.seedX + p.drift * elapsedSec + 1) % 1) * width;
    const py = ((p.seedY - p.speed * elapsedSec + 1) % 1) * height;
    const twinkle = 0.22 + 0.52 * (0.5 + 0.5 * Math.sin(elapsedSec * 2.2 + p.phase));

    ctx.globalAlpha = twinkle;
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(px, py, p.radius * scaleFactor, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawEditorialCardLayers(
  ctx: CanvasRenderingContext2D,
  input: CosmicRenderInput,
): void {
  const { width, height, palette, fontStyle, borderStyle } = input;
  if (borderStyle !== "none") {
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = borderStyle === "temple-ornament" ? 2 : 1;
    ctx.strokeRect(36, 36, width - 72, height - 72);
    if (borderStyle === "temple-ornament") {
      ctx.strokeRect(48, 48, width - 96, height - 96);
    }
  }

  const headlineFont = fontStyle === "editorial-serif" ? "Georgia, serif" : "Inter, sans-serif";
  ctx.fillStyle = palette.accent;
  ctx.font = "600 24px Inter, sans-serif";
  ctx.fillText(input.badge.toUpperCase(), 88, 128);

  ctx.fillStyle = palette.textPrimary;
  ctx.font = `600 60px ${headlineFont}`;
  let cursorY = drawLeftWrappedText(ctx, input.headline, 88, 220, width - 176, 74, 4);

  if (input.showSanskrit && input.sanskritLines.length > 0) {
    cursorY += 36;
    ctx.fillStyle = palette.accent;
    ctx.font = '500 34px "Noto Serif Devanagari", Georgia, serif';
    cursorY = drawLeftWrappedText(
      ctx,
      input.sanskritLines.join(" "),
      112,
      cursorY,
      width - 200,
      48,
      4,
    );
  }

  cursorY += 40;
  ctx.fillStyle = palette.textPrimary;
  ctx.font = "400 32px Inter, sans-serif";
  drawLeftWrappedText(ctx, input.body, 88, cursorY, width - 176, 48, 8);

  if (input.cta) {
    ctx.fillStyle = palette.accent;
    ctx.font = "500 26px Inter, sans-serif";
    drawLeftWrappedText(ctx, input.cta, 88, height - 180, width - 176, 36, 2);
  }

  if (input.showWatermark) {
    ctx.fillStyle = palette.accent;
    ctx.font = "500 22px Inter, sans-serif";
    ctx.fillText("GITAVERSE STUDIO", 88, height - 76);
    ctx.fillText(input.watermarkHandle || "@gitaverse.studio", width - 310, height - 76);
  }
}

export function splitSanskritLines(sanskrit: string): string[] {
  const cleaned = sanskrit
    .replace(/\r/g, "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (cleaned.length >= 2) return cleaned.slice(0, 4);

  // Split single-line Sanskrit cleanly around danda markers if present
  const single = cleaned[0] ?? "";
  if (!single) return [];
  const dandaSplit = single
    .split(/(?<=[।॥])/u)
    .map((s) => s.trim())
    .filter(Boolean);
  return dandaSplit.length >= 2 ? dandaSplit.slice(0, 4) : [single];
}

function smoothStep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function drawTrackedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  trackingPx: number,
): void {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * trackingPx;
  let x = centerX - totalWidth / 2;
  ctx.save();
  ctx.textAlign = "left";
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, x, y);
    x += widths[idx] + trackingPx;
  });
  ctx.restore();
}

function drawCenteredWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let line = "";
  let y = startY;
  let lineCount = 0;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lineCount += 1;
      if (lineCount >= maxLines) {
        ctx.fillText(`${line}…`, centerX, y);
        return y;
      }
      ctx.fillText(line, centerX, y);
      line = words[i];
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, centerX, y);
  }
  return y;
}

function drawLeftWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let line = "";
  let y = startY;
  let lineCount = 0;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lineCount += 1;
      if (lineCount >= maxLines) {
        ctx.fillText(`${line}…`, x, y);
        return y;
      }
      ctx.fillText(line, x, y);
      line = words[i];
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
  }
  return y;
}
