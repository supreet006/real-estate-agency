"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import {
  Check,
  Download,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { Modal } from "./Modal";
import { formatServicePrice, splitList } from "@/lib/format";
import type { Service } from "@/lib/types";

interface ServicesManagerProps {
  services: Service[];
  defaultCurrency: string;
}

interface ServiceForm {
  title: string;
  description: string;
  category: string;
  pricing_type: string;
  price_from: string;
  price_to: string;
  currency: string;
  features: string;
  removeFile: boolean;
}

const PRICING_TYPES = [
  "Fixed fee",
  "Starting from",
  "Hourly",
  "Percentage of rent",
  "Percentage of income",
  "Retainer",
  "Free for tenants",
  "Custom",
];
const CATEGORIES = [
  "Buying",
  "Selling",
  "Renting",
  "Leasing",
  "Management",
  "Investment",
  "Valuation",
  "Relocation",
  "Documentation",
  "Advisory",
  "Other",
];
const CURRENCIES = ["USD", "AED", "GBP", "EUR", "PKR", "INR", "CAD", "AUD"];
const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_EXT = ["pdf", "png", "jpg", "jpeg", "webp"];

function emptyForm(currency: string): ServiceForm {
  return {
    title: "",
    description: "",
    category: "Buying",
    pricing_type: "Starting from",
    price_from: "",
    price_to: "",
    currency,
    features: "",
    removeFile: false,
  };
}

