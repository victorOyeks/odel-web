import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { CbtCentre, CentreProfile, RoomCheck, SeatFault } from "@/lib/types-b7";
import { CentreHeader, CentreLoadFailed, CentreTabs, centreContext } from "@/components/centre/context";
import { ComputersView, type RoomInfo } from "@/components/centre/computers";

export const metadata: Metadata = { title: "Rooms and computers" };

/** CD-04 rooms and computers (CD-04b out of service, CD-04d back in service, CD-04g record a check, CD-04h after a fix). */
export default async function CentreComputers({ searchParams }: PageProps<"/staff/centre/computers">) {
  const sp = await searchParams;
  const cc = await centreContext(sp);
  if (!cc.ok) return cc.page;
  const c = cc.ctx;
  // The profile first: it carries the centre's rooms and the last check.
  const prof = await apiGet<CentreProfile>(`/centre/centres/${c.centre.id}/profile`).then(expectSession);
  if (!prof.ok) return <CentreLoadFailed result={prof} what="your centre's rooms" />;
  const cbt = await apiGet<{ items: CbtCentre[] }>("/cbt/centres").then(expectSession);
  if (!cbt.ok) return <CentreLoadFailed result={cbt} what="the computers" />;
  const rooms = cbt.data.items.find((x) => x.id === c.centre.id)?.rooms ?? [];
  const infos: RoomInfo[] = await Promise.all(
    rooms.map(async (room) => {
      if (!room.computers) return { room, faults: [], lastCheck: "" };
      const [f, ch] = await Promise.all([apiGet<{ items: SeatFault[] }>(`/cbt/rooms/${room.id}/faults?open=true`), apiGet<{ label?: string; last?: RoomCheck | null }>(`/cbt/rooms/${room.id}/checks`)]);
      const faults = f.ok ? f.data.items : room.outOfOrder.map((seat) => ({ seat, reportedAt: "" }) as SeatFault);
      return { room, faults, lastCheck: ch.ok ? ch.data.label ?? "Not checked yet" : "Last check not known" };
    }),
  );
  const total = rooms.reduce((a, r) => a + r.computers, 0);
  const working = rooms.reduce((a, r) => a + (r.computers ? r.workingSeats : 0), 0);
  return (
    <>
      <CentreHeader c={c} path="/staff/centre/computers" title="Rooms and computers" subtitle={`${prof.data.centre.name} · ${working} of ${total} computers working`} />
      <CentreTabs c={c} active="computers" />
      <ComputersView rooms={infos} canWrite={c.canWrite} />
    </>
  );
}
