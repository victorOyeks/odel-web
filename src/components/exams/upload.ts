"use client";

import { api } from "@/lib/api/client";
import type { UploadLink } from "@/lib/types-b5";

/**
 * B5 uploads: ask for a link (`{fileName, size}` → `{key, url, method, headers}`), PUT the file straight into storage.
 * Returns the storage key or a message that says what to do next.
 */
export async function putFile(linkPath: string, file: File): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  const t = await api<UploadLink & { uploadUrl?: string }>("POST", linkPath, { fileName: file.name, size: file.size, contentType: file.type || undefined });
  if (!t.ok) return { ok: false, message: t.error.fields?.fileName ?? t.error.fields?.file ?? t.error.message ?? "We could not start the upload. Try again." };
  try {
    const put = await fetch(t.data.url ?? t.data.uploadUrl ?? "", { method: t.data.method ?? "PUT", headers: t.data.headers, body: file });
    if (!put.ok) throw new Error(String(put.status));
  } catch {
    return { ok: false, message: "The upload did not finish. Check your connection and try again." };
  }
  return { ok: true, key: t.data.key };
}
