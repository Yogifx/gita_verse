import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/api/http";
import { requireUser } from "@/server/auth/session";
import { getContentItem } from "@/server/repositories/content.repository";
import { getVerseCitationByAddress } from "@/server/repositories/knowledge.repository";
import type { ContentItem } from "@/types/content";
import type { ContentOutput } from "@/types/content-output";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const item = await getContentItem(id, user.id);

    const search = request.nextUrl.searchParams;
    const format = (search.get("format") ?? "html").toLowerCase();
    const download = search.get("download") !== "0";

    let sanskrit = item.shloka;
    let transliteration = item.transliteration;
    let translation = item.meaning;

    if ((!sanskrit || !transliteration) && item.reference.chapter > 0) {
      const verseNum = Number(item.reference.verseLabel);
      if (!Number.isNaN(verseNum) && verseNum > 0) {
        try {
          const citation = await getVerseCitationByAddress(
            `${item.reference.chapter}.${verseNum}`,
          );
          sanskrit = sanskrit || citation.sanskrit;
          transliteration = transliteration || citation.transliteration || "";
          translation = translation || citation.translation || "";
        } catch {
          // Keep existing item fields if verse lookup fails
        }
      }
    }

    const safeSlug = `gitaverse-bg-${item.reference.chapter}-${item.reference.verseLabel}-${item.format}`
      .replace(/[^a-z0-9-_]+/gi, "-")
      .toLowerCase();

    if (format === "json") {
      const payload = JSON.stringify(
        {
          id: item.id,
          title: item.title,
          format: item.format,
          reference: item.reference,
          sanskrit,
          transliteration,
          meaning: translation,
          keyLearning: item.keyLearning,
          visualUrl: item.visualUrl,
          output: item.output,
          platforms: item.platforms,
        },
        null,
        2,
      );
      return new NextResponse(payload, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          ...(download ? { "Content-Disposition": `attachment; filename="${safeSlug}.json"` } : {}),
        },
      });
    }

    if (format === "md" || format === "markdown") {
      const md = buildMarkdownExport(item, sanskrit, transliteration, translation);
      return new NextResponse(md, {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          ...(download ? { "Content-Disposition": `attachment; filename="${safeSlug}.md"` } : {}),
        },
      });
    }

    const origin = request.nextUrl.origin;
    const html = buildStandaloneVisualHtml(item, sanskrit, transliteration, translation, origin);
    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        ...(download ? { "Content-Disposition": `attachment; filename="${safeSlug}.html"` } : {}),
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

function buildMarkdownExport(
  item: ContentItem,
  sanskrit: string,
  transliteration: string,
  translation: string,
): string {
  const lines: string[] = [
    `# ${item.title}`,
    "",
    `- **Format:** ${item.format.toUpperCase()}`,
    `- **Scripture:** Bhagavad Gita ${item.reference.chapter}.${item.reference.verseLabel} (${item.reference.chapterTitle})`,
    `- **Status:** ${item.status}`,
    "",
  ];

  if (sanskrit) {
    lines.push("## Sanskrit", "", `> ${sanskrit.replace(/\n/g, "  \n> ")}`, "");
  }
  if (transliteration) {
    lines.push("## IAST Transliteration", "", `*${transliteration}*`, "");
  }
  if (translation) {
    lines.push("## Meaning", "", translation, "");
  }
  if (item.output) {
    lines.push("## Generated Production Script", "", formatOutputMarkdown(item.output));
  }
  return lines.join("\n");
}

function formatOutputMarkdown(output: ContentOutput): string {
  if (output.format === "reel") {
    const scenes = output.scenes
      .map(
        (scene, idx) =>
          `### Scene ${idx + 1}\n- **On-Screen Text:** ${scene.onScreenText}\n- **Voiceover:** ${scene.voiceover}\n- **Visual Direction:** ${scene.visualDirection}`,
      )
      .join("\n\n");
    return `**Hook:** ${output.hook}\n\n${scenes}\n\n**Closing:** ${output.closing}\n\n**CTA:** ${output.cta}\n`;
  }
  if (output.format === "carousel") {
    return output.slides
      .map(
        (slide, idx) =>
          `### Slide ${idx + 1} (${slide.role})\n- **Headline:** ${slide.headline}\n- **Body:** ${slide.body}${slide.visualDirection ? `\n- **Visual Direction:** ${slide.visualDirection}` : ""}${slide.cta ? `\n- **CTA:** ${slide.cta}` : ""}`,
      )
      .join("\n\n");
  }
  return `**Headline:** ${output.headline}\n\n**Key Message:** ${output.keyMessage ?? ""}\n\n**Body:**\n${output.body}\n\n**Visual Direction:** ${output.visualDirection ?? ""}\n\n**CTA:** ${output.cta}\n`;
}

