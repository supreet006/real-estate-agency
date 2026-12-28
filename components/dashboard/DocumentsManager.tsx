"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Download,
  Eye,
  FileText,
  FolderOpen,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { Modal } from "./Modal";
import { cn } from "@/lib/cn";
import { DOCUMENT_CATEGORIES, DOCUMENT_DISCLAIMER, DOCUMENT_STATUSES, documentStatusTone } from "@/lib/documents";
import { formatStoredDate } from "@/lib/format";
import type { DocumentStatus, PropertyDocumentWithProperty } from "@/lib/types";

interface DocumentsManagerProps {
  documents: PropertyDocumentWithProperty[];
  properties: Array<{ id: number; title: string; location: string; city: string }>;
}

interface UploadForm {
  title: string;
  category: string;
  property_id: string;
  notes: string;
  file: File | null;
}

interface EditForm {
  title: string;
  category: string;
  property_id: string;
  notes: string;
  status: DocumentStatus;
  verification_note: string;
}

const MAX_BYTES = 8 * 1024 * 1024;
const FILE_EXT = ["pdf", "png", "jpg", "jpeg", "webp"];

function emptyUpload(): UploadForm {
  return { title: "", category: DOCUMENT_CATEGORIES[0], property_id: "", notes: "", file: null };
}

