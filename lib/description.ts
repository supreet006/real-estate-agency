import { aiConfigured, chatCompletion } from "./ai";

export interface DescriptionInput {
  title: string;
  type: string;
  purpose: "Sale" | "Rent";
  price: number;
  currency: string;
  city: string;
  location: string;
  bedrooms: number;
  bathrooms: number;
  area: number;
  area_unit: string;
  features: string;
  nearby_schools: string;
  nearby_hospitals: string;
  nearby_markets: string;
  agency_name?: string;
}

function listJoin(items: string[]): string {
  if (items.length <= 1) return items[0] || "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function splitValues(value: string): string[] {
  return value
    .split(/[,\n;]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);
}

/** Builds a factual description from the property fields without any external service. */
export function buildFallbackDescription(input: DescriptionInput): string {
  const type = (input.type || "property").toLowerCase();
  const place = [input.location, input.city].filter(Boolean).join(", ");
  const purpose = input.purpose === "Rent" ? "available for rent" : "available for sale";
  const facts: string[] = [];
  if (input.bedrooms > 0) facts.push(`${input.bedrooms} bedroom${input.bedrooms === 1 ? "" : "s"}`);
  if (input.bathrooms > 0) facts.push(`${input.bathrooms} bathroom${input.bathrooms === 1 ? "" : "s"}`);
  if (input.area > 0) facts.push(`${input.area.toLocaleString("en-US")} ${input.area_unit || "sq ft"}`);

  const paragraphs: string[] = [];
  const intro = `This ${type}${place ? ` in ${place}` : ""} is ${purpose}`;
  paragraphs.push(facts.length ? `${intro} and offers ${listJoin(facts)}.` : `${intro}.`);

  const features = splitValues(input.features);
  if (features.length) {
    paragraphs.push(`Key features include ${listJoin(features.slice(0, 6))}.`);
  }

  const nearby: string[] = [];
  if (splitValues(input.nearby_schools).length) nearby.push("schools");
  if (splitValues(input.nearby_hospitals).length) nearby.push("hospitals");
  if (splitValues(input.nearby_markets).length) nearby.push("markets");
  if (nearby.length) {
    paragraphs.push(`The property is well placed near ${listJoin(nearby)}.`);
  }

  paragraphs.push(
    input.purpose === "Rent"
      ? "A practical choice for tenants looking for a well-located rental."
      : "A well-presented option for buyers looking for a well-located property."
  );
  return paragraphs.join(" ");
}

function factsForPrompt(input: DescriptionInput): string {
  const lines = [
    `Title: ${input.title}`,
    `Type: ${input.type}`,
    `Purpose: ${input.purpose === "Rent" ? "For rent" : "For sale"}`,
    `Location: ${[input.location, input.city].filter(Boolean).join(", ") || "Not given"}`,
  ];
  if (input.bedrooms > 0) lines.push(`Bedrooms: ${input.bedrooms}`);
  if (input.bathrooms > 0) lines.push(`Bathrooms: ${input.bathrooms}`);
  if (input.area > 0) lines.push(`Size: ${input.area} ${input.area_unit}`);
  if (input.features.trim()) lines.push(`Features: ${input.features.trim()}`);
  const nearby = [
    splitValues(input.nearby_schools).length ? `schools: ${splitValues(input.nearby_schools).join(", ")}` : "",
    splitValues(input.nearby_hospitals).length ? `hospitals: ${splitValues(input.nearby_hospitals).join(", ")}` : "",
    splitValues(input.nearby_markets).length ? `markets: ${splitValues(input.nearby_markets).join(", ")}` : "",
  ].filter(Boolean);
  if (nearby.length) lines.push(`Nearby: ${nearby.join("; ")}`);
  if (input.agency_name) lines.push(`Agency: ${input.agency_name}`);
  return lines.join("\n");
}

async function openAiDescription(input: DescriptionInput): Promise<string | null> {
  if (!aiConfigured()) return null;
  return chatCompletion({
    messages: [
      {
        role: "system",
        content:
          "You write professional real estate listing descriptions. Use 70 to 110 words in 2 or 3 short paragraphs. Use only the facts given. Do not invent features, sizes, prices, nearby places, approvals, legal status or ownership. Never claim legal ownership or verified title. Do not use discriminatory language. Do not mention AI. Return only the description text.",
      },
      { role: "user", content: `Property facts:\n${factsForPrompt(input)}` },
    ],
    temperature: 0.5,
    maxTokens: 240,
    timeoutMs: 9000,
  });
}

/**
 * Generates a listing description. Uses OpenAI when configured, otherwise a
 * built-in template built only from the facts the agent entered.
 */
export async function generatePropertyDescription(
  input: DescriptionInput
): Promise<{ description: string; source: "openai" | "template" }> {
  const generated = await openAiDescription(input);
  if (generated) return { description: generated, source: "openai" };
  return { description: buildFallbackDescription(input), source: "template" };
}
