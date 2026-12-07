import { NextResponse } from "next/server";

// True when the client asks for text/markdown with q > 0 (browsers send text/html, never this).
function wantsMarkdown(request) {
  const accept = request.headers.get("accept") ?? "";
  return accept.split(",").some((part) => {
    const [type, ...params] = part.trim().split(";");
    if (type.trim().toLowerCase() !== "text/markdown") return false;
    const q = params.find((p) => p.trim().startsWith("q="));
    return !q || Number(q.trim().slice(2)) > 0;
  });
}

export function middleware(request) {
  // Agents asking for Markdown get the page converted by /api/markdown (x-md-bypass stops the loop).
  if (!request.headers.get("x-md-bypass") && wantsMarkdown(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/api/markdown";
    url.search = "";
    const headers = new Headers(request.headers);
    headers.set("x-md-path", request.nextUrl.pathname);
    return NextResponse.rewrite(url, { request: { headers } });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