function buildStandaloneVisualHtml(
  item: ContentItem,
  sanskrit: string,
  transliteration: string,
  translation: string,
  origin: string,
): string {
  const isReel = item.format === "reel";
  const width = 1080;
  const height = isReel ? 1920 : item.format === "carousel" ? 1350 : 1080;
  const bgUrl = item.visualUrl
    ? item.visualUrl.startsWith("http")
      ? item.visualUrl
      : `${origin}${item.visualUrl}`
    : "";

  const slidesMarkup = renderSlidesMarkup(item, sanskrit, transliteration, translation, bgUrl);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(item.title)} · GitaVerse Studio</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,400&family=Inter:wght@400;500;600&family=Noto+Serif+Devanagari:wght@500;600&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #030712;
      color: #F8F5EF;
      font-family: 'Inter', sans-serif;
      padding: 40px 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 48px;
    }
    .canvas-frame {
      position: relative;
      width: ${width}px;
      height: ${height}px;
      max-width: 100%;
      overflow: hidden;
      border-radius: 18px;
      background: radial-gradient(circle at 50% 36%, #1A3260 0%, #0B162F 54%, #030712 100%);
      border: 1px solid rgba(247, 210, 115, 0.28);
      box-shadow: 0 28px 72px rgba(0, 0, 0, 0.7);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      padding: 84px 92px;
      text-align: center;
    }
    .layer-bg {
      position: absolute;
      inset: 0;
      background-size: cover;
      background-position: center;
      opacity: 0.72;
      animation: slowZoom 14s ease-in-out infinite alternate;
    }
    .layer-overlay {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(4,9,20,0.45) 0%, rgba(6,13,28,0.28) 42%, rgba(3,6,14,0.78) 100%);
    }
    .layer-mandala {
      position: absolute;
      left: 50%;
      top: 33%;
      width: 560px;
      height: 560px;
      margin-left: -280px;
      margin-top: -280px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(247,210,115,0.22) 0%, rgba(200,162,75,0.06) 45%, transparent 72%);
      border: 1px dashed rgba(247, 210, 115, 0.22);
      pointer-events: none;
      animation: slowSpin 48s linear infinite;
    }
    .layer-border {
      position: absolute;
      inset: 34px;
      border: 1px solid rgba(200, 162, 75, 0.32);
      border-radius: 12px;
      pointer-events: none;
    }
    .layer-header {
      position: relative;
      z-index: 2;
      font-family: 'Cinzel', 'Cormorant Garamond', serif;
      font-size: 24px;
      letter-spacing: 0.35em;
      color: #F7D273;
      text-transform: uppercase;
      opacity: 0;
      animation: fadeUp 1s ease forwards 0.1s;
    }
    .layer-content {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 28px;
      max-width: 860px;
    }
    .om-crest {
      font-family: 'Noto Serif Devanagari', serif;
      font-size: 46px;
      color: #F7D273;
      text-shadow: 0 0 22px rgba(247, 210, 115, 0.45);
      opacity: 0;
      animation: fadeUp 1s ease forwards 0.35s;
    }
    .sanskrit {
      font-family: 'Noto Serif Devanagari', 'Cormorant Garamond', serif;
      font-size: ${isReel ? "46px" : "40px"};
      line-height: 1.55;
      color: #F7D273;
      text-shadow: 0 2px 18px rgba(180, 130, 38, 0.48);
      white-space: pre-line;
      opacity: 0;
      animation: fadeUp 1.1s ease forwards 0.8s;
    }
    .gold-rule {
      width: 280px;
      height: 1px;
      background: linear-gradient(90deg, transparent, #F7D273, transparent);
      opacity: 0;
      animation: fadeUp 0.9s ease forwards 1.6s;
    }
    .headline {
      font-family: 'Cormorant Garamond', serif;
      font-size: 38px;
      line-height: 1.25;
      font-weight: 600;
      color: #F7D273;
      opacity: 0;
      animation: fadeUp 1s ease forwards 1.9s;
    }
    .body-copy {
      font-family: 'Cormorant Garamond', serif;
      font-size: 34px;
      line-height: 1.5;
      color: rgba(248, 245, 239, 0.94);
      text-shadow: 0 2px 16px rgba(0,0,0,0.68);
      opacity: 0;
      animation: fadeUp 1s ease forwards 2.2s;
    }
    .layer-footer {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
      opacity: 0;
      animation: fadeUp 1s ease forwards 2.7s;
    }
    .verse-pill {
      font-size: 20px;
      letter-spacing: 3px;
      text-transform: uppercase;
      color: #E5C168;
    }
    .cta-box {
      font-size: 21px;
      color: rgba(248, 245, 239, 0.82);
    }
    @keyframes slowZoom {
      from { transform: scale(1); }
      to { transform: scale(1.06); }
    }
    @keyframes slowSpin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes fadeUp {
      from { opacity: 0; transform: translateY(14px); }
      to { opacity: 1; transform: translateY(0); }
    }
  </style>
</head>
<body data-gdce-motion-ready="true" data-gitaverse-format="${escapeHtml(item.format)}">
  ${slidesMarkup}
</body>
</html>`;
}

function renderSlidesMarkup(
  item: ContentItem,
  sanskrit: string,
  transliteration: string,
  translation: string,
  bgUrl: string,
): string {
  const refLabel = `Bhagavad Gita ${item.reference.chapter}.${item.reference.verseLabel}`;
  const bgStyle = bgUrl ? `style="background-image: url('${escapeHtml(bgUrl)}')"` : "";

  if (item.output?.format === "carousel") {
    return item.output.slides
      .map(
        (slide, idx) => `
  <section class="canvas-frame" data-slide="${idx + 1}" data-role="${escapeHtml(slide.role)}">
    <div class="layer-bg" ${bgStyle}></div>
    <div class="layer-overlay"></div>
    <div class="layer-mandala"></div>
    <div class="layer-border"></div>
    <header class="layer-header">GitaVerse Studio</header>
    <div class="layer-content">
      <div class="om-crest">ॐ</div>
      ${idx === 0 && sanskrit ? `<blockquote class="sanskrit">${escapeHtml(sanskrit)}</blockquote><div class="gold-rule"></div>` : ""}
      <h1 class="headline">${escapeHtml(slide.headline)}</h1>
      <p class="body-copy">${escapeHtml(slide.body)}</p>
    </div>
    <footer class="layer-footer">
      <span class="verse-pill">${escapeHtml(refLabel)} · Slide ${idx + 1}/${item.output?.format === "carousel" ? item.output.slides.length : 1}</span>
      ${slide.cta ? `<p class="cta-box">${escapeHtml(slide.cta)}</p>` : `<p class="cta-box">@gitaverse.studio</p>`}
    </footer>
  </section>`,
      )
      .join("\n");
  }

  if (item.output?.format === "reel") {
    return item.output.scenes
      .map(
        (scene, idx) => `
  <section class="canvas-frame" data-scene="${idx + 1}">
    <div class="layer-bg" ${bgStyle}></div>
    <div class="layer-overlay"></div>
    <div class="layer-mandala"></div>
    <div class="layer-border"></div>
    <header class="layer-header">GitaVerse Studio</header>
    <div class="layer-content">
      <div class="om-crest">ॐ</div>
      ${idx === 0 && sanskrit ? `<blockquote class="sanskrit">${escapeHtml(sanskrit)}</blockquote><div class="gold-rule"></div>` : ""}
      <h1 class="headline">${escapeHtml(idx === 0 ? item.output?.format === "reel" ? item.output.hook : item.title : scene.onScreenText)}</h1>
      <p class="body-copy">${escapeHtml(scene.voiceover)}</p>
    </div>
    <footer class="layer-footer">
      <span class="verse-pill">${escapeHtml(refLabel)} · Scene ${idx + 1}</span>
      ${idx === (item.output?.format === "reel" ? item.output.scenes.length - 1 : 0) ? `<p class="cta-box">${escapeHtml(item.output?.format === "reel" ? item.output.cta : "")}</p>` : `<p class="cta-box">${escapeHtml(transliteration.slice(0, 52))}${transliteration.length > 52 ? "…" : ""}</p>`}
    </footer>
  </section>`,
      )
      .join("\n");
  }

  const headline = item.output?.format === "post" ? item.output.headline : item.title;
  const body = item.output?.format === "post" ? item.output.body : translation || item.meaning;
  const cta = item.output?.format === "post" ? item.output.cta : item.keyLearning;

  return `
  <section class="canvas-frame">
    <div class="layer-bg" ${bgStyle}></div>
    <div class="layer-overlay"></div>
    <div class="layer-mandala"></div>
    <div class="layer-border"></div>
    <header class="layer-header">GitaVerse Studio</header>
    <div class="layer-content">
      <div class="om-crest">ॐ</div>
      ${sanskrit ? `<blockquote class="sanskrit">${escapeHtml(sanskrit)}</blockquote><div class="gold-rule"></div>` : ""}
      <h1 class="headline">${escapeHtml(headline)}</h1>
      <p class="body-copy">${escapeHtml(body)}</p>
    </div>
    <footer class="layer-footer">
      <span class="verse-pill">${escapeHtml(refLabel)}</span>
      ${cta ? `<p class="cta-box">${escapeHtml(cta)}</p>` : `<p class="cta-box">@gitaverse.studio</p>`}
    </footer>
  </section>`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
