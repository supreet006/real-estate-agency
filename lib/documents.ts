export const DOCUMENT_CATEGORIES = [
  "Title deed",
  "Ownership record",
  "Encumbrance certificate",
  "Tax receipt",
  "NOC or clearance",
  "Lease agreement",
  "Floor plan",
  "Other",
] as const;

export const DOCUMENT_STATUSES = ["Pending review", "Verified", "Needs attention"] as const;

export const DOCUMENT_DISCLAIMER =
  "Verification status is set by your team. It records that a staff member reviewed the uploaded copy. It is not a legal title check and does not prove ownership. The AI assistant does not verify documents.";

export function isDocumentCategory(value: string): boolean {
  return (DOCUMENT_CATEGORIES as readonly string[]).includes(value);
}

export function isDocumentStatus(value: string): boolean {
  return (DOCUMENT_STATUSES as readonly string[]).includes(value);
}

export function documentStatusTone(status: string): string {
  if (status === "Verified") return "bg-sage-light text-forest";
  if (status === "Needs attention") return "bg-clay-light text-clay-dark";
  return "bg-[#fbf0d9] text-[#8a6014]";
}
