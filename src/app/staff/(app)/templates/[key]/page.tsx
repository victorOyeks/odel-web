import type { Metadata } from "next";
import { apiGet, getSession } from "@/lib/api/server";
import { expectSession } from "@/lib/guard";
import type { Template } from "@/lib/types-b9";
import { PageHeader } from "@/components/shell/page-header";
import { LoadFailed } from "@/components/staff/load-state";
import { TextLink } from "@/components/ui/nav-bits";
import { TemplateEditor } from "@/components/support/template-editor";

export const metadata: Metadata = { title: "Edit message" };

/** NT-02 edit one message's email and bell wording, with a preview and reset to default. */
export default async function TemplatePage({ params }: PageProps<"/staff/templates/[key]">) {
  const [{ key }, session] = await Promise.all([params, getSession()]);
  const role = session?.roles.find((r) => r.id === session.activeRoleId)?.role;
  const res = await apiGet<Template>(`/notifications/templates/${encodeURIComponent(decodeURIComponent(key))}`).then(expectSession);
  return (
    <>
      <TextLink href="/staff/templates">← Message templates</TextLink>
      {res.ok ? (
        <>
          <PageHeader title={res.data.name} subtitle={`${res.data.categoryLabel ?? res.data.category} · ${res.data.key}`} />
          <TemplateEditor key={res.data.key} initial={res.data} canEdit={role === "ODEL_ADMIN"} />
        </>
      ) : (
        <LoadFailed result={res} what="the message" />
      )}
    </>
  );
}
