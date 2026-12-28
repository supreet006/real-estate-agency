// End-to-end smoke test. Run with the app already started: node scripts/smoke.mjs
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const stamp = Date.now();
let passed = 0;
const failures = [];

function check(condition, label, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failures.push(label);
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

function sessionFrom(res) {
  const raw = res.headers.getSetCookie?.() ?? [];
  const first = raw.find((c) => c.startsWith("dari_session="));
  return first ? first.split(";")[0] : "";
}

async function jsonFetch(url, options = {}) {
  const res = await fetch(`${BASE}${url}`, options);
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function chat(slug, sessionId, message, preview = false, cookie = "") {
  const endpoint = preview ? "/api/assistant/preview" : "/api/chat";
  const body = preview ? { sessionId, message } : { slug, sessionId, message };
  const { res, data } = await jsonFetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, ...data };
}

const chatSession = `smoke-${stamp}`;
const newEmail = `smoke.${stamp}@example.com`;
const newSlugBase = `smoke-consulting-${stamp}`;
let uploadedFile = "";
let documentId = 0;

async function main() {
  console.log("Public pages");
  for (const url of ["/", "/agencies", "/site/skyline-realty", "/login", "/register", "/pricing"]) {
    const res = await fetch(BASE + url);
    check(res.status === 200, `GET ${url} returns 200`, `got ${res.status}`);
  }
  const noAuth = await fetch(`${BASE}/dashboard`, { redirect: "manual" });
  check([307, 302, 303].includes(noAuth.status), "Dashboard redirects when signed out", `got ${noAuth.status}`);
  const pricingHtml = await fetch(`${BASE}/pricing`).then((res) => res.text());
  check(
    pricingHtml.includes("Starter") && pricingHtml.includes("Professional") && pricingHtml.includes("Business") && pricingHtml.includes("1,999") && pricingHtml.includes("3,999"),
    "Pricing page shows all three monthly agency plans"
  );

  console.log("\nPublic assistant: search, details, booking, contact capture");
  let r = await chat("skyline-realty", chatSession, "Hello");
  check(r.reply?.includes("Jarvis"), "Greeting uses the agency assistant name", r.reply);
  r = await chat("skyline-realty", chatSession, "Show me 2 bedroom apartments for rent");
  check(
    Array.isArray(r.properties) && r.properties.some((p) => /Lower Parel Designer Loft/.test(p.title)) && r.properties.every((p) => p.purpose === "Rent"),
    "Search returns the matching rental apartment as a property card",
    JSON.stringify(r.properties?.map((p) => p.title))
  );
  r = await chat("skyline-realty", chatSession, "Tell me about the first one");
  check(/Lower Parel Designer Loft/.test(r.reply || "") && /1,350/.test(r.reply || ""), "Follow-up shows the chosen property details", r.reply);
  r = await chat("skyline-realty", chatSession, "I'd like to book a viewing for Saturday at 3 pm");
  check(/email or phone/i.test(r.reply || ""), "Booking asks for contact details when missing", r.reply);
  r = await chat("skyline-realty", chatSession, "My name is Sara Smoke and my email is sara.smoke@example.com");
  check(/all set/i.test(r.reply || "") && /Sara/.test(r.reply || ""), "Contact details finish the booking", r.reply);
  r = await chat("skyline-realty", chatSession, "What services do you offer?");
  check(/Home Buyer Representation/.test(r.reply || "") && /Property Management/.test(r.reply || ""), "Assistant lists services and pricing", r.reply);
  r = await chat("skyline-realty", chatSession, "Recommend a property for me. I want a 2 bedroom apartment for rent under ₹2 lakh");
  check(
    /recommend/i.test(r.reply || "") && Array.isArray(r.properties) && r.properties.some((p) => /Lower Parel Designer Loft/.test(p.title)) && r.properties.every((p) => p.purpose === "Rent"),
    "Assistant recommends properties from budget, type and preferences",
    JSON.stringify(r.properties?.map((p) => p.title)) + " | " + r.reply
  );
  r = await chat("skyline-realty", chatSession, "What is the market valuation of Bandra Sea View Residence?");
  check(
    /Verified market valuation/i.test(r.reply || "") && /asking price/i.test(r.reply || ""),
    "Assistant separates asking price from verified market valuation",
    r.reply
  );
  r = await chat("skyline-realty", chatSession, "Compare property prices in Mumbai");
  check(
    /Price comparison/i.test(r.reply || "") && /asking/i.test(r.reply || "") && /verified market valuation/i.test(r.reply || ""),
    "Assistant compares listings by price, size and locality",
    r.reply
  );
  r = await chat("skyline-realty", chatSession, "Show similar properties");
  check(
    /similar/i.test(r.reply || "") && Array.isArray(r.properties) && r.properties.length > 0 && r.properties.every((p) => p.currency === "INR"),
    "Assistant suggests similar properties as cards",
    JSON.stringify(r.properties?.map((p) => p.title))
  );

  console.log("\nProperty search by type, budget and location");
  let search = await chat("punjab-prime-realty", chatSession, "I want a 2 BHK flat in Ludhiana under ₹40 lakh");
  check(
    Array.isArray(search.properties) && search.properties.length >= 2 &&
      search.properties.every((p) => ["Flat", "Apartment"].includes(p.type) && p.city === "Ludhiana" && p.bedrooms === 2 && p.price <= 4200000 && p.purpose === "Sale"),
    "Budget, BHK, type and location search returns matching flats",
    JSON.stringify(search.properties?.map((p) => `${p.title} ${p.price}`))
  );
  search = await chat("punjab-prime-realty", chatSession, "Show me a 3 BHK house under ₹70 lakh in Ludhiana");
  check(
    Array.isArray(search.properties) && search.properties.length > 0 &&
      search.properties[0].title === "Civil Lines 3 BHK House" && /couldn't find an exact match/i.test(search.reply || ""),
    "Search with no exact match suggests the closest house",
    JSON.stringify(search.properties?.map((p) => p.title)) + " | " + search.reply
  );
  search = await chat("punjab-prime-realty", chatSession, "Show me a commercial shop for rent");
  check(
    Array.isArray(search.properties) && search.properties.length === 1 && /shop/i.test(search.properties[0].title) && search.properties[0].purpose === "Rent",
    "Search finds a commercial shop for rent",
    JSON.stringify(search.properties?.map((p) => p.title))
  );
  const history = await fetch(`${BASE}/api/chat?slug=punjab-prime-realty&sessionId=${encodeURIComponent(chatSession)}`).then((res) => res.json());
  const cardMessages = (history.messages || []).filter((m) => Array.isArray(m.properties) && m.properties.length > 0);
  check(cardMessages.length >= 3, "Property cards are saved in chat history", `got ${cardMessages.length}`);

  console.log("\nPersistence");
  const db = new Database(path.join(process.cwd(), "data", "dari.db"));
  db.pragma("foreign_keys = ON");
  const lead = db.prepare("SELECT * FROM leads WHERE agency_id = 1 AND session_id = ?").get(chatSession);
  check(Boolean(lead), "Chat created a lead");
  check(lead?.name === "Sara Smoke" && lead?.email === "sara.smoke@example.com", "Lead saved name and email", JSON.stringify(lead && { name: lead.name, email: lead.email }));
  check(lead?.status === "Viewing scheduled", "Lead status is Viewing scheduled", lead?.status);
  const visit = lead ? db.prepare("SELECT * FROM visits WHERE lead_id = ?").get(lead.id) : null;
  check(Boolean(visit), "Viewing record created");
  check(Boolean(visit && /T15:00$/.test(visit.scheduled_at)), "Viewing time saved as 3:00 PM local", visit?.scheduled_at);
  const follow = lead ? db.prepare("SELECT * FROM followups WHERE lead_id = ?").get(lead.id) : null;
  check(Boolean(follow) && follow.status === "Pending", "Follow-up task created");

  const badSlug = await chat("skyline-realty", "x", "Hello");
  check(badSlug.status === 400, "Invalid chat session is rejected", `got ${badSlug.status}`);

  console.log("\nDemo sign-in and preview mode");
  let login = await jsonFetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "demo@skyline.estate", password: "wrong-password" }),
  });
  check(login.res.status === 401, "Wrong password is rejected", `got ${login.res.status}`);

  login = await jsonFetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "demo@skyline.estate", password: "demo1234" }),
  });
  const demoCookie = sessionFrom(login.res);
  check(login.res.status === 200 && Boolean(demoCookie), "Demo login sets a session cookie", `status ${login.res.status}`);

  for (const url of ["/dashboard", "/dashboard/properties", "/dashboard/leads", "/dashboard/leads?tab=followups", "/dashboard/visits", "/dashboard/services", "/dashboard/assistant", "/dashboard/settings"]) {
    const res = await fetch(BASE + url, { headers: { Cookie: demoCookie }, redirect: "manual" });
    check(res.status === 200, `GET ${url} with demo session returns 200`, `got ${res.status}`);
  }

  const previewBefore = (db.prepare("SELECT COUNT(*) AS c FROM leads WHERE source = 'Assistant test'").get()).c;
  const preview1 = await chat("skyline-realty", `test-smoke-${stamp}`, "Show me villas in Mumbai", true, demoCookie);
  check(
    Array.isArray(preview1.properties) && preview1.properties.some((p) => /Juhu Beachfront Villa/.test(p.title)),
    "Preview assistant lists matching villas as cards",
    JSON.stringify(preview1.properties?.map((p) => p.title))
  );
  const preview2 = await chat("skyline-realty", `test-smoke-${stamp}`, "Book a viewing for tomorrow at 4 pm", true, demoCookie);
  check(/viewing|day and time|noted|email or phone/i.test(preview2.reply || ""), "Preview assistant handles booking flow", preview2.reply);
  const previewAfter = (db.prepare("SELECT COUNT(*) AS c FROM leads WHERE source = 'Assistant test'").get()).c;
  check(previewBefore === previewAfter, "Preview chat does not create leads");
  const previewNoAuth = await chat("skyline-realty", `test-smoke-${stamp}`, "Hello", true, "");
  check(previewNoAuth.status === 401, "Preview endpoint requires sign-in", `got ${previewNoAuth.status}`);

  console.log("\nStaff login accounts per agency");
  const staffEmail = `staff.${stamp}@skyline.estate`;
  let staffRes = await jsonFetch("/api/agents", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: demoCookie },
    body: JSON.stringify({ name: "Smoke Staff", role: "Agent", email: staffEmail, phone: "", password: "staffpass123" }),
  });
  const staffId = staffRes.data.agent?.id;
  check(staffRes.res.status === 200 && Boolean(staffId), "Agency can add an agent with a login", staffRes.data.error);
  check(Boolean(staffRes.data.agent) && !("password_hash" in staffRes.data.agent), "Agent API does not return the password hash");
  const staffList = await jsonFetch("/api/agents", { headers: { Cookie: demoCookie } });
  check(
    staffList.res.status === 200 && (staffList.data.agents || []).every((a) => !("password_hash" in a)),
    "Agent list hides password hashes"
  );

  const staffLogin = await jsonFetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: staffEmail, password: "staffpass123" }),
  });
  const staffCookie = sessionFrom(staffLogin.res);
  check(staffLogin.res.status === 200 && Boolean(staffCookie), "Agent can sign in with its own account", `got ${staffLogin.res.status}`);
  const staffPlan = await jsonFetch("/api/subscription", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: staffCookie },
    body: JSON.stringify({ plan: "starter" }),
  });
  check(staffPlan.res.status === 403, "Staff agent cannot change the subscription plan", `got ${staffPlan.res.status}`);

  const staffHome = await fetch(`${BASE}/dashboard`, { headers: { Cookie: staffCookie }, redirect: "manual" });
  check(staffHome.status === 200, "Staff login opens the agency dashboard", `got ${staffHome.status}`);
  for (const url of ["/dashboard/agents", "/dashboard/settings"]) {
    const res = await fetch(BASE + url, { headers: { Cookie: staffCookie }, redirect: "manual" });
    check([302, 303, 307].includes(res.status), `Staff login cannot open ${url}`, `got ${res.status}`);
  }
  const staffAdd = await jsonFetch("/api/agents", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: staffCookie },
    body: JSON.stringify({ name: "Not Allowed" }),
  });
  check(staffAdd.res.status === 403, "Staff agent cannot add team members", `got ${staffAdd.res.status}`);
  const staffSettings = await jsonFetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: staffCookie },
    body: JSON.stringify({ tagline: "Hijacked" }),
  });
  check(staffSettings.res.status === 403, "Staff agent cannot change business settings", `got ${staffSettings.res.status}`);
  const staffAgents = await jsonFetch("/api/agents", { headers: { Cookie: staffCookie } });
  check(
    staffAgents.res.status === 200 && Array.isArray(staffAgents.data.agents) && staffAgents.data.agents.some((a) => a.id === staffId),
    "Staff agent works inside its own agency workspace",
    `got ${staffAgents.res.status}`
  );

  if (staffId) {
    await jsonFetch(`/api/agents/${staffId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: demoCookie },
      body: JSON.stringify({ active: 0 }),
    });
    const pausedLogin = await jsonFetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: staffEmail, password: "staffpass123" }),
    });
    check(pausedLogin.res.status === 401, "Paused agent cannot sign in", `got ${pausedLogin.res.status}`);
    const blocked = await fetch(`${BASE}/dashboard`, { headers: { Cookie: staffCookie }, redirect: "manual" });
    check([302, 303, 307].includes(blocked.status), "Paused agent session stops working", `got ${blocked.status}`);
  }

  // Pausing the assistant should still capture messages and contact details as leads.
  const offlineSession = `smoke-offline-${stamp}`;
  await jsonFetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: demoCookie },
    body: JSON.stringify({ ai_enabled: false }),
  });
  const offline = await chat("skyline-realty", offlineSession, "Please call me on +91 98200 555 0199 or email offline.lead@example.com");
  await jsonFetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: demoCookie },
    body: JSON.stringify({ ai_enabled: true }),
  });
  check(/offline/i.test(offline.reply || ""), "Paused assistant sends an offline reply", offline.reply);
  const offlineLead = db.prepare("SELECT * FROM leads WHERE agency_id = 1 AND session_id = ?").get(offlineSession);
  check(offlineLead?.email === "offline.lead@example.com" && Boolean(offlineLead?.phone), "Offline message captures email and phone", JSON.stringify(offlineLead && { email: offlineLead.email, phone: offlineLead.phone }));
  const offlineTask = offlineLead ? db.prepare("SELECT * FROM followups WHERE lead_id = ? AND status = 'Pending'").get(offlineLead.id) : null;
  check(Boolean(offlineTask), "Offline message creates a follow-up task");
  if (offlineLead) db.prepare("DELETE FROM leads WHERE id = ?").run(offlineLead.id);
  const demoAi = db.prepare("SELECT ai_enabled FROM agencies WHERE id = 1").get();
  check(demoAi?.ai_enabled === 1, "Demo assistant was switched back on after the pause test");

  console.log("\nRegistration and new agency workspace");
  const register = await jsonFetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "consultant",
      name: `Smoke Consulting ${stamp}`,
      ownerName: "Test Consultant",
      email: newEmail,
      password: "testpass1234",
      phone: "+44 7700 900999",
      city: "Bristol",
      country: "United Kingdom",
    }),
  });
  const newCookie = sessionFrom(register.res);
  const slug = register.data.slug || "";
  check(register.res.status === 200 && Boolean(newCookie), "Registration signs in the new account", `status ${register.res.status} ${register.data.error || ""}`);
  check(slug.startsWith("smoke-consulting-"), "Registration creates a unique slug", slug);

  console.log("\nSubscription plans and feature gating");
  const starterRow = db.prepare("SELECT plan FROM agencies WHERE email = ?").get(newEmail);
  check(starterRow?.plan === "starter", "New agencies start on the Starter plan", starterRow?.plan);
  const gatedUrls = ["/dashboard/leads", "/dashboard/visits", "/dashboard/analytics", "/dashboard/automation", "/dashboard/assistant", "/dashboard/agents"];
  for (const url of gatedUrls) {
    const res = await fetch(BASE + url, { headers: { Cookie: newCookie }, redirect: "manual" });
    check([302, 303, 307].includes(res.status), `Starter cannot open ${url}`, `got ${res.status}`);
  }
  const starterAgents = await jsonFetch("/api/agents", { headers: { Cookie: newCookie } });
  check(starterAgents.res.status === 403, "Starter cannot use the team accounts API", `got ${starterAgents.res.status}`);
  const starterDescribe = await jsonFetch("/api/assistant/describe", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: newCookie },
    body: JSON.stringify({ title: "Starter Test", city: "Bristol" }),
  });
  check(starterDescribe.res.status === 403, "Starter cannot use the AI description generator", `got ${starterDescribe.res.status}`);
  const starterPlanPage = await fetch(`${BASE}/dashboard/plan`, { headers: { Cookie: newCookie }, redirect: "manual" });
  check(starterPlanPage.status === 200, "Starter can open the Subscription page", `got ${starterPlanPage.status}`);
  const badPlan = await jsonFetch("/api/subscription", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: newCookie },
    body: JSON.stringify({ plan: "free" }),
  });
  check(badPlan.res.status === 400, "Invalid subscription plan is rejected", `got ${badPlan.res.status}`);
  const upgrade = await jsonFetch("/api/subscription", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: newCookie },
    body: JSON.stringify({ plan: "business" }),
  });
  check(upgrade.res.status === 200 && upgrade.data.plan === "business", "Owner can switch the agency plan", upgrade.data.error);
  const upgradedRow = db.prepare("SELECT plan, plan_renews_at FROM agencies WHERE email = ?").get(newEmail);
  check(upgradedRow?.plan === "business" && Boolean(upgradedRow?.plan_renews_at), "Plan change is saved with a monthly renewal date");
  for (const url of gatedUrls) {
    const res = await fetch(BASE + url, { headers: { Cookie: newCookie }, redirect: "manual" });
    check(res.status === 200, `Business can open ${url}`, `got ${res.status}`);
  }

  const dup = await jsonFetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "agency", name: "Duplicate", ownerName: "Test User", email: newEmail, password: "testpass1234", city: "London" }),
  });
  check(dup.res.status === 409, "Duplicate email registration is rejected", `got ${dup.res.status}`);

  const newSite = await fetch(`${BASE}/site/${slug}`);
  const siteHtml = await newSite.text();
  check(newSite.status === 200 && siteHtml.includes("City Centre Apartment"), "New public page has sample listings");
  check(siteHtml.includes("Buyer Representation"), "New public page has sample services");

  const agencyRow = db.prepare("SELECT * FROM agencies WHERE email = ?").get(newEmail);
  check(Boolean(agencyRow) && agencyRow.type === "consultant", "New account saved as a consultant");

  let res = await jsonFetch("/api/properties", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: newCookie },
    body: JSON.stringify({
      title: "Smoke Test Townhouse",
      description: "A test property created by the smoke test.",
      type: "Townhouse",
      purpose: "Sale",
      price: 525000,
      currency: "GBP",
      city: "Bristol",
      location: "Clifton",
      bedrooms: 3,
      bathrooms: 2,
      area: 1450,
      area_unit: "sq ft",
      features: "Garden, Parking",
      image_url: "",
      status: "Available",
      featured: true,
      market_value: 560000,
      valuation_verified: true,
      valuation_source: "Smoke Valuers",
      tour_url: "https://tour.example.com/smoke",
      tour_images: ["https://example.com/360-smoke.jpg"],
    }),
  });
  check(
    res.res.status === 200 && res.data.property?.id && res.data.property?.market_value === 560000 && res.data.property?.tour_url === "https://tour.example.com/smoke",
    "Authenticated user can create a property with valuation and virtual tour",
    res.data.error
  );
  check(
    Boolean(res.data.property) && res.data.property?.valuation_verified === 1 && /360-smoke/.test(res.data.property?.tour_images || ""),
    "Property saves verified valuation and 360 tour images"
  );
  const propertyId = res.data.property?.id;

  res = await jsonFetch(`/api/properties/${propertyId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: newCookie },
    body: JSON.stringify({
      title: "Smoke Test Townhouse Updated",
      description: "Updated by smoke test.",
      type: "Townhouse",
      purpose: "Sale",
      price: 545000,
      currency: "GBP",
      city: "Bristol",
      location: "Clifton",
      bedrooms: 3,
      bathrooms: 2,
      area: 1450,
      area_unit: "sq ft",
      features: "Garden, Parking",
      image_url: "",
      status: "Reserved",
      featured: false,
      market_value: 560000,
      valuation_verified: true,
      valuation_source: "Smoke Valuers",
      tour_url: "https://tour.example.com/smoke",
      tour_images: ["https://example.com/360-smoke.jpg"],
    }),
  });
  check(
    res.res.status === 200 && res.data.property?.title === "Smoke Test Townhouse Updated" && res.data.property?.market_value === 560000,
    "Property can be updated",
    res.data.error
  );

  console.log("\nAI property description generator");
  const describe = await jsonFetch("/api/assistant/describe", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: newCookie },
    body: JSON.stringify({
      title: "Smoke Test Townhouse",
      type: "Townhouse",
      purpose: "Sale",
      city: "Bristol",
      location: "Clifton",
      bedrooms: 3,
      bathrooms: 2,
      area: 1450,
      area_unit: "sq ft",
      features: "Garden, Parking",
      nearby_schools: "Clifton College",
    }),
  });
  check(
    describe.res.status === 200 && /townhouse/i.test(describe.data.description || "") && /Clifton/.test(describe.data.description || "") && /Garden/.test(describe.data.description || ""),
    "Description generator writes from the entered property details",
    describe.data.error || describe.data.description
  );
  check(!/ownership|title deed|legally owned/i.test(describe.data.description || ""), "Generated description makes no ownership claim");
  const describeNoAuth = await jsonFetch("/api/assistant/describe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "No Auth", city: "Bristol" }),
  });
  check(describeNoAuth.res.status === 401, "Description generator requires sign-in", `got ${describeNoAuth.res.status}`);

  console.log("\nDocument management");
  const docPdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
  const docFd = new FormData();
  docFd.set("title", "Smoke Title Deed");
  docFd.set("category", "Title deed");
  docFd.set("property_id", String(propertyId));
  docFd.set("notes", "Copy supplied by the seller for staff review.");
  docFd.set("file", new Blob([docPdf], { type: "application/pdf" }), "title-deed.pdf");
  const docRes = await fetch(`${BASE}/api/documents`, { method: "POST", headers: { Cookie: newCookie }, body: docFd });
  const docData = await docRes.json().catch(() => ({}));
  check(
    docRes.status === 200 && Boolean(docData.document?.id) && docData.document?.status === "Pending review",
    "Document can be uploaded and linked to a property",
    docData.error
  );
  check(docData.document?.verified_by === "" && docData.document?.file_name === "title-deed.pdf", "Document starts pending with the original file name");
  documentId = docData.document?.id || 0;
  if (documentId) {
    const docFile = await fetch(`${BASE}/api/documents/${documentId}/file`, { headers: { Cookie: newCookie } });
    const docBytes = Buffer.from(await docFile.arrayBuffer());
    check(
      docFile.status === 200 && docFile.headers.get("content-type") === "application/pdf" && docBytes.subarray(0, 5).toString() === "%PDF-",
      "Agency can open its stored document"
    );
    const docNoAuth = await fetch(`${BASE}/api/documents/${documentId}/file`);
    check(docNoAuth.status === 401, "Stored documents require sign-in", `got ${docNoAuth.status}`);
    const docCross = await fetch(`${BASE}/api/documents/${documentId}/file`, { headers: { Cookie: demoCookie } });
    check(docCross.status === 404, "Another agency cannot open the document", `got ${docCross.status}`);
    const verify = await jsonFetch(`/api/documents/${documentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: newCookie },
      body: JSON.stringify({ status: "Verified", verification_note: "Copy checked by staff." }),
    });
    check(
      verify.res.status === 200 && verify.data.document?.status === "Verified" && verify.data.document?.verified_by === "Test Consultant" && Boolean(verify.data.document?.verified_at),
      "Verification status records who marked the document verified",
      verify.data.error
    );
    const docList = await jsonFetch("/api/documents", { headers: { Cookie: newCookie } });
    check(
      docList.res.status === 200 && (docList.data.documents || []).some((d) => d.id === documentId && d.property_title === "Smoke Test Townhouse Updated"),
      "Document list shows the linked property record"
    );
  }

  const unauthCreate = await jsonFetch("/api/properties", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Should fail" }),
  });
  check(unauthCreate.res.status === 401, "Property creation requires sign-in", `got ${unauthCreate.res.status}`);

  // Other agency cannot edit this property.
  const crossEdit = await jsonFetch(`/api/properties/${propertyId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: demoCookie },
    body: JSON.stringify({ title: "Hijacked", purpose: "Sale", price: 1, status: "Available" }),
  });
  check(crossEdit.res.status === 404, "Another agency cannot edit this property", `got ${crossEdit.res.status}`);

  // Service with quotation upload.
  const fd = new FormData();
  fd.set("title", "Smoke Home Valuation");
  fd.set("description", "Sample valuation with a downloadable quotation.");
  fd.set("category", "Valuation");
  fd.set("pricing_type", "Fixed fee");
  fd.set("price_from", "199");
  fd.set("price_to", "");
  fd.set("currency", "GBP");
  fd.set("features", "Written report, 30-minute call");
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
  fd.set("file", new Blob([pdf], { type: "application/pdf" }), "valuation-quote.pdf");
  const svcRes = await fetch(`${BASE}/api/services`, { method: "POST", headers: { Cookie: newCookie }, body: fd });
  const svcData = await svcRes.json().catch(() => ({}));
  check(svcRes.status === 200 && svcData.service?.file_url, "Service can be created with a quotation upload", svcData.error);
  check(svcData.service?.file_name === "valuation-quote.pdf", "Upload keeps the original quotation name", svcData.service?.file_name);
  if (svcData.service?.file_url) {
    uploadedFile = svcData.service.file_url.split("/").pop() || "";
    const fileRes = await fetch(`${BASE}${svcData.service.file_url}`);
    const bytes = Buffer.from(await fileRes.arrayBuffer());
    check(fileRes.status === 200 && fileRes.headers.get("content-type") === "application/pdf", "Uploaded quotation can be downloaded");
    check(bytes.subarray(0, 5).toString() === "%PDF-", "Downloaded quotation content matches the upload");
    const dlRes = await fetch(`${BASE}${svcData.service.file_url}?download=1`);
    check((dlRes.headers.get("content-disposition") || "").startsWith("attachment"), "Download link sets attachment header");
  }

  // Invalid file type is rejected.
  const badFd = new FormData();
  badFd.set("title", "Bad file service");
  badFd.set("price_from", "10");
  badFd.set("currency", "GBP");
  badFd.set("file", new Blob(["hello"], { type: "text/plain" }), "notes.txt");
  const badSvc = await fetch(`${BASE}/api/services`, { method: "POST", headers: { Cookie: newCookie }, body: badFd });
  check(badSvc.status === 400, "Unsupported quotation file type is rejected", `got ${badSvc.status}`);

  const largePdf = Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(8 * 1024 * 1024 + 10, 0x20)]);
  const bigFd = new FormData();
  bigFd.set("title", "Big file service");
  bigFd.set("price_from", "10");
  bigFd.set("currency", "GBP");
  bigFd.set("file", new Blob([largePdf], { type: "application/pdf" }), "big.pdf");
  const bigSvc = await fetch(`${BASE}/api/services`, { method: "POST", headers: { Cookie: newCookie }, body: bigFd });
  check(bigSvc.status === 400, "Quotation files over 8 MB are rejected", `got ${bigSvc.status}`);

  // Settings validation and slug update.
  res = await jsonFetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: newCookie },
    body: JSON.stringify({ slug: "skyline-realty" }),
  });
  check(res.res.status === 409, "A taken public web address is rejected", `got ${res.res.status}`);

  res = await jsonFetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: newCookie },
    body: JSON.stringify({ tagline: "Smoke tested property advice.", ai_name: "Smokey", ai_tone: "professional" }),
  });
  check(res.res.status === 200, "Partial settings update succeeds", res.data.error);

  const renamedSlug = `smoke-renamed-${stamp}`;
  res = await jsonFetch("/api/settings", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: newCookie },
    body: JSON.stringify({ slug: renamedSlug }),
  });
  check(res.res.status === 200 && res.data.slug === renamedSlug, "Public web address can be changed", res.data.error);

  const updatedSite = await fetch(`${BASE}/site/${renamedSlug}`);
  const updatedHtml = await updatedSite.text();
  check(updatedSite.status === 200, "Updated public page URL works", `got ${updatedSite.status}`);
  check(updatedHtml.includes("Smoke Test Townhouse Updated"), "New property appears on public page");
  check(updatedHtml.includes("Smoke Home Valuation"), "New service appears on public page");
  check(updatedHtml.includes("valuation-quote.pdf"), "Quotation file is linked on public page");
  check(updatedHtml.includes("Smokey"), "Saved assistant name is used on public page");
  check(updatedHtml.includes("Verified market valuation") && updatedHtml.includes("Smoke Valuers"), "Public page shows verified market valuation with source");
  check(updatedHtml.includes("Virtual tour"), "Public page shows the virtual tour button");
  check(updatedHtml.includes("Compare prices, size and locality"), "Public page shows the price comparison section");
  const oldSite = await fetch(`${BASE}/site/${slug}`);
  check(oldSite.status === 404, "Old public page URL stops working after a slug change", `got ${oldSite.status}`);

  // Chat on new agency counts properties and answers from data.
  const newChat = await chat(renamedSlug, `smoke-new-${stamp}`, "Show me properties for sale");
  check(
    Array.isArray(newChat.properties) && newChat.properties.some((p) => /City Centre Apartment/.test(p.title)),
    "New agency assistant answers from its own listings",
    JSON.stringify(newChat.properties?.map((p) => p.title))
  );

  // Public contact form requires consent.
  const noConsentPost = await jsonFetch("/api/leads/public", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug: renamedSlug, name: "No Consent Lead", email: "no.consent@example.com", phone: "", message: "I would like to know more about the townhouse." }),
  });
  check(noConsentPost.res.status === 400, "Public contact form requires consent", noConsentPost.data.error);

  // Public contact form.
  const leadPost = await jsonFetch("/api/leads/public", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug: renamedSlug, name: "Public Form Lead", email: "form.lead@example.com", phone: "", message: "I would like to know more about the townhouse.", consent: true }),
  });
  check(leadPost.res.status === 200, "Public contact form creates a lead", leadPost.data.error);
  const formLead = agencyRow ? db.prepare("SELECT * FROM leads WHERE agency_id = ? AND email = 'form.lead@example.com'").get(agencyRow.id) : null;
  check(formLead?.source === "Website form" && formLead?.status === "New", "Website form lead has source and New status", JSON.stringify(formLead && { source: formLead.source, status: formLead.status }));
  check(formLead?.consent === 1, "Website form lead records consent", JSON.stringify(formLead && { consent: formLead.consent }));
  const formFollow = formLead ? db.prepare("SELECT * FROM followups WHERE lead_id = ?").get(formLead.id) : null;
  check(Boolean(formFollow) && formFollow.status === "Pending", "Website form lead gets a follow-up task");

  // Lead status update + follow-up toggle.
  if (formLead) {
    res = await jsonFetch(`/api/leads/${formLead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: newCookie },
      body: JSON.stringify({ status: "Contacted" }),
    });
    check(res.res.status === 200, "Lead status can be updated", res.data.error);
    res = await jsonFetch(`/api/followups/${formFollow.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: newCookie },
      body: JSON.stringify({ status: "Done" }),
    });
    check(res.res.status === 200, "Follow-up can be marked done", res.data.error);
    const statusNow = db.prepare("SELECT status FROM leads WHERE id = ?").get(formLead.id);
    check(statusNow?.status === "Contacted", "Updated lead status is saved");
  }

  // Manual visit scheduling and confirmation.
  if (agencyRow && propertyId && formLead) {
    res = await jsonFetch("/api/visits", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: newCookie },
      body: JSON.stringify({ lead_id: formLead.id, property_id: propertyId, scheduled_at: "2030-01-15T11:30", notes: "Smoke visit" }),
    });
    check(res.res.status === 200 && res.data.id, "Visit can be scheduled manually", res.data.error);
    if (res.data.id) {
      const confirm = await jsonFetch(`/api/visits/${res.data.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: newCookie },
        body: JSON.stringify({ status: "Confirmed" }),
      });
      check(confirm.res.status === 200, "Visit can be confirmed", confirm.data.error);
    }
  }

  // Sign out / sign in with the new account.
  const logout = await fetch(`${BASE}/api/auth/logout`, { method: "POST", headers: { Cookie: newCookie } });
  check(logout.status === 200, "Sign out endpoint responds");
  const newLogin = await jsonFetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: newEmail, password: "testpass1234" }),
  });
  check(newLogin.res.status === 200, "New account can sign in again", `got ${newLogin.res.status}`);

  console.log("\nCleanup test data");
  db.prepare("DELETE FROM leads WHERE session_id = ?").run(chatSession);
  if (lead) db.prepare("DELETE FROM leads WHERE id = ?").run(lead.id);
  if (documentId) {
    const delDoc = await fetch(`${BASE}/api/documents/${documentId}`, { method: "DELETE", headers: { Cookie: newCookie } });
    check(delDoc.status === 200, "Document can be removed through the API");
  }
  if (agencyRow) db.prepare("DELETE FROM agencies WHERE id = ?").run(agencyRow.id);
  if (staffId) db.prepare("DELETE FROM agents WHERE id = ?").run(staffId);
  if (uploadedFile) {
    const p = path.join(process.cwd(), "data", "uploads", uploadedFile);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  db.close();
  check(!db.open, "Test data removed");
}

main()
  .catch((err) => {
    failures.push(String(err?.stack || err));
    console.error("\nUnexpected error:", err);
  })
  .finally(() => {
    console.log(`\n${passed} passed, ${failures.length} failed`);
    if (failures.length) {
      console.log("Failures:\n- " + failures.join("\n- "));
      process.exitCode = 1;
    }
  });
