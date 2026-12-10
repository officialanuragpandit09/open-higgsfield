export async function uploadMedia(file: File): Promise<{ url: string }> {
  const form = new FormData();
  form.set("file", file, file.name);
  const response = await fetch("/api/blob", { method: "POST", body: form });
  const payload = (await response.json().catch(() => null)) as { url?: unknown; error?: unknown } | null;
  if (!response.ok || typeof payload?.url !== "string") {
    const message = typeof payload?.error === "string" ? payload.error : "Media upload failed";
    throw new Error(message);
  }
  return { url: payload.url };
}
