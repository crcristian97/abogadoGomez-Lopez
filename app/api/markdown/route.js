import TurndownService from "turndown";

// Markdown para agentes. middleware reescribe a esta ruta cuando el request pide
// Accept: text/markdown, pasando la página en x-md-path. Se trae el HTML renderizado
// (x-md-bypass evita el loop), se saca el chrome y se convierte a Markdown.

const SITE = "https://www.estudiodeabogadosgomezlopez.com.ar";

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  hr: "---",
});
turndown.remove(["script", "style", "noscript", "iframe", "video", "form", "button", "input", "select", "textarea"]);

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(text = "") {
  return text
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, name) => ENTITIES[name])
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .trim();
}

function metaContent(html, name) {
  const match = html.match(new RegExp(`<meta name="${name}" content="([^"]*)"`, "i"));
  return match ? decode(match[1]) : "";
}

function invalidPath(path) {
  return (
    !path.startsWith("/") ||
    path.includes("..") ||
    path.length > 300 ||
    /^\/(api|_next|admin|checkout|carrito|cart|login|account)(\/|$)/.test(path) ||
    path.includes("playbook-anuncios") ||
    path.startsWith("/reporting-")
  );
}

export async function GET(request) {
  const { origin } = new URL(request.url);
  const path = request.headers.get("x-md-path") || "/";
  const plain = { "Content-Type": "text/plain; charset=utf-8" };

  if (invalidPath(path)) {
    return new Response("Not found", { status: 404, headers: plain });
  }

  let upstream;
  try {
    upstream = await fetch(new URL(path, origin), {
      headers: { Accept: "text/html", "x-md-bypass": "1" },
    });
  } catch {
    return new Response("Upstream error", { status: 502, headers: plain });
  }
  if (!upstream.ok) {
    return new Response("Not found", { status: upstream.status, headers: plain });
  }

  const html = await upstream.text();
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const description = metaContent(html, "description");
  const canonical = html.match(/<link rel="canonical" href="([^"]*)"/i)?.[1] ?? `${SITE}${path}`;

  // Suspense/streamed content lives outside <main>: convert the body minus chrome and scripts.
  const bodyHtml = html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? html;
  const content = bodyHtml
    .replace(/<(script|style|noscript|svg|header|footer|nav|template)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/Loading\.\.\./g, "");

  // Marquees repeat phrases back to back: collapse runs. Repeated short lines keep one copy.
  const seen = new Set();
  const body = turndown
    .turndown(content)
    .split("\n")
    .map((line) => line.replace(/(.{8,}?)\1+/g, "$1"))
    .filter((line) => {
      const text = line.trim();
      if (!text || text.startsWith("#") || text.length > 80) return true;
      if (seen.has(text)) return false;
      seen.add(text);
      return true;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .replace(/\]\((\/(?!\/))/g, `](${SITE}/`);

  const markdown = [`# ${title}`, "", description ? `> ${description}` : "", "", `Source: ${canonical}`, "", body, ""].join("\n");

  return new Response(markdown, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "x-markdown-tokens": String(Math.ceil(markdown.length / 4)),
      Vary: "Accept",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
