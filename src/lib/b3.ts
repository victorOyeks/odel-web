import type { BadgeTone } from "@/components/ui/badge";
import type { IconName } from "@/components/ui/icon-names";
import type { ItemKind, ItemStatus, ProgressStatus, RequestStatus } from "./types-b3";

export const KIND_ICON: Record<ItemKind, IconName> = {
  VIDEO: "play_circle",
  AUDIO: "headphones",
  PDF: "picture_as_pdf",
  SLIDES: "picture_as_pdf", // students get the slides as a PDF; the slideshow icon looked like a play button
  NOTES: "description",
  LINK: "link",
  PAGE: "article",
};

export const KIND_LABEL: Record<ItemKind, string> = {
  VIDEO: "Video",
  AUDIO: "Audio",
  PDF: "PDF",
  SLIDES: "Slides",
  NOTES: "Notes",
  LINK: "Link",
  PAGE: "Text page",
};

export const STATUS_TONE: Record<ItemStatus, BadgeTone> = {
  UPLOADING: "info",
  PROCESSING: "warning",
  CONVERTING: "warning",
  READY: "success",
  KEPT_ORIGINAL: "neutral",
  FAILED: "danger",
};

export const PROGRESS_TONE: Record<ProgressStatus, BadgeTone> = {
  ON_TRACK: "success",
  BEHIND: "warning",
  INACTIVE: "danger",
  NOT_STARTED: "neutral",
};

export const REQUEST_TONE_B3: Record<RequestStatus, BadgeTone> = {
  PENDING: "warning",
  APPROVED: "success",
  DECLINED: "danger",
  WITHDRAWN: "neutral",
};

/** Items still being prepared somewhere else: the page re-checks them. */
export const isBusy = (s: ItemStatus) => s === "PROCESSING" || s === "CONVERTING";

/** 422 → "7:02", 3725 → "1:02:05". */
/** "1 min 20 s of 2 min watched" (the backend's Coverage.watchedLabel). */
export function watchedLabel(covered: number, duration?: number | null): string {
  const span = (s: number) => (s < 60 ? `${s} s` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`);
  return `${span(Math.max(0, Math.round(covered)))}${duration ? ` of ${span(Math.round(duration))}` : ""} watched`;
}

/** Set when the player saved progress the open week or course page has not seen: those pages refresh themselves. */
export const PROGRESS_DIRTY = "odel:progress-dirty";

export function clock(seconds: number | null | undefined): string {
  const s = Math.max(0, Math.floor(seconds ?? 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function bytesLabel(n: number | null | undefined): string {
  const v = n ?? 0;
  if (v >= 1024 * 1024 * 1024) return `${(v / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (v >= 1024 * 1024) return `${(v / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(v / 1024))} KB`;
}

/** The kind the API will give an uploaded file (for the upload list's icon before the API answers). */
export function kindOfFile(name: string): ItemKind | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (["mp4", "mov", "m4v", "webm", "mkv", "avi"].includes(ext)) return "VIDEO";
  if (["mp3", "m4a", "aac", "ogg", "wav"].includes(ext)) return "AUDIO";
  if (ext === "pdf") return "PDF";
  if (["pptx", "ppt", "odp"].includes(ext)) return "SLIDES";
  if (["docx", "doc", "odt", "rtf"].includes(ext)) return "NOTES";
  return null;
}

/** Content types some browsers leave empty. */
export function contentTypeOf(file: File): string {
  if (file.type) return file.type;
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  return (
    {
      mkv: "video/x-matroska",
      avi: "video/x-msvideo",
      m4v: "video/x-m4v",
      ppt: "application/vnd.ms-powerpoint",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      odp: "application/vnd.oasis.opendocument.presentation",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      odt: "application/vnd.oasis.opendocument.text",
      rtf: "application/rtf",
      m4a: "audio/mp4",
    }[ext] ?? "application/octet-stream"
  );
}

export const initialsOf = (name: string) => {
  const parts = name.replace(/^(Dr|Prof|Mr|Mrs|Ms)\.?\s+/i, "").split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase();
};
