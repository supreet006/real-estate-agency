"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyRound, Loader2, Mail, Pencil, Phone, Plus, Trash2, UserRound, Users } from "lucide-react";
import { Modal } from "./Modal";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/format";
import type { PublicAgent } from "@/lib/types";

interface AgentsManagerProps {
  agents: PublicAgent[];
  leadCounts: Record<number, number>;
}

interface AgentForm {
  name: string;
  role: string;
  email: string;
  phone: string;
  active: boolean;
  password: string;
}

const ROLES = ["Owner", "Manager", "Agent"];

function emptyForm(): AgentForm {
  return { name: "", role: "Agent", email: "", phone: "", active: true, password: "" };
}

function formFromAgent(agent: PublicAgent): AgentForm {
  return {
    name: agent.name,
    role: ROLES.includes(agent.role) ? agent.role : "Agent",
    email: agent.email,
    phone: agent.phone,
    active: Boolean(agent.active),
    password: "",
  };
}

function roleTone(role: string) {
  if (role === "Owner") return "bg-clay-light text-clay-dark";
  if (role === "Manager") return "bg-[#e8eef7] text-[#3a5878]";
  return "bg-sage-light text-forest";
}

export function AgentsManager({ agents, leadCounts }: AgentsManagerProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PublicAgent | null>(null);
  const [form, setForm] = useState<AgentForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<PublicAgent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setError("");
    setModalOpen(true);
  }

  function openEdit(agent: PublicAgent) {
    setEditing(agent);
    setForm(formFromAgent(agent));
    setError("");
    setModalOpen(true);
  }

  function set<K extends keyof AgentForm>(key: K, value: AgentForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError("");
    if (form.name.trim().length < 2) return setError("Enter the agent's name.");
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      return setError("Enter a valid email address.");
    }
    if (form.phone.trim() && form.phone.replace(/\D/g, "").length < 7) {
      return setError("Enter a valid phone number.");
    }
    if (form.password && !form.email.trim()) {
      return setError("Enter an email address to give this agent a login.");
    }
    if (form.password && form.password.length < 8) {
      return setError("Use a password with at least 8 characters.");
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        role: form.role,
        email: form.email.trim(),
        phone: form.phone.trim(),
        active: form.active ? 1 : 0,
        ...(form.password ? { password: form.password } : {}),
      };
      const res = await fetch(editing ? `/api/agents/${editing.id}` : "/api/agents", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not save this agent. Please try again.");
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

  async function toggleActive(agent: PublicAgent) {
    if (busyId !== null) return;
    setBusyId(agent.id);
    setActionError("");
    try {
      const res = await fetch(`/api/agents/${agent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: agent.active ? 0 : 1 }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionError(data.error || "Could not update this agent.");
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
      const res = await fetch(`/api/agents/${deleteTarget.id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error || "Could not remove this agent.");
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

  const activeAgents = agents.filter((a) => a.active).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow text-clay">Team</span>
          <h1 className="mt-2 font-display text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.03em] text-ink sm:text-[2.7rem]">
            Agents.
          </h1>
          <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[#5b6761]">
            Add the agents who handle enquiries. Give an agent an email and password so they can sign in to this
            agency&apos;s workspace with their own account. Assign leads to them from the Leads page so every customer has
            one person to call them back.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn btn-primary btn-sm shrink-0 self-start sm:self-auto">
          <Plus className="size-4" /> Add agent
        </button>
      </div>

      {actionError && (
        <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">
          {actionError}
        </p>
      )}

      {agents.length === 0 ? (
        <div className="rounded-[26px] border border-dashed border-line bg-white/70 px-6 py-16 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-sage-light text-forest">
            <Users className="size-6" />
          </span>
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">Add your first agent.</h2>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[#5b6761]">
            Agents can be assigned to leads. Inactive agents stay in your records but are not offered for new leads.
          </p>
          <button type="button" onClick={openCreate} className="btn btn-primary btn-sm mt-5">
            <Plus className="size-4" /> Add agent
          </button>
        </div>
      ) : (
        <>
          <p className="text-[12px] font-bold text-stone-500">
            {agents.length} team member{agents.length === 1 ? "" : "s"} · {activeAgents} active
          </p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {agents.map((agent) => (
              <article key={agent.id} className="flex flex-col rounded-[22px] border border-line bg-white p-5 shadow-soft">
                <div className="flex items-start gap-3.5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sage-light text-[13px] font-extrabold text-forest">
                    {initials(agent.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-[15px] font-extrabold text-ink">{agent.name}</h2>
                      <span className={cn("rounded-full px-2.5 py-0.5 text-[10px] font-extrabold", roleTone(agent.role))}>
                        {agent.role}
                      </span>
                      {agent.has_login ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#e8eef7] px-2.5 py-0.5 text-[10px] font-extrabold text-[#3a5878]">
                          <KeyRound className="size-3" /> Login enabled
                        </span>
                      ) : null}
                      {!agent.active && (
                        <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[10px] font-extrabold text-stone-500">
                          Inactive
                        </span>
                      )}
                    </div>
                    <div className="mt-2 space-y-1 text-[12px]">
                      {agent.email && (
                        <a href={`mailto:${agent.email}`} className="flex items-center gap-1.5 font-semibold text-[#41524a] hover:text-clay-dark">
                          <Mail className="size-3.5 shrink-0 text-stone-400" /> <span className="truncate">{agent.email}</span>
                        </a>
                      )}
                      {agent.phone && (
                        <a href={`tel:${agent.phone.replace(/\s+/g, "")}`} className="flex items-center gap-1.5 font-semibold text-[#41524a] hover:text-clay-dark">
                          <Phone className="size-3.5 shrink-0 text-stone-400" /> {agent.phone}
                        </a>
                      )}
                      {!agent.email && !agent.phone && <span className="text-stone-400">No contact details</span>}
                    </div>
                  </div>
                </div>
                <p className="mt-3.5 inline-flex items-center gap-1.5 rounded-xl bg-cream-light px-3 py-2 text-[11.5px] font-bold text-[#56635c]">
                  <UserRound className="size-3.5 text-moss" /> {leadCounts[agent.id] || 0} assigned lead
                  {(leadCounts[agent.id] || 0) === 1 ? "" : "s"}
                </p>
                <div className="mt-4 flex items-center gap-2 border-t border-line pt-3.5">
                  <button type="button" onClick={() => openEdit(agent)} className="btn btn-outline btn-sm flex-1">
                    <Pencil className="size-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleActive(agent)}
                    disabled={busyId !== null}
                    className="btn btn-outline btn-sm disabled:opacity-50"
                    title={agent.active ? "Set as inactive" : "Set as active"}
                  >
                    {busyId === agent.id ? <Loader2 className="size-3.5 animate-spin" /> : agent.active ? "Pause" : "Activate"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError("");
                      setDeleteTarget(agent);
                    }}
                    className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-stone-500 transition-colors hover:border-clay/40 hover:bg-clay-light hover:text-clay-dark"
                    aria-label={`Delete ${agent.name}`}
                    title="Delete agent"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!saving) setModalOpen(false);
        }}
        title={editing ? "Edit agent" : "Add an agent"}
        description={editing ? "Update this team member's details." : "New agents can be assigned to leads right away."}
      >
        <form onSubmit={save} className="space-y-4" noValidate>
          <div>
            <label htmlFor="agent-name" className="label">Full name</label>
            <input id="agent-name" value={form.name} onChange={(e) => set("name", e.target.value)} className="field" placeholder="e.g. Simran Kaur" />
          </div>
          <div>
            <label htmlFor="agent-role" className="label">Role</label>
            <select id="agent-role" value={form.role} onChange={(e) => set("role", e.target.value)} className="field">
              {ROLES.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="agent-email" className="label">Email <span className="font-medium text-stone-400">(optional)</span></label>
              <input id="agent-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} className="field" placeholder="agent@example.com" />
              <p className="mt-1.5 text-[11px] text-stone-500">This email is used for the agent&apos;s own sign-in.</p>
            </div>
            <div>
              <label htmlFor="agent-phone" className="label">Phone <span className="font-medium text-stone-400">(optional)</span></label>
              <input id="agent-phone" type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} className="field" placeholder="+91 98555 00000" />
            </div>
          </div>
          <div>
            <label htmlFor="agent-password" className="label">
              Dashboard login password <span className="font-medium text-stone-400">({editing && editing.has_login ? "leave blank to keep current" : "optional"})</span>
            </label>
            <input
              id="agent-password"
              type="password"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              className="field"
              placeholder={editing && editing.has_login ? "••••••••" : "At least 8 characters"}
              autoComplete="new-password"
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-stone-500">
              An agent with a login can sign in to this agency&apos;s dashboard. They see the same agency data and cannot
              open other agencies&apos; records.
            </p>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-white p-3.5">
            <input type="checkbox" checked={form.active} onChange={(e) => set("active", e.target.checked)} className="mt-0.5 size-4 accent-[#163f33]" />
            <span>
              <span className="block text-[13px] font-extrabold text-ink">Active</span>
              <span className="mt-0.5 block text-[11.5px] text-stone-500">Active agents can be assigned to new leads.</span>
            </span>
          </label>
          {error && (
            <p role="alert" className="rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{error}</p>
          )}
          <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => setModalOpen(false)} disabled={saving} className="btn btn-outline">Cancel</button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? <><Loader2 className="size-4 animate-spin" /> Saving…</> : editing ? "Save changes" : "Add agent"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Remove this agent?"
      >
        <p className="text-[14px] leading-relaxed text-[#4f5d56]">
          <span className="font-extrabold text-ink">{deleteTarget?.name}</span> will be removed from your team. Leads
          assigned to this agent become unassigned. This cannot be undone.
        </p>
        {deleteError && (
          <p role="alert" className="mt-4 rounded-xl bg-clay-light px-3.5 py-2.5 text-[12.5px] font-semibold text-clay-dark">{deleteError}</p>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="btn btn-outline">Keep agent</button>
          <button type="button" onClick={() => void confirmDelete()} disabled={deleting} className="btn btn-clay">
            {deleting ? <><Loader2 className="size-4 animate-spin" /> Removing…</> : <><Trash2 className="size-4" /> Remove agent</>}
          </button>
        </div>
      </Modal>
    </div>
  );
}
