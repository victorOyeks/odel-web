"use client";

import { useRouter } from "next/navigation";
import { InlineSelect } from "@/components/ui/fields";

/** My courses: pick a semester; an earlier (closed) one opens as a read-only archive. */
export function SemesterPicker({ value, options }: { value: string; options: { id: string; label: string }[] }) {
  const router = useRouter();
  return (
    <span className="inline-flex items-center gap-2 text-body text-ink-2">
      Semester
      <InlineSelect label="Semester" value={value} onChange={(id) => router.push(`/courses?semesterId=${encodeURIComponent(id)}`)} className="min-h-12 rounded-md border border-line-strong bg-surface px-3 text-label text-ink md:min-h-10">
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </InlineSelect>
    </span>
  );
}
