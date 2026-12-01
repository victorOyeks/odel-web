"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useAction } from "@/lib/use-action";
import { ARTICLE_STATUS_LABEL, ARTICLE_STATUS_TONE, AUDIENCE_LABEL } from "@/lib/b9";
import type { Article, ArticleRow, Category } from "@/lib/types-b9";
import { Toast } from "@/components/b7/client-bits";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Dialog } from "@/components/ui/dialog";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

interface Draft {
  id?: string;
  title: string;
  body: string;
  category: string;
  audience: string;
  searchWords: string;
  status?: string;
}

const EMPTY: Draft = { title: "", body: "", category: "", audience: "EVERYONE", searchWords: "" };

/**
 * FQ-01 help articles with their status, FQ-02 edit, FQ-02b new (Save draft or Publish), publish, unpublish and delete.
 * `startNew` opens a new article with its search words filled in ("Write an article" from a search with no answer).
 * The director and management read (`canEdit` false: no write buttons).
 */
export function ArticleManager({ rows, categories, canEdit, platform, startNew }: { rows: ArticleRow[]; categories: Category[]; canEdit: boolean; platform?: boolean; startNew?: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(startNew ? { ...EMPTY, searchWords: startNew, title: "" } : null);
  const [toast, setToast] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ArticleRow | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const act = useAction();

  async function open(row: ArticleRow) {
    setLoadError(null);
    act.reset();
    const r = await api<Article>("GET", `/support/help/articles/${row.id}`);
    if (!r.ok) return setLoadError(r.error.message ?? "We could not open that article. Try again.");
    const a = r.data;
    setDraft({ id: a.id, title: a.title, body: a.body, category: a.category, audience: a.audience ?? "EVERYONE", searchWords: a.searchWords ?? "", status: a.status });
  }

  async function save(publish: boolean) {
    if (!draft) return;
    const payload = { title: draft.title, body: draft.body, category: draft.category, audience: draft.audience, searchWords: draft.searchWords, publish };
    const r = draft.id ? await act.run<Article>("save", "PUT", `/support/help/manage/articles/${draft.id}`, payload) : await act.run<Article>(publish ? "publish" : "save", "POST", "/support/help/manage/articles", payload);
    if (!r.ok) return;
    if (draft.id && publish && r.data.status !== "PUBLISHED") {
      const p = await act.run<Article>("publish", "POST", `/support/help/manage/articles/${draft.id}/publish`);
      if (!p.ok) return;
    }
    setDraft(null);
    setToast(r.data.message ?? (publish ? "Article published" : "Saved"));
    router.refresh();
  }

  async function setStatus(row: ArticleRow, action: "publish" | "unpublish") {
    const r = await act.run<Article>(row.id, "POST", `/support/help/manage/articles/${row.id}/${action}`);
    if (r.ok) {
      setToast(r.data.message ?? (action === "publish" ? `“${row.title}” is published` : `“${row.title}” is unpublished`));
      router.refresh();
    } else setToast(null);
  }

  const ready = !!draft && draft.title.trim().length >= 3 && draft.body.trim().length >= 10 && !!draft.category;

  return (
    <>
      <Toast text={toast} onClose={() => setToast(null)} />
      {loadError ? <Banner tone="danger" title={loadError} /> : null}
      {act.error && !draft && !deleting ? <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} /> : null}
      {canEdit ? (
        <div>
          <Button leadingIcon="add" onClick={() => { act.reset(); setDraft({ ...EMPTY }); }}>
            New article
          </Button>
        </div>
      ) : null}
      {rows.length ? (
        <DataTable
          caption={platform ? "Platform-wide help articles" : "Help articles"}
          rows={rows}
          rowKey={(a) => a.id}
          columns={[
            {
              header: "Title",
              cell: (a) => (
                <button type="button" onClick={() => open(a)} className="text-left font-semibold text-brand hover:underline">
                  {a.title}
                </button>
              ),
            },
            { header: "Category", cell: (a) => a.categoryLabel ?? a.category },
            { header: "Shown to", cell: (a) => AUDIENCE_LABEL[a.audience ?? "EVERYONE"] ?? a.audience ?? "" },
            { header: "Status", cell: (a) => <Badge tone={ARTICLE_STATUS_TONE[a.status ?? "DRAFT"]}>{ARTICLE_STATUS_LABEL[a.status ?? "DRAFT"] ?? a.status ?? ""}</Badge> },
            { header: "Helpful", cell: (a) => (a.helpful ? `${a.helpful.yes} yes · ${a.helpful.no} no` : "—") },
            { header: "Updated", cell: (a) => [a.updatedLabel, a.updatedBy].filter(Boolean).join(" · ") },
            ...(canEdit
              ? [
                  {
                    header: "Actions",
                    cell: (a: ArticleRow) => (
                      <span className="flex flex-wrap gap-2">
                        {a.status === "PUBLISHED" ? (
                          <Button size="sm" variant="ghost" loading={act.busy === a.id} onClick={() => setStatus(a, "unpublish")}>
                            Unpublish
                          </Button>
                        ) : (
                          <Button size="sm" variant="ghost" loading={act.busy === a.id} onClick={() => setStatus(a, "publish")}>
                            Publish
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => setDeleting(a)}>
                          Delete
                        </Button>
                      </span>
                    ),
                  },
                ]
              : []),
          ]}
        />
      ) : (
        <p className="rounded-lg border border-line bg-surface p-5 text-body text-ink-2">No articles match. {canEdit ? "Write one with “New article”." : ""}</p>
      )}

      <Panel
        open={!!draft}
        onClose={() => setDraft(null)}
        variant="sheet"
        title={draft?.id ? (canEdit ? "Edit article" : "Article") : "New article"}
        description={draft?.status ? `${ARTICLE_STATUS_LABEL[draft.status] ?? draft.status}. Students and staff find it by its title, text and search words.` : "Save it as a draft, or publish it now. Students and staff find it by its title, text and search words."}
        busy={!!act.busy}
        footer={
          canEdit ? (
            <>
              <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button type="button" variant="secondary" loading={act.busy === "save"} disabled={!ready} onClick={() => save(false)}>
                {draft?.id ? "Save" : "Save draft"}
              </Button>
              {draft?.status !== "PUBLISHED" ? (
                <Button type="button" loading={act.busy === "publish"} disabled={!ready} onClick={() => save(true)}>
                  {draft?.id ? "Save and publish" : "Publish"}
                </Button>
              ) : null}
            </>
          ) : (
            <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
              Close
            </Button>
          )
        }
      >
        {draft ? (
          <>
            {act.error && !Object.keys(act.fields).length ? <Banner tone="danger" title={act.error.message ?? "It was not saved. Try again."} /> : null}
            <TextField label="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} error={act.fields.title} maxLength={150} disabled={!canEdit} required />
            <TextArea label="Article" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} error={act.fields.body} rows={10} maxLength={20000} disabled={!canEdit} hint="Number the steps, one per line. Plain words; say what to do next." required />
            <SelectField label="Category" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} error={act.fields.category} disabled={!canEdit} required>
              <option value="" disabled>
                Choose one
              </option>
              {categories.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </SelectField>
            <SelectField label="Shown to" value={draft.audience} onChange={(e) => setDraft({ ...draft, audience: e.target.value })} disabled={!canEdit}>
              <option value="EVERYONE">Everyone</option>
              <option value="STUDENTS">Students</option>
              <option value="STAFF">Staff</option>
            </SelectField>
            <TextField label="Search words (optional)" value={draft.searchWords} onChange={(e) => setDraft({ ...draft, searchWords: e.target.value })} hint="Other words people type for this, for example “video play buffering”." disabled={!canEdit} />
          </>
        ) : null}
      </Panel>

      <Dialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        icon="delete"
        iconClassName="text-danger"
        title={`Delete “${deleting?.title ?? ""}”?`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={act.busy === "delete"}
              onClick={async () => {
                if (!deleting) return;
                const r = await act.run("delete", "DELETE", `/support/help/manage/articles/${deleting.id}`);
                if (r.ok) {
                  setToast(`“${deleting.title}” is deleted`);
                  setDeleting(null);
                  router.refresh();
                }
              }}
            >
              Delete
            </Button>
          </>
        }
      >
        Students and staff will no longer find it. To hide it for now, unpublish it instead.
        {act.error && deleting ? <span className="mt-2 block text-danger">{act.error.message}</span> : null}
      </Dialog>
    </>
  );
}
