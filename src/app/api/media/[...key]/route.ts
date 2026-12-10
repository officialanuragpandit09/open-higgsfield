import { getCloudflareContext } from "@opennextjs/cloudflare";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StoredObject = {
  body: ReadableStream;
  size: number;
  httpMetadata?: { contentType?: string };
  httpEtag?: string;
};
type StoredMetadata = {
  size: number;
  httpMetadata?: { contentType?: string };
  httpEtag?: string;
};
type MediaBucket = {
  head(key: string): Promise<StoredMetadata | null>;
  get(key: string, options?: { range?: { offset: number; length?: number } }): Promise<StoredObject | null>;
};
type RouteContext = { params: Promise<{ key: string[] }> };

export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const { key: segments } = await context.params;
  const key = segments.join("/");
  if (
    !key ||
    key.split("/").length < 2 ||
    key.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    return new Response("Not found", { status: 404 });
  }

  const { env } = await getCloudflareContext({ async: true });
  const bucket = (env as unknown as { MEDIA_BUCKET: MediaBucket }).MEDIA_BUCKET;
  const rangeHeader = request.headers.get("range");
  let object: StoredObject | null;
  let status = 200;
  const headers = new Headers({
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  });

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (!match || (!match[1] && !match[2])) {
      return new Response("Invalid range", { status: 416 });
    }

    const metadata = await bucket.head(key);
    if (!metadata) return new Response("Not found", { status: 404 });
    const size = metadata.size;
    const requestedStart = match[1] ? Number(match[1]) : undefined;
    const requestedEnd = match[2] ? Number(match[2]) : undefined;
    if (
      (requestedStart !== undefined && !Number.isSafeInteger(requestedStart)) ||
      (requestedEnd !== undefined && !Number.isSafeInteger(requestedEnd))
    ) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    }

    let start: number;
    let end: number;
    if (requestedStart === undefined) {
      const suffixLength = requestedEnd!;
      if (suffixLength <= 0) {
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${size}` },
        });
      }
      start = Math.max(size - suffixLength, 0);
      end = size - 1;
    } else {
      start = requestedStart;
      end = Math.min(requestedEnd ?? size - 1, size - 1);
    }

    if (start >= size || end < start) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    }

    object = await bucket.get(key, {
      range: { offset: start, length: end - start + 1 },
    });
    if (!object) return new Response("Not found", { status: 404 });

    status = 206;
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    headers.set("Content-Type", metadata.httpMetadata?.contentType ?? "application/octet-stream");
    if (metadata.httpEtag) headers.set("ETag", metadata.httpEtag);
    return new Response(object.body, { status, headers });
  }

  object = await bucket.get(key);
  if (!object) return new Response("Not found", { status: 404 });
  headers.set("Content-Length", String(object.size));
  headers.set("Content-Type", object.httpMetadata?.contentType ?? "application/octet-stream");
  if (object.httpEtag) headers.set("ETag", object.httpEtag);
  return new Response(object.body, { status, headers });
}
