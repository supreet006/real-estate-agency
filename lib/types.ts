export type AgencyType = "agency" | "consultant";

export interface Agency {
  id: number;
  slug: string;
  name: string;
  type: AgencyType;
  owner_name: string;
  email: string;
  password_hash: string;
  phone: string;
  whatsapp: string;
  city: string;
  country: string;
  address: string;
  tagline: string;
  about: string;
  specialities: string;
  license_no: string;
  website: string;
  years_experience: number;
  cover_url: string;
  ai_name: string;
  ai_greeting: string;
  ai_tone: "friendly" | "professional" | "concise";
  ai_enabled: number;
  plan: "starter" | "professional" | "business";
  plan_started_at: string;
  plan_renews_at: string;
  suspended: number;
  email_verified: number;
  email_verified_at: string;
  created_at: string;
}

export interface PlatformAdmin {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
}

export type PublicAgency = Omit<Agency, "password_hash" | "email"> & { email?: string };

export interface Property {
  id: number;
  agency_id: number;
  title: string;
  description: string;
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
  image_url: string;
  images: string;
  latitude: number | null;
  longitude: number | null;
  nearby: string;
  status: "Available" | "Reserved" | "Sold" | "Rented";
  featured: number;
  view_count: number;
  market_value: number | null;
  valuation_verified: number;
  valuation_source: string;
  tour_url: string;
  tour_images: string;
  created_at: string;
}

export interface ChatPropertyData {
  id: number;
  title: string;
  type: string;
  purpose: "Sale" | "Rent";
  price: number;
  currency: string;
  location: string;
  city: string;
  bedrooms: number;
  bathrooms: number;
  area: number;
  area_unit: string;
  image_url: string;
  status: Property["status"];
}

export interface Service {
  id: number;
  agency_id: number;
  title: string;
  description: string;
  category: string;
  pricing_type: string;
  price_from: number;
  price_to: number | null;
  currency: string;
  features: string;
  file_url: string;
  file_name: string;
  created_at: string;
}

export type DocumentStatus = "Pending review" | "Verified" | "Needs attention";

export interface PropertyDocument {
  id: number;
  agency_id: number;
  property_id: number | null;
  title: string;
  category: string;
  notes: string;
  file_url: string;
  file_name: string;
  status: DocumentStatus;
  verification_note: string;
  verified_by: string;
  verified_at: string;
  created_at: string;
}

export interface PropertyDocumentWithProperty extends PropertyDocument {
  property_title: string | null;
}

export interface Agent {
  id: number;
  agency_id: number;
  name: string;
  email: string;
  phone: string;
  role: string;
  active: number;
  password_hash: string;
  created_at: string;
}

export type PublicAgent = Omit<Agent, "password_hash"> & { has_login: number };

export type StaffRole = "Owner" | "Manager" | "Agent";

export interface LeadPreferences {
  purpose?: "Sale" | "Rent";
  types?: string[];
  bedrooms?: number | null;
  locations?: string[];
}

export type LeadStatus =
  | "New"
  | "Contacted"
  | "Qualified"
  | "Viewing scheduled"
  | "Won"
  | "Lost";

export interface Lead {
  id: number;
  agency_id: number;
  session_id: string;
  name: string;
  email: string;
  phone: string;
  source: string;
  interest: string;
  message: string;
  status: LeadStatus;
  context: string;
  consent: number;
  budget: number;
  budget_currency: string;
  preferences: string;
  summary: string;
  agent_id: number | null;
  created_at: string;
}

export interface LeadWithAgent extends Lead {
  agent_name: string | null;
}

export interface ChatMessage {
  id: number;
  lead_id: number;
  agency_id: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface Visit {
  id: number;
  agency_id: number;
  lead_id: number;
  property_id: number;
  scheduled_at: string;
  status: "Pending" | "Confirmed" | "Completed" | "Cancelled";
  notes: string;
  created_at: string;
}

export interface VisitNotification {
  id: number;
  agency_id: number;
  visit_id: number;
  channel: "Email" | "WhatsApp";
  recipient: string;
  subject: string;
  body: string;
  status: "Queued" | "Sent";
  attempts: number;
  last_error: string;
  created_at: string;
}

export interface VisitWithRelations extends Visit {
  lead_name: string;
  lead_email: string;
  lead_phone: string;
  property_title: string;
  property_location: string;
  agent_id: number | null;
  agent_name: string | null;
  notifications?: VisitNotification[];
}

export type AutomationMessageType =
  | "Enquiry confirmation"
  | "Agent lead alert"
  | "Agent visit alert"
  | "Appointment reminder";

export type AutomationMessageStatus = "Scheduled" | "Queued" | "Sent" | "Cancelled";

export interface AutomationMessage {
  id: number;
  agency_id: number;
  lead_id: number | null;
  visit_id: number | null;
  agent_id: number | null;
  type: AutomationMessageType;
  channel: "Email" | "WhatsApp";
  recipient: string;
  subject: string;
  body: string;
  status: AutomationMessageStatus;
  attempts: number;
  last_error: string;
  scheduled_for: string | null;
  created_at: string;
  sent_at: string | null;
}

export interface AutomationLogEntry {
  id: number;
  agency_id: number;
  lead_id: number | null;
  visit_id: number | null;
  type: string;
  detail: string;
  created_at: string;
}

export interface Followup {
  id: number;
  agency_id: number;
  lead_id: number;
  title: string;
  channel: "Email" | "WhatsApp" | "Call";
  due_at: string;
  status: "Pending" | "Done";
  created_at: string;
}

export interface FollowupWithLead extends Followup {
  lead_name: string;
  lead_email: string;
  lead_phone: string;
}

export type CallStatus = "Missed" | "Returned" | "Answered";

export interface CallLog {
  id: number;
  agency_id: number;
  lead_id: number | null;
  caller_name: string;
  phone: string;
  status: CallStatus;
  note: string;
  source: string;
  called_at: string;
  created_at: string;
}

export interface CallLogWithLead extends CallLog {
  lead_name: string | null;
  lead_status: string | null;
}

export interface DirectoryAgency {
  id: number;
  slug: string;
  name: string;
  type: AgencyType;
  city: string;
  country: string;
  tagline: string;
  specialities: string;
  cover_url: string;
  years_experience: number;
  property_count: number;
  featured_property_image: string | null;
}
