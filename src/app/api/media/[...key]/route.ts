import { getCloudflareContext } from "@opennextjs/cloudflare";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type StoredObject = {
  body: ReadableStream;
  size: number;
  httpMetadata?: { contentType?: string };
  httpEtag?: string;
};
type MediaBucket = {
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
    const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
    if (!match) return new Response("Invalid range", { status: 416 });

    const start = Number(match[1]);
    const requestedEnd = match[2] ? Number(match[2]) : undefined;
    if (
      !Number.isSafeInteger(start) ||
      (requestedEnd !== undefined &&
        (!Number.isSafeInteger(requestedEnd) || requestedEnd < start))
    ) {
      return new Response("Invalid range", { status: 416 });
    }

    object = await bucket.get(key, {
      range:
        requestedEnd === undefined
          ? { offset: start }
          : { offset: start, length: requestedEnd - start + 1 },
    });
    if (!object) return new Response("Not found", { status: 404 });

    if (start >= object.size) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${object.size}` },
      });
    }

    const end = Math.min(requestedEnd ?? object.size - 1, object.size - 1);
    if (end < start) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${object.size}` },
      });
    }

    status = 206;
    headers.set("Content-Range", `bytes ${start}-${end}/${object.size}`);
    headers.set("Content-Length", String(end - start + 1));
  } else {
    object = await bucket.get(key);
    if (!object) return new Response("Not found", { status: 404 });
    headers.set("Content-Length", String(object.size));
  }

  headers.set("Content-Type", object.httpMetadata?.contentType ?? "application/octet-stream");
  if (object.httpEtag) headers.set("ETag", object.httpEtag);
  return new Response(object.body, { status, headers });
}
