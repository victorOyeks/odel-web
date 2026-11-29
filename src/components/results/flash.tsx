import { Banner } from "@/components/ui/banner";

/** The "done" message an approve or return left in the address (its own row is gone after the re-read). */
export function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const m = typeof sp.done === "string" ? sp.done : null;
  return m ? <Banner tone="success" title={m} /> : null;
}
