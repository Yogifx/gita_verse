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

  const slidesMarkup = renderSlidesMarkup(item, sanskrit, transliteration, translation, width, height, bgUrl);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(item.title)} · GitaVerse Studio</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,400&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #05080f;
      color: #F8F5EF;
      font-family: 'Inter', sans-serif;
      padding: 40px 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 40px;
    }
    .canvas-frame {
      position: relative;
      width: ${width}px;
      height: ${height}px;
      max-width: 100%;
      overflow: hidden;
      border-radius: 16px;
      background: radial-gradient(circle at 50% 42%, #1A3359 0%, #0A111F 62%, #05080f 100%);
      border: 1px solid rgba(247, 210, 115, 0.22);
      box-shadow: 0 24px 60px rgba(0,0,0,0.6);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 88px;
    }
    .layer-bg {
      position: absolute;
      inset: 0;
      background-size: cover;
      background-position: center;
      opacity: 0.45;
      animation: slowZoom 18s ease-in-out infinite alternate;
    }
    .layer-overlay {
      position: absolute;
      inset: 0;
      background: linear-gradient(180deg, rgba(10,17,31,0.68) 0%, rgba(10,17,31,0.42) 48%, rgba(5,8,15,0.88) 100%);
    }
    .layer-border {
      position: absolute;
      inset: 32px;
      border: 1px solid rgba(200, 162, 75, 0.28);
      border-radius: 10px;
      pointer-events: none;
    }
    .layer-content {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      gap: 28px;
    }
    .verse-pill {
      display: inline-block;
      align-self: flex-start;
      font-size: 20px;
      letter-spacing: 3px;
      text-transform: uppercase;
      color: #F7D273;
      border: 1px solid rgba(247, 210, 115, 0.35);
      padding: 10px 20px;
      border-radius: 999px;
      background: rgba(10, 17, 31, 0.65);
    }
    .headline {
      font-family: 'Cormorant Garamond', serif;
      font-size: 64px;
      line-height: 1.15;
      font-weight: 600;
      color: #F8F5EF;
    }
    .sanskrit {
      font-family: 'Cormorant Garamond', serif;
      font-size: 38px;
      line-height: 1.5;
      color: #F7D273;
      border-left: 3px solid #C8A24B;
      padding-left: 24px;
    }
    .body-copy {
      font-size: 30px;
      line-height: 1.6;
      color: rgba(248, 245, 239, 0.9);
    }
    .cta-box {
      font-size: 24px;
      color: #F7D273;
      padding-top: 20px;
      border-top: 1px solid rgba(247, 210, 115, 0.2);
    }
    .layer-watermark {
      position: relative;
      z-index: 2;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 20px;
      letter-spacing: 2px;
      text-transform: uppercase;
      color: rgba(247, 210, 115, 0.72);
    }
    @keyframes slowZoom {
      from { transform: scale(1); }
      to { transform: scale(1.06); }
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
  _width: number,
  _height: number,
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
    <div class="layer-border"></div>
    <div class="layer-content">
      <span class="verse-pill">${escapeHtml(refLabel)} · Slide ${idx + 1}/${item.output?.format === "carousel" ? item.output.slides.length : 1}</span>
      <h1 class="headline">${escapeHtml(slide.headline)}</h1>
      ${idx === 0 && sanskrit ? `<blockquote class="sanskrit">${escapeHtml(sanskrit)}</blockquote>` : ""}
      <p class="body-copy">${escapeHtml(slide.body)}</p>
      ${slide.cta ? `<p class="cta-box">${escapeHtml(slide.cta)}</p>` : ""}
    </div>
    <footer class="layer-watermark">
      <span>GitaVerse Studio</span>
      <span>@gitaverse.studio</span>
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
    <div class="layer-border"></div>
    <div class="layer-content">
      <span class="verse-pill">${escapeHtml(refLabel)} · Scene ${idx + 1}</span>
      <h1 class="headline">${escapeHtml(idx === 0 ? item.output?.format === "reel" ? item.output.hook : item.title : scene.onScreenText)}</h1>
      ${idx === 0 && sanskrit ? `<blockquote class="sanskrit">${escapeHtml(sanskrit)}</blockquote>` : ""}
      <p class="body-copy">${escapeHtml(scene.voiceover)}</p>
      ${idx === (item.output?.format === "reel" ? item.output.scenes.length - 1 : 0) ? `<p class="cta-box">${escapeHtml(item.output?.format === "reel" ? item.output.cta : "")}</p>` : ""}
    </div>
    <footer class="layer-watermark">
      <span>GitaVerse Studio · 9:16 Reel Frame</span>
      <span>${escapeHtml(transliteration.slice(0, 48))}${transliteration.length > 48 ? "…" : ""}</span>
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
    <div class="layer-border"></div>
    <div class="layer-content">
      <span class="verse-pill">${escapeHtml(refLabel)}</span>
      <h1 class="headline">${escapeHtml(headline)}</h1>
      ${sanskrit ? `<blockquote class="sanskrit">${escapeHtml(sanskrit)}</blockquote>` : ""}
      <p class="body-copy">${escapeHtml(body)}</p>
      ${cta ? `<p class="cta-box">${escapeHtml(cta)}</p>` : ""}
    </div>
    <footer class="layer-watermark">
      <span>GitaVerse Studio</span>
      <span>@gitaverse.studio</span>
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
