import { redirect } from "next/navigation";

/** The bottom tab's old address: Live classes live at /live-classes (the address messages link to). */
export default function ClassesRedirect() {
  redirect("/live-classes");
}