export function ServicesManager({ services, defaultCurrency }: ServicesManagerProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [form, setForm] = useState<ServiceForm>(() => emptyForm(defaultCurrency));
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currencyChoices = useMemo(() => {
    const set = new Set(CURRENCIES);
    services.forEach((s) => set.add(s.currency));
    return Array.from(set);
  }, [services]);

  const withFile = services.filter((s) => s.file_url).length;

  function openCreate() {
    setEditing(null);
    setForm(emptyForm(currencyChoices[0] || "USD"));
    setFile(null);
    setFileError("");
    setError("");
    setModalOpen(true);
  }

  function openEdit(s: Service) {
    setEditing(s);
    setForm({
      title: s.title,
      description: s.description,
      category: s.category || "Service",
      pricing_type: s.pricing_type || "Starting from",
      price_from: String(s.price_from ?? 0),
      price_to: s.price_to === null || s.price_to === undefined ? "" : String(s.price_to),
      currency: s.currency,
      features: s.features,
      removeFile: false,
    });
    setFile(null);
    setFileError("");
    setError("");
    setModalOpen(true);
  }

  function set<K extends keyof ServiceForm>(key: K, value: ServiceForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null;
    setFileError("");
    if (!picked) {
      setFile(null);
      return;
    }
    const ext = picked.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EXT.includes(ext)) {
      setFileError("Upload a PDF, PNG, JPG or WEBP file.");
      setFile(null);
      e.target.value = "";
      return;
    }
    if (picked.size > MAX_BYTES) {
      setFileError("Quotation file must be 8 MB or smaller.");
      setFile(null);
      e.target.value = "";
      return;
    }
    setFile(picked);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError("");
    if (form.title.trim().length < 2) return setError("Enter a service title.");
    const priceFrom = form.price_from.trim() === "" ? 0 : Number(form.price_from);
    const priceTo = form.price_to.trim() === "" ? null : Number(form.price_to);
    if (!Number.isFinite(priceFrom) || priceFrom < 0) return setError("Enter a valid starting price, or 0 for a custom quote.");
    if (priceTo !== null && (!Number.isFinite(priceTo) || priceTo < 0)) return setError("Enter a valid upper price, or leave it empty.");
    if (priceTo !== null && priceFrom > 0 && priceTo < priceFrom) return setError("The upper price must not be lower than the starting price.");
    if (file) {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!ALLOWED_EXT.includes(ext)) return setError("Upload a PDF, PNG, JPG or WEBP file.");
      if (file.size > MAX_BYTES) return setError("Quotation file must be 8 MB or smaller.");
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.set("title", form.title.trim());
      fd.set("description", form.description.trim());
      fd.set("category", form.category.trim() || "Service");
      fd.set("pricing_type", form.pricing_type);
      fd.set("price_from", String(priceFrom));
      fd.set("price_to", priceTo === null ? "" : String(priceTo));
      fd.set("currency", form.currency);
      fd.set("features", form.features.trim());
      if (form.removeFile) fd.set("remove_file", "1");
      if (file) fd.set("file", file);

      const res = await fetch(editing ? `/api/services/${editing.id}` : "/api/services", {
        method: editing ? "PATCH" : "POST",
        body: fd,
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not save this service. Please try again.");
        return;
      }
      setModalOpen(false);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const res = await fetch(`/api/services/${deleteTarget.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error || "Could not remove this service.");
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

  const isPercent = /percentage|%/i.test(form.pricing_type);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">Services &amp; quotations</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Services &amp; quotes.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            List what you offer, set clear pricing and attach a quotation file buyers can view or download.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn btn-primary btn-sm shrink-0 self-start sm:self-auto">
          <Plus className="size-4" /> Add service
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[20px] border border-line bg-white px-5 py-3.5 text-[12.5px] font-semibold text-[#536058] shadow-soft">
        <span><span className="font-extrabold text-ink">{services.length}</span> {services.length === 1 ? "service" : "services"} published</span>
        <span><span className="font-extrabold text-ink">{withFile}</span> with a quotation file</span>
        <span className="inline-flex items-center gap-1.5 text-stone-500">
          <Upload className="size-3.5" /> PDF, PNG, JPG or WEBP · up to 8 MB
        </span>
      </div>

      {services.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-16 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
            <FileText className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">Add your first service.</h2>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#5b6761]">
            Explain what you offer and how much it costs. Attach a written quotation and your assistant can point
            visitors to it.
          </p>
          <button type="button" onClick={openCreate} className="btn btn-primary btn-sm mt-5">
            <Plus className="size-4" /> Add service
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((s) => {
            const features = splitList(s.features);
            return (
              <article key={s.id} className="flex h-full flex-col rounded-[22px] border border-line bg-white p-5 shadow-soft transition-shadow hover:shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <span className="rounded-full bg-sage-light px-2.5 py-1 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-forest">
                    {s.category || "Service"}
                  </span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-clay-light text-clay-dark">
                    <FileText className="size-4" />
                  </span>
                </div>
                <h3 className="mt-4 font-display text-[1.45rem] font-semibold leading-tight tracking-[-0.02em] text-ink">{s.title}</h3>
                <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-[#5b6761]">{s.description || "No description added yet."}</p>
                <div className="mt-4 rounded-xl border border-line bg-cream-light px-3.5 py-2.5">
                  <p className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-stone-400">Price</p>
                  <p className="mt-0.5 font-display text-[20px] font-semibold leading-tight text-forest">{formatServicePrice(s)}</p>
                </div>
                {features.length > 0 && (
                  <ul className="mt-4 space-y-1.5">
                    {features.slice(0, 3).map((f) => (
                      <li key={f} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-[#46544d]">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-clay" /> {f}
                      </li>
                    ))}
                    {features.length > 3 && <li className="pl-5.5 text-[11px] font-semibold text-stone-400">+ {features.length - 3} more</li>}
                  </ul>
                )}
                <div className="mt-4 rounded-xl border border-dashed border-line px-3.5 py-3">
                  {s.file_url ? (
                    <div>
                      <p className="flex items-center gap-1.5 truncate text-[12px] font-extrabold text-ink">
                        <FileText className="size-3.5 shrink-0 text-clay" /> {s.file_name || "Quotation file"}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <a href={s.file_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                          View
                        </a>
                        <a href={`${s.file_url}?download=1`} className="btn btn-outline btn-sm">
                          <Download className="size-3.5" /> Download
                        </a>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[12px] font-semibold text-stone-400">No quotation file attached yet.</p>
                  )}
                </div>
                <div className="mt-auto flex items-center gap-2 pt-4">
                  <button type="button" onClick={() => openEdit(s)} className="btn btn-outline btn-sm flex-1">
                    <Pencil className="size-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError("");
                      setDeleteTarget(s);
                    }}
                    className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-stone-500 transition-colors hover:border-clay/40 hover:bg-clay-light hover:text-clay-dark"
                    aria-label={`Delete ${s.title}`}
                    title="Delete service"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / edit */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editing ? "Edit service" : "Add a service"}
        description="Set the price clearly. For percentage pricing, enter the percent number such as 5."
        wide
      >
        <form onSubmit={save} className="space-y-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="svc-title" className="label">Service title</label>
              <input id="svc-title" value={form.title} onChange={(e) => set("title", e.target.value)} className="field" placeholder="e.g. Home Buyer Representation" />
            </div>
            <div>
              <label htmlFor="svc-category" className="label">Category</label>
              <input id="svc-category" list="svc-categories" value={form.category} onChange={(e) => set("category", e.target.value)} className="field" placeholder="e.g. Buying" />
              <datalist id="svc-categories">
                {CATEGORIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label htmlFor="svc-pricing" className="label">Pricing type</label>
              <select id="svc-pricing" value={form.pricing_type} onChange={(e) => set("pricing_type", e.target.value)} className="field">
                {PRICING_TYPES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="svc-from" className="label">{isPercent ? "Starting percentage" : "Price from"}</label>
              <input id="svc-from" inputMode="decimal" value={form.price_from} onChange={(e) => set("price_from", e.target.value.replace(/[^\d.]/g, ""))} className="field" placeholder={isPercent ? "e.g. 5" : "e.g. 15000 (or 0 for custom)"} />
            </div>
            <div>
              <label htmlFor="svc-to" className="label">{isPercent ? "Upper percentage (optional)" : "Price to (optional)"}</label>
              <input id="svc-to" inputMode="decimal" value={form.price_to} onChange={(e) => set("price_to", e.target.value.replace(/[^\d.]/g, ""))} className="field" placeholder={isPercent ? "e.g. 8" : "Leave empty for a single price"} />
            </div>
            <div>
              <label htmlFor="svc-currency" className="label">Currency</label>
              <select id="svc-currency" value={form.currency} onChange={(e) => set("currency", e.target.value)} className="field">
                {currencyChoices.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="svc-price-note" className="label">Price preview</label>
              <div className="field flex items-center bg-cream-light font-bold text-forest">
                {formatServicePrice({
                  pricing_type: form.pricing_type,
                  price_from: Number(form.price_from || 0),
                  price_to: form.price_to.trim() === "" ? null : Number(form.price_to || 0),
                  currency: form.currency,
                })}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="svc-features" className="label">What is included? <span className="font-medium text-stone-400">(optional)</span></label>
            <input id="svc-features" value={form.features} onChange={(e) => set("features", e.target.value)} className="field" placeholder="Shortlist of homes, Accompanied viewings, Negotiation support" />
            <p className="mt-1.5 text-[11px] text-stone-500">Separate each item with a comma.</p>
          </div>

          <div>
            <label htmlFor="svc-description" className="label">Description</label>
            <textarea id="svc-description" rows={4} value={form.description} onChange={(e) => set("description", e.target.value)} className="field resize-none" placeholder="Explain who this service is for and what the client receives." />
          </div>

          <div className="rounded-2xl border border-line bg-white p-4">
            <label htmlFor="svc-file" className="label">Quotation file <span className="font-medium text-stone-400">(optional)</span></label>
            {editing?.file_url && !form.removeFile && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-sage-light px-3.5 py-2.5">
                <span className="flex min-w-0 items-center gap-2 text-[12px] font-bold text-forest">
                  <FileText className="size-3.5 shrink-0" /> <span className="truncate">{editing.file_name || "Current quotation"}</span>
                </span>
                <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-[11.5px] font-bold text-clay-dark">
                  <input type="checkbox" checked={form.removeFile} onChange={(e) => set("removeFile", e.target.checked)} className="size-3.5 accent-[#c66c3f]" />
                  Remove file
                </label>
              </div>
            )}
            <input
              ref={fileInputRef}
              id="svc-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
              onChange={onFileChange}
              className="block w-full cursor-pointer rounded-xl border border-dashed border-stone-300 bg-cream-light px-3.5 py-3 text-[12.5px] text-stone-500 file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-forest file:px-3.5 file:py-1.5 file:text-[11.5px] file:font-bold file:text-cream-light hover:border-forest/40"
            />
            {file && (
              <p className="mt-2 flex items-center gap-1.5 text-[11.5px] font-bold text-forest">
                <Check className="size-3.5" /> {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB) ready to upload
              </p>
            )}
            {fileError && <p className="mt-2 text-[11.5px] font-semibold text-clay-dark">{fileError}</p>}
            <p className="mt-2 text-[11px] leading-relaxed text-stone-500">
              {editing?.file_url ? "Choosing a new file replaces the current one. " : ""}PDF, PNG, JPG or WEBP, up to 8 MB.
              In this preview the file is stored on this server.
            </p>
          </div>

          {error && <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{error}</p>}

          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="btn btn-outline">Cancel</button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? <><Loader2 className="size-4 animate-spin" /> Saving…</> : editing ? "Save changes" : "Publish service"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete confirm */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Remove this service?"
      >
        <p className="text-[14px] leading-relaxed text-[#4f5d56]">
          <span className="font-extrabold text-ink">{deleteTarget?.title}</span> will be removed from your public page and
          from your assistant’s answers. Any uploaded quotation file will also be deleted. This cannot be undone.
        </p>
        {deleteError && <p role="alert" className="mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{deleteError}</p>}
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="btn btn-outline">Keep service</button>
          <button type="button" onClick={() => void confirmDelete()} disabled={deleting} className="btn btn-clay">
            {deleting ? <><Loader2 className="size-4 animate-spin" /> Removing…</> : <><Trash2 className="size-4" /> Remove service</>}
          </button>
        </div>
      </Modal>
    </div>
  );
}