export function DocumentsManager({ documents, properties }: DocumentsManagerProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState<UploadForm>(emptyUpload);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const [editing, setEditing] = useState<PropertyDocumentWithProperty | null>(null);
  const [editForm, setEditForm] = useState<EditForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<PropertyDocumentWithProperty | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const counts = {
    total: documents.length,
    verified: documents.filter((d) => d.status === "Verified").length,
    pending: documents.filter((d) => d.status === "Pending review").length,
    attention: documents.filter((d) => d.status === "Needs attention").length,
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (propertyFilter === "unassigned" && d.property_id !== null) return false;
      if (propertyFilter !== "all" && propertyFilter !== "unassigned" && String(d.property_id) !== propertyFilter) return false;
      if (categoryFilter !== "all" && d.category !== categoryFilter) return false;
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (!q) return true;
      return [d.title, d.category, d.notes, d.file_name, d.property_title || ""].join(" ").toLowerCase().includes(q);
    });
  }, [documents, query, propertyFilter, categoryFilter, statusFilter]);

  function openUpload() {
    setUploadForm(emptyUpload());
    setUploadError("");
    setUploadOpen(true);
  }

  function setUpload<K extends keyof UploadForm>(key: K, value: UploadForm[K]) {
    setUploadForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submitUpload(e: React.FormEvent) {
    e.preventDefault();
    if (uploading) return;
    setUploadError("");
    if (uploadForm.title.trim().length < 2) return setUploadError("Enter a document title.");
    if (!uploadForm.file) return setUploadError("Choose a document file to upload.");
    const ext = uploadForm.file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!FILE_EXT.includes(ext)) return setUploadError("Upload a PDF, PNG, JPG or WEBP file.");
    if (uploadForm.file.size > MAX_BYTES) return setUploadError("Document must be 8 MB or smaller.");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("title", uploadForm.title.trim());
      fd.set("category", uploadForm.category);
      fd.set("property_id", uploadForm.property_id);
      fd.set("notes", uploadForm.notes.trim());
      fd.set("file", uploadForm.file);
      const res = await fetch("/api/documents", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setUploadError(data.error || "Could not upload this document. Please try again.");
        return;
      }
      setUploadOpen(false);
      router.refresh();
    } catch {
      setUploadError("Could not reach the server. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  function openEdit(doc: PropertyDocumentWithProperty) {
    setEditing(doc);
    setEditForm({
      title: doc.title,
      category: doc.category,
      property_id: doc.property_id ? String(doc.property_id) : "",
      notes: doc.notes,
      status: doc.status,
      verification_note: doc.verification_note,
    });
    setEditError("");
  }

  function setEdit<K extends keyof EditForm>(key: K, value: EditForm[K]) {
    setEditForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !editForm || saving) return;
    setEditError("");
    if (editForm.title.trim().length < 2) return setEditError("Enter a document title.");
    setSaving(true);
    try {
      const res = await fetch(`/api/documents/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editForm.title.trim(),
          category: editForm.category,
          property_id: editForm.property_id || null,
          notes: editForm.notes.trim(),
          status: editForm.status,
          verification_note: editForm.verification_note.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setEditError(data.error || "Could not save this document. Please try again.");
        return;
      }
      setEditing(null);
      router.refresh();
    } catch {
      setEditError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(doc: PropertyDocumentWithProperty, status: DocumentStatus) {
    if (busyId !== null || status === doc.status) return;
    setBusyId(doc.id);
    setActionError("");
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || "Could not update this document.");
        return;
      }
      router.refresh();
    } catch {
      setActionError("Could not reach the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const res = await fetch(`/api/documents/${deleteTarget.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error || "Could not remove this document.");
        return;
      }
      setDeleteTarget(null);
      router.refresh();
    } catch {
      setDeleteError("Could not reach the server. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">Records</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Documents.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            Store property papers and keep records in one place. Link a file to a property, record your own verification
            status and add notes for your team.
          </p>
        </div>
        <button type="button" onClick={openUpload} className="btn btn-primary btn-sm shrink-0 self-start sm:self-auto">
          <Plus className="size-4" /> Upload document
        </button>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-[#e3d2a8] bg-[#fbf0d9] px-4 py-3.5 text-[12.5px] leading-relaxed text-[#6b501c]">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        <p>{DOCUMENT_DISCLAIMER}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "All documents", value: counts.total },
          { label: "Verified", value: counts.verified },
          { label: "Pending review", value: counts.pending },
          { label: "Needs attention", value: counts.attention },
        ].map((item) => (
          <div key={item.label} className="rounded-[22px] border border-line bg-white p-5 shadow-soft">
            <p className="font-display text-[2.2rem] font-semibold leading-none tracking-[-0.03em] text-ink">{item.value}</p>
            <p className="mt-2 text-[12.5px] font-extrabold text-ink">{item.label}</p>
          </div>
        ))}
      </div>

      {actionError && (
        <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
          {actionError}
        </p>
      )}

      {documents.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-16 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
            <FolderOpen className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">No documents stored yet.</h2>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#5b6761]">
            Upload a title deed, tax receipt, NOC, floor plan or other record. Files stay private to your agency.
          </p>
          <button type="button" onClick={openUpload} className="btn btn-primary btn-sm mt-5">
            <Upload className="size-4" /> Upload document
          </button>
        </div>
      ) : (
        <>
          <div className="rounded-[24px] border border-line bg-white p-4 shadow-soft sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="field h-11 pl-10"
                  placeholder="Search by document title, notes or file name"
                  aria-label="Search documents"
                />
              </div>
              <select value={propertyFilter} onChange={(e) => setPropertyFilter(e.target.value)} className="field h-11 lg:w-56" aria-label="Filter by property">
                <option value="all">All properties</option>
                <option value="unassigned">General / unlinked</option>
                {properties.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.title}
                  </option>
                ))}
              </select>
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="field h-11 lg:w-48" aria-label="Filter by document type">
                <option value="all">All types</option>
                {DOCUMENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="field h-11 lg:w-44" aria-label="Filter by verification status">
                <option value="all">All statuses</option>
                {DOCUMENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-3 text-[11.5px] text-stone-500">
              Showing <span className="font-extrabold text-ink">{filtered.length}</span> of {documents.length} documents
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-12 text-center">
              <p className="font-display text-2xl font-semibold text-ink">No documents match these filters.</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-stone-500">Try a different property, type, status or search word.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((doc) => (
                <article key={doc.id} className="rounded-[22px] border border-line bg-white p-5 shadow-soft">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex min-w-0 items-start gap-3.5">
                      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sage-light text-forest">
                        <FileText className="size-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-[15px] font-extrabold text-ink">{doc.title}</h2>
                          <span className="rounded-full bg-cream px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#56635c]">
                            {doc.category}
                          </span>
                          <span className={cn("rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold", documentStatusTone(doc.status))}>
                            {doc.status}
                          </span>
                        </div>
                        <p className="mt-1.5 truncate text-[12px] font-semibold text-[#41524a]">{doc.file_name || "Document file"}</p>
                        <p className="mt-1 text-[11.5px] text-stone-500">
                          {doc.property_id && doc.property_title ? `Property: ${doc.property_title}` : "General agency record"} · Uploaded{" "}
                          {formatStoredDate(doc.created_at)}
                        </p>
                        {doc.notes && <p className="mt-2 text-[12.5px] leading-relaxed text-[#536058]">{doc.notes}</p>}
                        {doc.status === "Verified" && (
                          <p className="mt-2 rounded-xl bg-sage-light px-3 py-2 text-[11.5px] font-semibold leading-relaxed text-forest">
                            Verified by {doc.verified_by || "your team"}
                            {doc.verified_at ? ` on ${formatStoredDate(doc.verified_at)}` : ""}. This records that your agency
                            reviewed the uploaded copy, not a legal title check.
                            {doc.verification_note ? ` Note: ${doc.verification_note}` : ""}
                          </p>
                        )}
                        {doc.status !== "Verified" && doc.verification_note && (
                          <p className="mt-2 text-[11.5px] text-stone-500">Review note: {doc.verification_note}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                      <a
                        href={`/api/documents/${doc.id}/file`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline btn-sm"
                      >
                        <Eye className="size-3.5" /> View
                      </a>
                      <a href={`/api/documents/${doc.id}/file?download=1`} className="btn btn-outline btn-sm">
                        <Download className="size-3.5" /> Download
                      </a>
                      <button type="button" onClick={() => openEdit(doc)} className="btn btn-outline btn-sm">
                        <Pencil className="size-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteTarget(doc);
                        }}
                        className="grid size-9 place-items-center rounded-full border border-line text-stone-500 transition-colors hover:border-clay/40 hover:bg-clay-light hover:text-clay-dark"
                        aria-label={`Delete ${doc.title}`}
                        title="Delete document"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
                    <span className="text-[11px] font-extrabold text-[#56635c]">Verification status</span>
                    <select
                      aria-label={`Verification status for ${doc.title}`}
                      value={doc.status}
                      disabled={busyId !== null}
                      onChange={(e) => void changeStatus(doc, e.target.value as DocumentStatus)}
                      className="h-8 rounded-full border border-line bg-cream-light px-3 text-[11.5px] font-extrabold text-forest disabled:opacity-60"
                    >
                      {DOCUMENT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                    {busyId === doc.id && <Loader2 className="size-3.5 animate-spin text-stone-500" />}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* Upload modal */}
      <Modal
        open={uploadOpen}
        onClose={() => {
          if (!uploading) setUploadOpen(false);
        }}
        title="Upload a document"
        description="Store a property paper or agency record. Only your agency can open it."
      >
        <form onSubmit={submitUpload} className="space-y-4" noValidate>
          <div>
            <label htmlFor="doc-title" className="label">Document title</label>
            <input
              id="doc-title"
              value={uploadForm.title}
              onChange={(e) => setUpload("title", e.target.value)}
              className="field"
              placeholder="e.g. Title deed — Model Town flat"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="doc-category" className="label">Document type</label>
              <select id="doc-category" value={uploadForm.category} onChange={(e) => setUpload("category", e.target.value)} className="field">
                {DOCUMENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="doc-property" className="label">Linked property <span className="font-medium text-stone-400">(optional)</span></label>
              <select id="doc-property" value={uploadForm.property_id} onChange={(e) => setUpload("property_id", e.target.value)} className="field">
                <option value="">General / unlinked record</option>
                {properties.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="doc-notes" className="label">Notes <span className="font-medium text-stone-400">(optional)</span></label>
            <textarea
              id="doc-notes"
              rows={3}
              value={uploadForm.notes}
              onChange={(e) => setUpload("notes", e.target.value)}
              className="field resize-none"
              placeholder="Add context for your team, such as the file version or who sent it."
            />
          </div>
          <div>
            <label htmlFor="doc-file" className="label">File</label>
            <input
              id="doc-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => setUpload("file", e.target.files?.[0] ?? null)}
              className="field"
            />
            <p className="mt-1.5 text-[11px] text-stone-500">PDF, PNG, JPG or WEBP, up to 8 MB. New uploads start as &quot;Pending review&quot;.</p>
          </div>
          {uploadError && (
            <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
              {uploadError}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setUploadOpen(false)} disabled={uploading} className="btn btn-outline">
              Cancel
            </button>
            <button type="submit" disabled={uploading} className="btn btn-primary">
              {uploading ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Uploading…
                </>
              ) : (
                <>
                  <Upload className="size-4" /> Upload document
                </>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => {
          if (!saving) setEditing(null);
        }}
        title="Edit document record"
        description="Update the record details and your agency's verification status."
      >
        {editForm && (
          <form onSubmit={saveEdit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="edit-doc-title" className="label">Document title</label>
              <input id="edit-doc-title" value={editForm.title} onChange={(e) => setEdit("title", e.target.value)} className="field" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-doc-category" className="label">Document type</label>
                <select id="edit-doc-category" value={editForm.category} onChange={(e) => setEdit("category", e.target.value)} className="field">
                  {!DOCUMENT_CATEGORIES.includes(editForm.category as (typeof DOCUMENT_CATEGORIES)[number]) && (
                    <option value={editForm.category}>{editForm.category}</option>
                  )}
                  {DOCUMENT_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="edit-doc-property" className="label">Linked property</label>
                <select id="edit-doc-property" value={editForm.property_id} onChange={(e) => setEdit("property_id", e.target.value)} className="field">
                  <option value="">General / unlinked record</option>
                  {properties.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="edit-doc-notes" className="label">Notes</label>
              <textarea id="edit-doc-notes" rows={3} value={editForm.notes} onChange={(e) => setEdit("notes", e.target.value)} className="field resize-none" />
            </div>
            <div>
              <label htmlFor="edit-doc-status" className="label">Verification status</label>
              <select
                id="edit-doc-status"
                value={editForm.status}
                onChange={(e) => setEdit("status", e.target.value as DocumentStatus)}
                className="field"
              >
                {DOCUMENT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
                &quot;Verified&quot; records that your agency reviewed this copy. It does not confirm legal ownership or replace a
                title search.
              </p>
            </div>
            <div>
              <label htmlFor="edit-doc-note" className="label">
                Verification or review note <span className="font-medium text-stone-400">(optional)</span>
              </label>
              <textarea
                id="edit-doc-note"
                rows={2}
                value={editForm.verification_note}
                onChange={(e) => setEdit("verification_note", e.target.value)}
                className="field resize-none"
                placeholder="e.g. Copy checked against the original by the owner"
              />
            </div>
            {editError && (
              <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
                {editError}
              </p>
            )}
            <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setEditing(null)} disabled={saving} className="btn btn-outline">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn btn-primary">
                {saving ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Saving…
                  </>
                ) : (
                  "Save changes"
                )}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Remove this document?"
      >
        <p className="text-[14px] leading-relaxed text-[#4f5d56]">
          <span className="font-extrabold text-ink">{deleteTarget?.title}</span> and its uploaded file will be deleted from
          your agency records. This cannot be undone.
        </p>
        {deleteError && (
          <p role="alert" className="mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
            {deleteError}
          </p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="btn btn-outline">
            Keep document
          </button>
          <button type="button" onClick={() => void confirmDelete()} disabled={deleting} className="btn btn-clay">
            {deleting ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Removing…
              </>
            ) : (
              <>
                <Trash2 className="size-4" /> Remove document
              </>
            )}
          </button>
        </div>
      </Modal>
    </div>
  );
}
