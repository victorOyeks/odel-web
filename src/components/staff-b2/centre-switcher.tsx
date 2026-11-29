import "server-only";
import { apiGet } from "@/lib/api/server";
import { ChipLinks } from "@/components/ui/nav-bits";

export interface MyCentre {
  id: string;
  name: string;
  code: string;
}

/** The signed-in coordinator's centres (academic staffing); empty for any other role. */
export async function myCentres(role: string | undefined): Promise<MyCentre[]> {
  if (role !== "CENTRE_COORDINATOR") return [];
  const r = await apiGet<{ items: MyCentre[] }>("/academic/staffing/my-centres");
  return r.ok ? r.data.items : [];
}

const short = (name: string) => name.replace(/\s+study centre$/i, "");

/**
 * A coordinator of more than one centre picks one or sees them all: "Akure · Lagos (Ikeja) · Both". Both is the default
 * (no centreId). Nothing for a coordinator of one centre, or anyone else.
 */
export function CentreSwitcher({ centres, active, href }: { centres: MyCentre[]; active: string; href: (centreId: string) => string }) {
  if (centres.length < 2) return null;
  const on = centres.some((c) => c.id === active) ? active : "all";
  return (
    <ChipLinks
      label="Your centres"
      active={on}
      chips={[
        ...centres.map((c) => ({ key: c.id, label: short(c.name), href: href(c.id) })),
        { key: "all", label: centres.length === 2 ? "Both" : `All ${centres.length}`, href: href("") },
      ]}
    />
  );
}
