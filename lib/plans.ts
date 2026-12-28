export type PlanId = "starter" | "professional" | "business";

export type PlanFeature = "crm" | "appointments" | "agents" | "assistantStudio" | "automation" | "analytics";

export interface PlanDefinition {
  id: PlanId;
  name: string;
  price: number;
  priceLabel: string;
  summary: string;
  features: string[];
}

export const PLAN_ORDER: PlanId[] = ["starter", "professional", "business"];

export const PLANS: PlanDefinition[] = [
  {
    id: "starter",
    name: "Starter",
    price: 999,
    priceLabel: "₹999",
    summary: "Property management + basic chatbot",
    features: [
      "Property listings and your own public agency page",
      "Basic AI chat widget on your public page",
      "Services, quotations and documents",
      "Lead capture from chat and the contact form",
    ],
  },
  {
    id: "professional",
    name: "Professional",
    price: 1999,
    priceLabel: "₹1,999",
    summary: "CRM + AI chatbot + appointments",
    features: [
      "Everything in Starter",
      "CRM: lead pipeline, follow-ups and team accounts",
      "Appointments: viewing requests and visit scheduling",
      "Custom AI assistant name, greeting and tone",
    ],
  },
  {
    id: "business",
    name: "Business",
    price: 3999,
    priceLabel: "₹3,999",
    summary: "All features + automation + analytics",
    features: [
      "Everything in Professional",
      "Automation rules, queued messages and activity log",
      "Analytics: views, leads and agent performance",
    ],
  },
];

export const FEATURE_MIN_PLAN: Record<PlanFeature, PlanId> = {
  crm: "professional",
  appointments: "professional",
  agents: "professional",
  assistantStudio: "professional",
  automation: "business",
  analytics: "business",
};

export const FEATURE_LABELS: Record<PlanFeature, string> = {
  crm: "CRM and leads",
  appointments: "Appointments",
  agents: "Team accounts",
  assistantStudio: "Custom AI assistant",
  automation: "Automation",
  analytics: "Analytics",
};

export const PRICING_NOTE =
  "These prices are proposed for testing with customers. They are not guaranteed market rates.";

export const BILLING_NOTE =
  "Payment collection is not connected in this version. Changing a plan changes the features available in your workspace for testing.";

export function normalizePlan(value: unknown): PlanId {
  return value === "professional" || value === "business" || value === "starter" ? value : "starter";
}

export function isValidPlan(value: unknown): value is PlanId {
  return value === "starter" || value === "professional" || value === "business";
}

export function getPlan(value: unknown): PlanDefinition {
  const id = normalizePlan(value);
  return PLANS.find((plan) => plan.id === id) ?? PLANS[0];
}

export function planAllows(plan: unknown, feature: PlanFeature): boolean {
  const current = PLAN_ORDER.indexOf(normalizePlan(plan));
  const required = PLAN_ORDER.indexOf(FEATURE_MIN_PLAN[feature]);
  return current >= required;
}

export function requiredPlanForFeature(feature: PlanFeature): PlanDefinition {
  return getPlan(FEATURE_MIN_PLAN[feature]);
}

export function planRequiredError(feature: PlanFeature): string {
  const plan = requiredPlanForFeature(feature);
  return `${FEATURE_LABELS[feature]} is included in the ${plan.name} plan (${plan.priceLabel}/month). Change your plan in Subscription.`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function localStamp(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Local timestamp for "now", matching the format used in the database. */
export function nowStamp(from = new Date()): string {
  return localStamp(from);
}

/** Local timestamp one month from now, clamped to the last day of the month. */
export function monthFromNowStamp(from = new Date()): string {
  const date = new Date(from);
  const day = date.getDate();
  date.setMonth(date.getMonth() + 1);
  if (date.getDate() < day) date.setDate(0);
  return localStamp(date);
}
