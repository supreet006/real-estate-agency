import type { LeadStatus } from "./types";

export function leadStatusBadge(status: string): string {
  switch (status) {
    case "New":
      return "bg-clay-light text-clay-dark";
    case "Contacted":
      return "bg-[#eef0e8] text-[#55604f]";
    case "Qualified":
      return "bg-[#e8eef7] text-[#3a5878]";
    case "Viewing scheduled":
      return "bg-sage-light text-forest";
    case "Won":
      return "bg-[#dff0e3] text-[#27633f]";
    case "Lost":
      return "bg-stone-200 text-stone-600";
    default:
      return "bg-stone-100 text-stone-600";
  }
}

export function visitStatusBadge(status: string): string {
  switch (status) {
    case "Pending":
      return "bg-clay-light text-clay-dark";
    case "Confirmed":
      return "bg-sage-light text-forest";
    case "Completed":
      return "bg-[#e8eef7] text-[#3a5878]";
    case "Cancelled":
      return "bg-stone-200 text-stone-600";
    default:
      return "bg-stone-100 text-stone-600";
  }
}

export function propertyStatusBadge(status: string): string {
  switch (status) {
    case "Available":
      return "bg-sage-light text-forest";
    case "Reserved":
      return "bg-[#fbf0d9] text-[#8a6014]";
    case "Rented":
      return "bg-[#e5eef5] text-[#315a78]";
    default:
      return "bg-stone-200 text-stone-600";
  }
}

export const LEAD_STATUSES: LeadStatus[] = ["New", "Contacted", "Qualified", "Viewing scheduled", "Won", "Lost"];
export const VISIT_STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"] as const;
