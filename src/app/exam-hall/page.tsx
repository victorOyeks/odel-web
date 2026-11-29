import type { Metadata, Viewport } from "next";
import { getContext } from "@/lib/api/server";
import { ExamHall } from "@/components/hall/exam-hall";
import { Logo } from "@/components/ui/logo";

export const metadata: Metadata = { title: "Exam hall", robots: { index: false } };
export const viewport: Viewport = { width: 1366, initialScale: 1 };

/** X-10 … X-16b: the exam hall a centre computer opens from the console's hall link (`/exam-hall?room=<key>&seat=A-14`). No session. */
export default async function ExamHallPage({ searchParams }: PageProps<"/exam-hall">) {
  const sp = await searchParams;
  const room = typeof sp.room === "string" ? sp.room : "";
  const seat = typeof sp.seat === "string" ? sp.seat.toUpperCase() : null;
  const ctx = await getContext();
  const tenant = ctx.ok ? ctx.data.tenant : { name: "ODeL", primaryColor: "#0F4C81", accentColor: "#F2A900", logoUrl: null };
  if (!room)
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 p-6">
        <Logo name={tenant.name} logoUrl={tenant.logoUrl} />
        <h1 className="text-h2 text-ink">This computer is not set up for an exam room</h1>
        <p className="text-body-lg text-ink-2">Open the room&apos;s hall link from the exam-day console (it ends in ?room=…). Ask the invigilator.</p>
      </main>
    );
  return <ExamHall tenant={tenant} hallKey={room} seat={seat} />;
}
