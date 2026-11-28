"use client";

import type { UploadInfo } from "./types-b3";

export interface UploadHandle {
  done: Promise<void>;
  abort: () => void;
}

function xsrf(): string | null {
  const m = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/**
 * Sends the file where the API said: a signed storage link (`PUT`, documents and audio; the fake video host in dev) or
 * Bunny Stream's TUS endpoint (`TUS`, videos). Nothing passes through our API. TUS is resumable: tus-js-client keeps the
 * upload's address in localStorage, retries when the connection drops and carries on from where it stopped, also after
 * the laptop was closed and the same file is chosen again.
 */
export function startUpload(upload: UploadInfo, file: File, onProgress: (sent: number, total: number) => void): UploadHandle {
  if (upload.protocol === "TUS") return tusUpload(upload, file, onProgress);
  const xhr = new XMLHttpRequest();
  const done = new Promise<void>((resolve, reject) => {
    xhr.open(upload.method ?? "PUT", upload.url);
    const headers = { ...(upload.headers ?? {}) };
    if (!Object.keys(headers).some((h) => h.toLowerCase() === "content-type") && file.type) headers["Content-Type"] = file.type;
    // Same-origin dev links go through our /api proxy, which wants the CSRF header; signed R2 links must not get extra headers.
    if (upload.url.startsWith("/")) {
      const t = xsrf();
      if (t) headers["X-XSRF-TOKEN"] = t;
    }
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => onProgress(e.loaded, e.lengthComputable ? e.total : file.size);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`status ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("network"));
    xhr.onabort = () => reject(new Error("aborted"));
    xhr.send(file);
  });
  return { done, abort: () => xhr.abort() };
}

function tusUpload(upload: Extract<UploadInfo, { protocol: "TUS" }>, file: File, onProgress: (sent: number, total: number) => void): UploadHandle {
  let abort = () => {};
  const done = (async () => {
    const tus = await import("tus-js-client");
    await new Promise<void>((resolve, reject) => {
      const u = new tus.Upload(file, {
        endpoint: upload.endpoint,
        headers: upload.headers,
        metadata: { filename: file.name, filetype: file.type || "video/mp4", ...(upload.metadata ?? {}) },
        // Keep trying for about ten minutes while the connection comes back.
        retryDelays: [0, 3000, 5000, 10000, 20000, 30000, 60000, 60000, 60000, 60000, 60000, 60000, 60000],
        // The video host keeps only whole chunks: a chunk cut off by a dropped connection is sent again from its start. Small
        // chunks (a twentieth of the file, 256 KB to 5 MB) mean a resume loses at most that much on a slow mobile line.
        chunkSize: Math.min(5 * 1024 * 1024, Math.max(256 * 1024, Math.ceil(file.size / 20))),
        // One fingerprint per video and file: a new video (after "Upload again") never resumes the old one's upload.
        fingerprint: async (f: File) => ["odel-tus", upload.headers.VideoId ?? "", f.name, f.size, f.lastModified].join("|"),
        storeFingerprintForResuming: true,
        removeFingerprintOnSuccess: true,
        onProgress: (sent, total) => onProgress(sent, total),
        onSuccess: () => resolve(),
        onError: (e) => reject(e),
      });
      abort = () => {
        void u.abort();
        reject(new Error("aborted"));
      };
      u.findPreviousUploads()
        .then((previous) => {
          if (previous[0]) u.resumeFromPreviousUpload(previous[0]);
          u.start();
        })
        .catch(() => u.start());
    });
  })();
  return { done, abort: () => abort() };
}
