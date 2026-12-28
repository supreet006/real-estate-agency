import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { formatServicePrice, splitList } from "./format";
import { hashPassword } from "./password";
import { ensureLeadSummaries } from "./automation";
import { ensurePriceHistory } from "./areas";

const globalForDb = globalThis as unknown as { __dariDb?: Database.Database };

function dbPath(): string {
  const configured = process.env.DATABASE_PATH;
  const file = configured && configured.trim() ? configured : path.join(process.cwd(), "data", "dari.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  return file;
}

export function getDb(): Database.Database {
  if (globalForDb.__dariDb) return globalForDb.__dariDb;
  const db = new Database(dbPath());
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  // Wait for a lock instead of failing when another process (for example Django) writes at the same time.
  db.pragma("busy_timeout = 10000");
  migrate(db);
  seed(db);
  ensureIndiaDemo(db);
  ensureSkylineCities(db);
  ensurePunjabFocus(db);
  ensureDemoPhotos(db);
  ensureRealisticPhotos(db);
  ensureLudhianaDemo(db);
  ensureDemoPlans(db);
  ensureDemoLocations(db);
  ensureDemoViews(db);
  ensureSampleQuotations(db);
  ensureAgents(db);
  ensureDemoAgentLogin(db);
  ensureDemoValuations(db);
  ensureCurrentMarketPrices(db);
  ensurePlatformDefaults(db);
  ensureLeadSummaries(db);
  ensurePriceHistory(db);
  globalForDb.__dariDb = db;
  return db;
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agencies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'agency',
      owner_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      whatsapp TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      country TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      tagline TEXT NOT NULL DEFAULT '',
      about TEXT NOT NULL DEFAULT '',
      specialities TEXT NOT NULL DEFAULT '',
      license_no TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      years_experience INTEGER NOT NULL DEFAULT 0,
      cover_url TEXT NOT NULL DEFAULT '',
      ai_name TEXT NOT NULL DEFAULT 'PropElite Assistant',
      ai_greeting TEXT NOT NULL DEFAULT 'Hi! I can help you find a property, answer questions and book a viewing. What are you looking for?',
      ai_tone TEXT NOT NULL DEFAULT 'friendly',
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      plan TEXT NOT NULL DEFAULT 'starter',
      plan_started_at TEXT NOT NULL DEFAULT '',
      plan_renews_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS properties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'Apartment',
      purpose TEXT NOT NULL DEFAULT 'Sale',
      price INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      city TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      bedrooms INTEGER NOT NULL DEFAULT 0,
      bathrooms INTEGER NOT NULL DEFAULT 0,
      area INTEGER NOT NULL DEFAULT 0,
      area_unit TEXT NOT NULL DEFAULT 'sq ft',
      features TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      images TEXT NOT NULL DEFAULT '[]',
      latitude REAL,
      longitude REAL,
      nearby TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Available',
      featured INTEGER NOT NULL DEFAULT 0,
      view_count INTEGER NOT NULL DEFAULT 0,
      market_value INTEGER,
      valuation_verified INTEGER NOT NULL DEFAULT 0,
      valuation_source TEXT NOT NULL DEFAULT '',
      tour_url TEXT NOT NULL DEFAULT '',
      tour_images TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Service',
      pricing_type TEXT NOT NULL DEFAULT 'Starting from',
      price_from REAL NOT NULL DEFAULT 0,
      price_to REAL,
      currency TEXT NOT NULL DEFAULT 'USD',
      features TEXT NOT NULL DEFAULT '',
      file_url TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS property_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      property_id INTEGER REFERENCES properties(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Other',
      notes TEXT NOT NULL DEFAULT '',
      file_url TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending review',
      verification_note TEXT NOT NULL DEFAULT '',
      verified_by TEXT NOT NULL DEFAULT '',
      verified_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS agents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'Agent',
      active INTEGER NOT NULL DEFAULT 1,
      password_hash TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'Website enquiry',
      interest TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'New',
      context TEXT NOT NULL DEFAULT '{}',
      consent INTEGER NOT NULL DEFAULT 0,
      budget INTEGER NOT NULL DEFAULT 0,
      budget_currency TEXT NOT NULL DEFAULT '',
      preferences TEXT NOT NULL DEFAULT '{}',
      summary TEXT NOT NULL DEFAULT '',
      agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      meta TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS followups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'Email',
      due_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS visit_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      visit_id INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
      channel TEXT NOT NULL DEFAULT 'Email',
      recipient TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Queued',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS automation_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
      visit_id INTEGER REFERENCES visits(id) ON DELETE CASCADE,
      agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL,
      type TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'Email',
      recipient TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Queued',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT NOT NULL DEFAULT '',
      scheduled_for TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      sent_at TEXT
    );

    CREATE TABLE IF NOT EXISTS automation_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      lead_id INTEGER REFERENCES leads(id) ON DELETE CASCADE,
      visit_id INTEGER REFERENCES visits(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_properties_agency ON properties(agency_id);
    CREATE INDEX IF NOT EXISTS idx_services_agency ON services(agency_id);
    CREATE INDEX IF NOT EXISTS idx_leads_agency ON leads(agency_id);
    CREATE INDEX IF NOT EXISTS idx_leads_session ON leads(agency_id, session_id);
    CREATE INDEX IF NOT EXISTS idx_messages_lead ON messages(lead_id);
    CREATE INDEX IF NOT EXISTS idx_visits_agency ON visits(agency_id);
    CREATE INDEX IF NOT EXISTS idx_visit_notifications_visit ON visit_notifications(visit_id);
    CREATE INDEX IF NOT EXISTS idx_followups_agency ON followups(agency_id);
    CREATE INDEX IF NOT EXISTS idx_agents_agency ON agents(agency_id);
    CREATE INDEX IF NOT EXISTS idx_documents_agency ON property_documents(agency_id);
    CREATE INDEX IF NOT EXISTS idx_documents_property ON property_documents(property_id);
    CREATE INDEX IF NOT EXISTS idx_automation_messages_agency ON automation_messages(agency_id);
    CREATE INDEX IF NOT EXISTS idx_automation_messages_visit ON automation_messages(visit_id);
    CREATE INDEX IF NOT EXISTS idx_automation_log_agency ON automation_log(agency_id);

    CREATE TABLE IF NOT EXISTS call_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
      caller_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Missed',
      note TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'Manual',
      called_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS property_price_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      agency_id INTEGER NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      price INTEGER NOT NULL,
      recorded_at TEXT NOT NULL DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_call_logs_agency ON call_logs(agency_id);
    CREATE INDEX IF NOT EXISTS idx_price_history_property ON property_price_history(property_id);
    CREATE INDEX IF NOT EXISTS idx_price_history_agency ON property_price_history(agency_id);

    CREATE TABLE IF NOT EXISTS platform_admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_type TEXT NOT NULL,
      account_id INTEGER NOT NULL,
      purpose TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const agencyColumns = db.prepare("PRAGMA table_info(agencies)").all() as Array<{ name: string }>;
  if (!agencyColumns.some((column) => column.name === "suspended")) {
    db.exec("ALTER TABLE agencies ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0");
  }
  if (!agencyColumns.some((column) => column.name === "email_verified")) {
    db.exec("ALTER TABLE agencies ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0");
    db.exec("ALTER TABLE agencies ADD COLUMN email_verified_at TEXT NOT NULL DEFAULT ''");
    // Accounts that existed before the email check was added are marked as confirmed.
    db.exec("UPDATE agencies SET email_verified = 1");
  }
  if (!agencyColumns.some((column) => column.name === "plan")) {
    db.exec("ALTER TABLE agencies ADD COLUMN plan TEXT NOT NULL DEFAULT 'starter'");
    db.exec("ALTER TABLE agencies ADD COLUMN plan_started_at TEXT NOT NULL DEFAULT ''");
    db.exec("ALTER TABLE agencies ADD COLUMN plan_renews_at TEXT NOT NULL DEFAULT ''");
    db.exec(
      "UPDATE agencies SET plan = 'business' WHERE slug IN ('skyline-realty', 'capital-crest-realty', 'urban-nest-realty', 'coastal-keys-realty', 'punjab-prime-realty')"
    );
    db.exec("UPDATE agencies SET plan_started_at = datetime('now'), plan_renews_at = datetime('now', '+1 month') WHERE plan_started_at = ''");
  }
  const propertyColumns = db.prepare("PRAGMA table_info(properties)").all() as Array<{ name: string }>;
  const propertyMigrations: Array<[string, string]> = [
    ["images", "ALTER TABLE properties ADD COLUMN images TEXT NOT NULL DEFAULT '[]'"],
    ["latitude", "ALTER TABLE properties ADD COLUMN latitude REAL"],
    ["longitude", "ALTER TABLE properties ADD COLUMN longitude REAL"],
    ["nearby", "ALTER TABLE properties ADD COLUMN nearby TEXT NOT NULL DEFAULT ''"],
    ["view_count", "ALTER TABLE properties ADD COLUMN view_count INTEGER NOT NULL DEFAULT 0"],
    ["market_value", "ALTER TABLE properties ADD COLUMN market_value INTEGER"],
    ["valuation_verified", "ALTER TABLE properties ADD COLUMN valuation_verified INTEGER NOT NULL DEFAULT 0"],
    ["valuation_source", "ALTER TABLE properties ADD COLUMN valuation_source TEXT NOT NULL DEFAULT ''"],
    ["tour_url", "ALTER TABLE properties ADD COLUMN tour_url TEXT NOT NULL DEFAULT ''"],
    ["tour_images", "ALTER TABLE properties ADD COLUMN tour_images TEXT NOT NULL DEFAULT '[]'"],
  ];
  for (const [name, sql] of propertyMigrations) {
    if (!propertyColumns.some((column) => column.name === name)) db.exec(sql);
  }
  const messageColumns = db.prepare("PRAGMA table_info(messages)").all() as Array<{ name: string }>;
  if (!messageColumns.some((column) => column.name === "meta")) {
    db.exec("ALTER TABLE messages ADD COLUMN meta TEXT NOT NULL DEFAULT '{}'");
  }
  const agentColumns = db.prepare("PRAGMA table_info(agents)").all() as Array<{ name: string }>;
  if (!agentColumns.some((column) => column.name === "password_hash")) {
    db.exec("ALTER TABLE agents ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''");
  }
  const automationMessageColumns = db.prepare("PRAGMA table_info(automation_messages)").all() as Array<{ name: string }>;
  if (!automationMessageColumns.some((column) => column.name === "attempts")) {
    db.exec("ALTER TABLE automation_messages ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0");
  }
  if (!automationMessageColumns.some((column) => column.name === "last_error")) {
    db.exec("ALTER TABLE automation_messages ADD COLUMN last_error TEXT NOT NULL DEFAULT ''");
  }
  const visitNotificationColumns = db.prepare("PRAGMA table_info(visit_notifications)").all() as Array<{ name: string }>;
  if (!visitNotificationColumns.some((column) => column.name === "attempts")) {
    db.exec("ALTER TABLE visit_notifications ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0");
  }
  if (!visitNotificationColumns.some((column) => column.name === "last_error")) {
    db.exec("ALTER TABLE visit_notifications ADD COLUMN last_error TEXT NOT NULL DEFAULT ''");
  }
  const leadColumns = db.prepare("PRAGMA table_info(leads)").all() as Array<{ name: string }>;
  const leadMigrations: Array<[string, string]> = [
    ["consent", "ALTER TABLE leads ADD COLUMN consent INTEGER NOT NULL DEFAULT 0"],
    ["budget", "ALTER TABLE leads ADD COLUMN budget INTEGER NOT NULL DEFAULT 0"],
    ["budget_currency", "ALTER TABLE leads ADD COLUMN budget_currency TEXT NOT NULL DEFAULT ''"],
    ["preferences", "ALTER TABLE leads ADD COLUMN preferences TEXT NOT NULL DEFAULT '{}'"],
    ["summary", "ALTER TABLE leads ADD COLUMN summary TEXT NOT NULL DEFAULT ''"],
    ["agent_id", "ALTER TABLE leads ADD COLUMN agent_id INTEGER REFERENCES agents(id) ON DELETE SET NULL"],
  ];
  for (const [name, sql] of leadMigrations) {
    if (!leadColumns.some((column) => column.name === name)) db.exec(sql);
  }
  // Older leads came in through forms that told visitors their details are used to reply. Mark them as consented.
  const consentAdded = !leadColumns.some((column) => column.name === "consent");
  if (consentAdded) {
    db.exec("UPDATE leads SET consent = 1 WHERE email != '' OR phone != ''");
  }
}

const IMG = {
  marina: "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80",
  palm: "https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1400&q=80",
  loft: "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1400&q=80",
  townhouse: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80",
  creek: "https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1400&q=80",
  hills: "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80",
  london: "https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1400&q=80",
  mews: "https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=1400&q=80",
  chelsea: "https://images.unsplash.com/photo-1600573472592-401b489a3cdc?auto=format&fit=crop&w=1400&q=80",
  lahore: "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1400&q=80",
  lahore2: "https://images.unsplash.com/photo-1600585152915-d208bec867a1?auto=format&fit=crop&w=1400&q=80",
  plot: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1400&q=80",
  lisbon: "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1400&q=80",
  lisbon2: "https://images.unsplash.com/photo-1600585154363-67eb9e2e2099?auto=format&fit=crop&w=1400&q=80",
  lisbon3: "https://images.unsplash.com/photo-1600566752355-35792bedcfea?auto=format&fit=crop&w=1400&q=80",
  coverSkyline: "https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=1800&q=80",
  coverNorth: "https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=1800&q=80",
  coverBloom: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1800&q=80",
  coverCasa: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1800&q=80",
};

// --- Demo listing photos ----------------------------------------------------

/** Free stock house and interior photos used by the demo listings. */
const PHOTO_POOL = [
  "photo-1568605114967-8130f3a36994",
  "photo-1512917774080-9991f1c4c750",
  "photo-1570129477492-45c003edd2be",
  "photo-1580587771525-78b9dba3b914",
  "photo-1512918728675-ed5a9ecdebfd",
  "photo-1583608205776-bfd35f0d9f83",
  "photo-1493809842364-78817add7ffb",
  "photo-1502672260266-1c1ef2d93688",
  "photo-1522708323590-d24dbb6b0267",
  "photo-1560448204-e02f11c3d0e2",
  "photo-1571055107559-3e67626fa8be",
  "photo-1586023492125-27b2c045efd7",
  "photo-1554995207-c18c203602cb",
  "photo-1616486338812-3dadae4b4ace",
  "photo-1600566753086-00f18fb6b3ea",
  "photo-1600121848594-d8644e57abab",
  "photo-1600210492493-0946911123ea",
  "photo-1600585152220-90363fe7e115",
  "photo-1600607688969-a5bfcd646154",
  "photo-1600047509358-9dc75507daeb",
  "photo-1600573472550-8090b5e0745e",
  "photo-1600585153490-76fb20a32601",
  "photo-1449844908441-8829872d2607",
  "photo-1502005229762-cf1b2da7c5d6",
  "photo-1523217582562-09d0def993a6",
  "photo-1521401830884-6c03c1c87ebb",
  "photo-1564013799919-ab600027ffc6",
  "photo-1558036117-15d82a90b9b1",
  "photo-1484154218962-a197022b5858",
  "photo-1493663284031-b7e3aefcae8e",
  "photo-1560448075-bb485b067938",
  "photo-1616594039964-ae9021a400a0",
  "photo-1600489000022-c2086d79f9d4",
  "photo-1620626011761-996317b8d101",
  "photo-1631679706909-1844bbd07221",
  "photo-1598928506311-c55ded91a20c",
  "photo-1615529182904-14819c35db37",
  "photo-1618221195710-dd6b41faaea6",
  "photo-1600494603989-9650cf6ddd3d",
  "photo-1600566753151-384129cf4e3e",
  "photo-1605276374104-dee2a0ed3cd6",
  "photo-1613977257363-707ba9348227",
  "photo-1613977257592-4871e5fcd7c4",
  "photo-1558603668-6570496b66f8",
  "photo-1567496898669-ee935f5f647a",
  "photo-1576941089067-2de3c901e126",
  "photo-1592595896551-12b371d546d5",
  "photo-1560185127-6ed189bf02f4",
  "photo-1560185007-cde436f6a4d0",
  "photo-1560184897-ae75f418493e",
  "photo-1600607687939-ce8a6c25118c",
  "photo-1613490493576-7fde63acd811",
  "photo-1600210492486-724fe5c67fb0",
  "photo-1600585154340-be6161a56a0c",
  "photo-1600566753190-17f0baa2a6c3",
  "photo-1600596542815-ffad4c1539a9",
  "photo-1600585154526-990dced4db0d",
  "photo-1600047509807-ba8f99d2cdde",
  "photo-1600573472592-401b489a3cdc",
  "photo-1600607687920-4e2a09cf159d",
  "photo-1600585152915-d208bec867a1",
  "photo-1600585154363-67eb9e2e2099",
  "photo-1600566752355-35792bedcfea",
];

/** Four photos per demo listing. The first photo is the cover, and no two listings share a cover. */
const DEMO_PHOTOS: Record<string, number[]> = {
  "Bandra Sea View Residence": [50, 52, 30, 31],
  "Juhu Beachfront Villa": [51, 1, 36, 6],
  "Lower Parel Designer Loft": [52, 37, 13, 47],
  "Pune Koregaon Park 3 BHK": [56, 7, 15, 30],
  "New Delhi Vasant Kunj Apartment": [57, 8, 18, 31],
  "Gurugram Golf Course Road Home": [19, 16, 28, 32],
  "Noida Sector 150 Family Flat": [20, 9, 29, 33],
  "Bengaluru Indiranagar Villa": [21, 6, 35, 30],
  "Hyderabad Gachibowli 2 BHK": [22, 12, 14, 31],
  "Jaipur Malviya Nagar House": [25, 10, 35, 32],
  "Calangute Holiday Villa": [61, 51, 36, 33],
  "Kochi Marine Drive Apartment": [58, 13, 18, 30],
  "Chandigarh Sector 17 Apartment": [17, 7, 14, 32],
  "Chandigarh Sector 35 Family Home": [53, 16, 15, 33],
  "Mohali Sector 70 2 BHK": [54, 9, 29, 48],
  "Ludhiana Model Town House": [40, 11, 39, 32],
  "Ludhiana Sarabha Nagar 3 BHK Flat": [55, 12, 14, 30],
  "Chandigarh Sector 22 3 BHK": [23, 8, 28, 31],
  "Chandigarh Sector 8 Villa": [41, 10, 35, 33],
  "Ludhiana BRS Nagar 2 BHK Flat": [44, 49, 28, 31],
  "Ludhiana Dugri Independent Villa": [45, 34, 36, 32],
  "Ludhiana Pakhowal Road House": [46, 38, 16, 33],
  "Vasant Kunj 3 BHK Apartment": [2, 7, 15, 32],
  "Golf Course Road 4 BHK Home": [3, 16, 28, 31],
  "Noida Sector 150 3 BHK": [4, 9, 29, 33],
  "Indiranagar 3 BHK Apartment": [5, 8, 14, 30],
  "Whitefield Family Villa": [59, 1, 36, 32],
  "Koramangala 2 BHK for Rent": [60, 12, 18, 31],
  "Panaji River View Apartment": [62, 13, 6, 33],
  "Calangute Pool Villa": [42, 51, 35, 30],
  "Panaji Terrace Studio": [43, 37, 47, 32],
  "Model Town 2 BHK Flat": [0, 49, 28, 31],
  "Sector 32-B 2 BHK Flat": [26, 7, 15, 33],
  "Civil Lines 3 BHK House": [27, 16, 39, 30],
  "Model Town 2 BHK Flat for Rent": [24, 8, 14, 32],
  "Sarabha Nagar Commercial Shop": [34, 30, 47, 33],
  "Rajguru Nagar 3 BHK House for Rent": [39, 10, 35, 31],
};

/** Realistic local property photos (public/property-photos) used by the demo listings. */
const REAL_PHOTO_FILES: Record<string, string> = {
  "Bandra Sea View Residence": "d24204c37cb6ba0ad8c71041.jpg",
  "Juhu Beachfront Villa": "6ffd6a912038cd3530f13e69.jpg",
  "Lower Parel Designer Loft": "f188a5e85d901b79ecc99263.jpg",
  "Pune Koregaon Park 3 BHK": "e581e1eb8f617b9d0cceb3fc.jpg",
  "New Delhi Vasant Kunj Apartment": "dd134b6f72a3cd61742671fa.jpg",
  "Gurugram Golf Course Road Home": "69b4b609dc3269ba0a2644cd.jpg",
  "Noida Sector 150 Family Flat": "fd8af03b8d358b0c8230e354.jpg",
  "Bengaluru Indiranagar Villa": "4ea510d0cbfa31e614cd001c.jpg",
  "Hyderabad Gachibowli 2 BHK": "027325648eb28a9982c94588.jpg",
  "Jaipur Malviya Nagar House": "7560f5abae0f48623a8e50a0.jpg",
  "Calangute Holiday Villa": "1d1ae8a8fef120d9b0a4a835.jpg",
  "Kochi Marine Drive Apartment": "6ce30d2168c98515cfae5f6e.jpg",
  "Chandigarh Sector 17 Apartment": "175fff8bab7126685bccc713.jpg",
  "Vasant Kunj 3 BHK Apartment": "9cc8f86529bc82f58757a831.jpg",
  "Chandigarh Sector 35 Family Home": "0389c5c87a37db83fab6c713.jpg",
  "Mohali Sector 70 2 BHK": "76da3c702443625dd15dc1ff.jpg",
  "Ludhiana Model Town House": "d121698723d984e6bc9c7e9e.jpg",
  "Ludhiana Sarabha Nagar 3 BHK Flat": "759d1e1e3d3f9eb58e524905.jpg",
  "Chandigarh Sector 22 3 BHK": "ef3ab88400eba7d53a7a5feb.jpg",
  "Chandigarh Sector 8 Villa": "b9d18a10245c85cb6ab6bea5.jpg",
  "Ludhiana BRS Nagar 2 BHK Flat": "b94b69cffb9375b1b4861c74.jpg",
  "Ludhiana Dugri Independent Villa": "5608613a12183f7015fb7265.jpg",
  "Ludhiana Pakhowal Road House": "19258aa281e5f3eb930acd73.jpg",
  "Model Town 2 BHK Flat": "d6b50668d3c28c88d017c8ae.jpg",
  "Sector 32-B 2 BHK Flat": "c202b99268aa301d901c850c.jpg",
  "Civil Lines 3 BHK House": "cf4ea242cc674c4dd41db432.jpg",
  "Model Town 2 BHK Flat for Rent": "cd86df4c992f940515dabe20.jpg",
  "Sarabha Nagar Commercial Shop": "a4104e5c4a955bef0b6fe9a8.jpg",
  "Rajguru Nagar 3 BHK House for Rent": "dc9a99b923baeba6ea0bac43.jpg",
  "Golf Course Road 4 BHK Home": "b1f0f587f4b54399e9648159.jpg",
  "Noida Sector 150 3 BHK": "3e1c33e5c36a4c160565202c.jpg",
  "Indiranagar 3 BHK Apartment": "d800fb73215a52e1dca92665.jpg",
  "Whitefield Family Villa": "0ddeabf742d88af7d7739fd6.jpg",
  "Koramangala 2 BHK for Rent": "ee21d3ea3c623c4c74e52a67.jpg",
  "Panaji River View Apartment": "5c6fad99a0a26383b8eedfe8.jpg",
  "Calangute Pool Villa": "f914b35be4aa36a0df53554d.jpg",
  "Panaji Terrace Studio": "30418b3af0b0da89362ea956.jpg",
};

function demoPhotoUrl(id: string): string {
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1400&q=80`;
}

/** The stored photo columns of a demo listing: a cover image and a photo list. */
function demoPhotoSet(title: string): { image_url: string; images: string } | null {
  const local = REAL_PHOTO_FILES[title];
  if (local) {
    const url = `/property-photos/${local}`;
    return { image_url: url, images: JSON.stringify([url]) };
  }
  const ids = DEMO_PHOTOS[title];
  if (!ids || ids.length === 0) return null;
  const urls = ids.map((index) => demoPhotoUrl(PHOTO_POOL[index])).filter(Boolean);
  if (urls.length === 0) return null;
  return { image_url: urls[0], images: JSON.stringify(urls) };
}

/** Adds the demo photo columns to a seeded property row before it is inserted. */
function withDemoPhotos<T extends { title: string }>(row: T): T & { image_url?: string; images: string } {
  const set = demoPhotoSet(row.title);
  return set ? { ...row, ...set } : { ...row, images: "[]" };
}

// --- Indian demo content ----------------------------------------------------

interface DemoPropertySeed {
  title: string;
  description: string;
  type: string;
  purpose: string;
  price: number;
  currency: string;
  city: string;
  location: string;
  bedrooms: number;
  bathrooms: number;
  area: number;
  features: string;
  image_url: string;
  status: string;
  featured: number;
}

interface DemoServiceSeed {
  title: string;
  description: string;
  category: string;
  pricing_type: string;
  price_from: number;
  price_to: number | null;
  currency: string;
  features: string;
}

interface DemoAgencySeed {
  slug: string;
  name: string;
  type: string;
  owner_name: string;
  email: string;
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
  ai_tone: string;
  properties: DemoPropertySeed[];
  services: DemoServiceSeed[];
}

/** The main demo agency. Listings cover many Indian states so the map and search can be tried. */
const SKYLINE_DEMO_AGENCY: DemoAgencySeed = {
  slug: "skyline-realty",
  name: "PropElite",
  type: "agency",
  owner_name: "Aarav Mehta",
  email: "demo@skyline.estate",
  phone: "+91 22 5550 0142",
  whatsapp: "+91 98200 00142",
  city: "Ludhiana",
  country: "India",
  address: "Feroze Gandhi Market, Ludhiana, Punjab 141001",
  tagline: "Where Dreams Find Their Address",
  about:
    "PropElite is an Indian property agency with advisers in Mumbai, Pune, Delhi NCR, Bengaluru, Hyderabad, Jaipur and Goa. For nine years we have helped families, first-time buyers and investors find the right home or the right opportunity. Our advisers know every neighbourhood we work in, and we stay with you from the first viewing to the final handover.",
  specialities: "Residential sales, Off-plan investments, Rentals, Property management",
  license_no: "PBRERA-LDH-0915",
  website: "https://skyline.example",
  years_experience: 9,
  cover_url: IMG.coverSkyline,
  ai_name: "Jarvis",
  ai_greeting: "Hi! I'm Jarvis, PropElite's AI assistant. Looking to buy, rent or invest in Mumbai, Delhi, Bengaluru or another Indian city?",
  ai_tone: "friendly",
  properties: [
    {
      title: "Bandra Sea View Residence",
      description: "A light-filled three-bedroom apartment in Bandra West with a sea-facing balcony and a private lift lobby. Handover ready and close to the Bandra promenade.",
      type: "Apartment", purpose: "Sale", price: 155000000, currency: "INR", city: "Mumbai", location: "Bandra West",
      bedrooms: 3, bathrooms: 3, area: 2180, features: "Sea view, Private lift lobby, Covered parking, Gym, 24/7 security",
      image_url: IMG.marina, status: "Available", featured: 1,
    },
    {
      title: "Juhu Beachfront Villa",
      description: "A five-bedroom villa a short walk from Juhu beach, with a private pool, a landscaped garden and a roof terrace. Ideal for family living and entertaining.",
      type: "Villa", purpose: "Sale", price: 425000000, currency: "INR", city: "Mumbai", location: "Juhu",
      bedrooms: 5, bathrooms: 6, area: 6400, features: "Private pool, Landscaped garden, Roof terrace, Servant room, 3 parking bays",
      image_url: IMG.palm, status: "Available", featured: 1,
    },
    {
      title: "Lower Parel Designer Loft",
      description: "A fully furnished two-bedroom loft in Lower Parel. Floor-to-ceiling windows frame city views, and the building is close to Phoenix Mills and the business district.",
      type: "Apartment", purpose: "Rent", price: 225000, currency: "INR", city: "Mumbai", location: "Lower Parel",
      bedrooms: 2, bathrooms: 2, area: 1350, features: "Fully furnished, City view, Built-in storage, Lift and gym, 1 covered parking",
      image_url: IMG.loft, status: "Available", featured: 1,
    },
    {
      title: "Pune Koregaon Park 3 BHK",
      description: "A bright three-bedroom apartment in Koregaon Park with a park-facing balcony, a clubhouse and covered parking. Close to the river and Pune's best cafes.",
      type: "Apartment", purpose: "Sale", price: 32000000, currency: "INR", city: "Pune", location: "Koregaon Park",
      bedrooms: 3, bathrooms: 3, area: 1750, features: "Park view, Balcony, Clubhouse, Covered parking, Power backup",
      image_url: IMG.marina, status: "Available", featured: 1,
    },
    {
      title: "New Delhi Vasant Kunj Apartment",
      description: "A three-bedroom apartment in Vasant Kunj with a wide living room, a covered balcony and a dedicated parking bay. Near schools, markets and the airport road.",
      type: "Apartment", purpose: "Sale", price: 38500000, currency: "INR", city: "New Delhi", location: "Vasant Kunj",
      bedrooms: 3, bathrooms: 2, area: 1650, features: "Covered balcony, Dedicated parking, Near schools, Lift, Security",
      image_url: IMG.loft, status: "Available", featured: 0,
    },
    {
      title: "Gurugram Golf Course Road Home",
      description: "A four-bedroom home on Golf Course Road with a private garden, a servant room and two parking bays. Close to offices, malls and the metro.",
      type: "House", purpose: "Sale", price: 66000000, currency: "INR", city: "Gurugram", location: "Golf Course Road",
      bedrooms: 4, bathrooms: 4, area: 2450, features: "Private garden, Servant room, 2 parking bays, Near metro, Clubhouse",
      image_url: IMG.townhouse, status: "Available", featured: 1,
    },
    {
      title: "Noida Sector 150 Family Flat",
      description: "A semi-furnished three-bedroom flat in a gated society in Sector 150, with a park, a sports area and full power backup.",
      type: "Apartment", purpose: "Sale", price: 19000000, currency: "INR", city: "Noida", location: "Sector 150",
      bedrooms: 3, bathrooms: 2, area: 1450, features: "Gated society, Park facing, Power backup, Lift, Covered parking",
      image_url: IMG.creek, status: "Available", featured: 0,
    },
    {
      title: "Bengaluru Indiranagar Villa",
      description: "A four-bedroom villa in Indiranagar with a private garden, a study and a covered car porch. A short drive to MG Road and the tech parks.",
      type: "Villa", purpose: "Sale", price: 65000000, currency: "INR", city: "Bengaluru", location: "Indiranagar",
      bedrooms: 4, bathrooms: 4, area: 3200, features: "Private garden, Study room, Car porch, Solar water heater, Near metro",
      image_url: IMG.hills, status: "Available", featured: 1,
    },
    {
      title: "Hyderabad Gachibowli 2 BHK",
      description: "A furnished two-bedroom flat in Gachibowli with a gym, a pool and two-wheeler parking. Ideal for a working couple near the financial district.",
      type: "Apartment", purpose: "Rent", price: 42000, currency: "INR", city: "Hyderabad", location: "Gachibowli",
      bedrooms: 2, bathrooms: 2, area: 1200, features: "Furnished, Gym, Swimming pool, Two-wheeler parking, Gated society",
      image_url: IMG.loft, status: "Available", featured: 0,
    },
    {
      title: "Jaipur Malviya Nagar House",
      description: "A three-bedroom house in Malviya Nagar with a front lawn, a car porch and a rooftop terrace. Close to markets, schools and the airport.",
      type: "House", purpose: "Sale", price: 17000000, currency: "INR", city: "Jaipur", location: "Malviya Nagar",
      bedrooms: 3, bathrooms: 3, area: 2000, features: "Front lawn, Car porch, Rooftop terrace, Near airport, Corner plot",
      image_url: IMG.townhouse, status: "Available", featured: 0,
    },
    {
      title: "Calangute Holiday Villa",
      description: "A three-bedroom villa with a private pool, a garden and a covered sit-out, ten minutes from Calangute beach. Fully furnished and ready for short stays.",
      type: "Villa", purpose: "Rent", price: 95000, currency: "INR", city: "Calangute", location: "Calangute",
      bedrooms: 3, bathrooms: 3, area: 1900, features: "Private pool, Fully furnished, Garden, Covered sit-out, Near beach",
      image_url: IMG.palm, status: "Available", featured: 1,
    },
    {
      title: "Kochi Marine Drive Apartment",
      description: "A three-bedroom apartment on Marine Drive with backwater views, a gym and covered parking. Walk to the promenade and the city centre.",
      type: "Apartment", purpose: "Sale", price: 22000000, currency: "INR", city: "Kochi", location: "Marine Drive",
      bedrooms: 3, bathrooms: 2, area: 1500, features: "Backwater view, Gym, Covered parking, Lift, Walk to promenade",
      image_url: IMG.marina, status: "Available", featured: 0,
    },
    {
      title: "Chandigarh Sector 17 Apartment",
      description: "A three-bedroom apartment a short walk from Sector 17 Plaza, with a wide balcony, a covered parking bay and a lift. Close to offices, shops and bus links.",
      type: "Apartment", purpose: "Sale", price: 31000000, currency: "INR", city: "Chandigarh", location: "Sector 17",
      bedrooms: 3, bathrooms: 3, area: 1600, features: "Wide balcony, Covered parking, Lift, Near Plaza, Power backup",
      image_url: IMG.loft, status: "Available", featured: 1,
    },
    {
      title: "Chandigarh Sector 35 Family Home",
      description: "A four-bedroom home in Sector 35 with a front lawn, a car porch and a rooftop terrace. Schools and the Sector 35 market are close by.",
      type: "House", purpose: "Sale", price: 77500000, currency: "INR", city: "Chandigarh", location: "Sector 35",
      bedrooms: 4, bathrooms: 4, area: 2400, features: "Front lawn, Car porch, Rooftop terrace, Near schools, Corner plot",
      image_url: IMG.townhouse, status: "Available", featured: 0,
    },
    {
      title: "Mohali Sector 70 2 BHK",
      description: "A furnished two-bedroom flat in a gated society in Mohali Sector 70, with a gym, a park and covered parking. Near the IT park and the airport road.",
      type: "Apartment", purpose: "Rent", price: 25000, currency: "INR", city: "Chandigarh", location: "Mohali Sector 70",
      bedrooms: 2, bathrooms: 2, area: 1150, features: "Furnished, Gated society, Gym, Park facing, Covered parking",
      image_url: IMG.creek, status: "Available", featured: 0,
    },
    {
      title: "Ludhiana Model Town House",
      description: "A three-bedroom house in Model Town, Ludhiana, with a small lawn, a car porch and a separate servant room. Walk to Model Town market and CMC.",
      type: "House", purpose: "Sale", price: 14500000, currency: "INR", city: "Ludhiana", location: "Model Town",
      bedrooms: 3, bathrooms: 3, area: 2100, features: "Front lawn, Car porch, Servant room, Near market, Near CMC",
      image_url: IMG.townhouse, status: "Available", featured: 1,
    },
    {
      title: "Ludhiana Sarabha Nagar 3 BHK Flat",
      description: "A bright three-bedroom flat in Sarabha Nagar with a modular kitchen, a lift and one covered parking bay. Close to schools and Sarabha Nagar market.",
      type: "Apartment", purpose: "Sale", price: 18000000, currency: "INR", city: "Ludhiana", location: "Sarabha Nagar",
      bedrooms: 3, bathrooms: 2, area: 1450, features: "Modular kitchen, Lift, Covered parking, Near schools, Power backup",
      image_url: IMG.hills, status: "Available", featured: 0,
    },
    {
      title: "Chandigarh Sector 22 3 BHK",
      description: "A three-bedroom apartment in Sector 22 with a wide living room, a balcony and a lift. Walk to the Sector 22 market and the bus stand.",
      type: "Apartment", purpose: "Sale", price: 24000000, currency: "INR", city: "Chandigarh", location: "Sector 22",
      bedrooms: 3, bathrooms: 3, area: 1550, features: "Wide living room, Balcony, Lift, Covered parking, Near market",
      image_url: IMG.marina, status: "Available", featured: 1,
    },
    {
      title: "Chandigarh Sector 8 Villa",
      description: "A four-bedroom villa in Sector 8 with a private lawn, a car porch and a quiet street. Close to schools and the Rose Garden.",
      type: "Villa", purpose: "Sale", price: 157500000, currency: "INR", city: "Chandigarh", location: "Sector 8",
      bedrooms: 4, bathrooms: 4, area: 3200, features: "Private lawn, Car porch, Quiet street, Near Rose Garden, Servant room",
      image_url: IMG.hills, status: "Available", featured: 1,
    },
    {
      title: "Ludhiana BRS Nagar 2 BHK Flat",
      description: "A two-bedroom flat in BRS Nagar with a modular kitchen, a lift and covered parking. Close to BRS Nagar market and schools.",
      type: "Apartment", purpose: "Sale", price: 8000000, currency: "INR", city: "Ludhiana", location: "BRS Nagar",
      bedrooms: 2, bathrooms: 2, area: 1100, features: "2 BHK, Modular kitchen, Lift, Covered parking, Near market",
      image_url: IMG.creek, status: "Available", featured: 0,
    },
    {
      title: "Ludhiana Dugri Independent Villa",
      description: "An independent three-bedroom villa in Dugri with a front lawn, a car porch and a rooftop terrace. Ready to move in.",
      type: "Villa", purpose: "Sale", price: 16000000, currency: "INR", city: "Ludhiana", location: "Dugri",
      bedrooms: 3, bathrooms: 3, area: 1900, features: "Front lawn, Car porch, Rooftop terrace, Ready to move, Corner plot",
      image_url: IMG.townhouse, status: "Available", featured: 0,
    },
    {
      title: "Ludhiana Pakhowal Road House",
      description: "A three-bedroom house for rent on Pakhowal Road with a small lawn, covered parking and power backup. Family preferred.",
      type: "House", purpose: "Rent", price: 36000, currency: "INR", city: "Ludhiana", location: "Pakhowal Road",
      bedrooms: 3, bathrooms: 3, area: 1700, features: "Small lawn, Covered parking, Power backup, Near schools, Family preferred",
      image_url: IMG.loft, status: "Available", featured: 0,
    },
  ],
  services: [
    {
      title: "Home Buyer Representation",
      description:
        "We shortlist, negotiate and manage the full purchase for you. Includes up to six curated viewings, price analysis and support through registration.",
      category: "Buying", pricing_type: "Starting from", price_from: 15000, price_to: null, currency: "INR",
      features: "Up to 6 curated viewings, Market price report, Negotiation support, Registration day support",
    },
    {
      title: "Property Management",
      description:
        "End-to-end management for landlords: tenant sourcing, agreements, rent collection and maintenance coordination with monthly reporting.",
      category: "Management", pricing_type: "Percentage of rent", price_from: 5, price_to: 8, currency: "INR",
      features: "Tenant screening, Rent agreement support, Rent collection, Maintenance coordination",
    },
    {
      title: "Investment Advisory",
      description:
        "A clear, data-backed plan for your first or next property investment, including yield estimates and exit strategy.",
      category: "Investment", pricing_type: "Fixed fee", price_from: 2500, price_to: null, currency: "INR",
      features: "Area comparison report, Rental yield estimate, Off-plan vs ready analysis, 60-minute strategy call",
    },
    {
      title: "Rental Search",
      description:
        "Tell us your budget and neighbourhoods. We arrange viewings, check the rental agreement and help you move in quickly.",
      category: "Renting", pricing_type: "Free for tenants", price_from: 0, price_to: null, currency: "INR",
      features: "Shortlist within 48 hours, Viewing transport, Agreement review, Move-in checklist",
    },
  ],
};

/** Other Indian demo agencies, one per region. */
const INDIA_DEMO_AGENCIES: DemoAgencySeed[] = [
  {
    slug: "capital-crest-realty",
    name: "Capital Crest Realty",
    type: "consultant",
    owner_name: "Rohan Kapoor",
    email: "rohan@capitalcrest.example",
    phone: "+91 11 4550 0311",
    whatsapp: "+91 98110 00311",
    city: "New Delhi",
    country: "India",
    address: "2nd Floor, Nehru Place, New Delhi, Delhi 110019",
    tagline: "Delhi NCR property, with a personal adviser.",
    about:
      "Capital Crest Realty is an independent buying and investment consultancy for Delhi NCR. We act only for the buyer, so our advice is free from developer or seller pressure. From the first viewing to registration, one adviser stays with you throughout.",
    specialities: "Buyer representation, Investment advisory, NCR rentals",
    license_no: "DL-RERA-AG-2031",
    website: "https://capitalcrest.example",
    years_experience: 12,
    cover_url: IMG.coverNorth,
    ai_name: "Crest",
    ai_greeting: "Namaste! I'm Crest, the assistant for Capital Crest Realty. Are you buying, investing or looking for a rental in Delhi NCR?",
    ai_tone: "professional",
    properties: [
      {
        title: "Vasant Kunj 3 BHK Apartment",
        description: "A three-bedroom apartment in Vasant Kunj with a wide balcony, a modular kitchen and covered parking. Close to schools, malls and the airport road.",
        type: "Apartment", purpose: "Sale", price: 38500000, currency: "INR", city: "New Delhi", location: "Vasant Kunj",
        bedrooms: 3, bathrooms: 3, area: 1650, features: "Wide balcony, Modular kitchen, Covered parking, Lift, Near schools",
        image_url: IMG.loft, status: "Available", featured: 1,
      },
      {
        title: "Golf Course Road 4 BHK Home",
        description: "A four-bedroom home on Golf Course Road, Gurugram, with a private garden, a servant room and two parking bays. Near offices and the metro.",
        type: "House", purpose: "Sale", price: 66000000, currency: "INR", city: "Gurugram", location: "Golf Course Road",
        bedrooms: 4, bathrooms: 4, area: 2450, features: "Private garden, Servant room, 2 parking bays, Near metro, Clubhouse",
        image_url: IMG.townhouse, status: "Available", featured: 1,
      },
      {
        title: "Noida Sector 150 3 BHK",
        description: "A semi-furnished three-bedroom flat in a gated society in Sector 150, Noida, with a park, a clubhouse and power backup.",
        type: "Apartment", purpose: "Rent", price: 45000, currency: "INR", city: "Noida", location: "Sector 150",
        bedrooms: 3, bathrooms: 2, area: 1450, features: "Gated society, Park facing, Clubhouse, Power backup, Covered parking",
        image_url: IMG.creek, status: "Available", featured: 0,
      },
    ],
    services: [
      {
        title: "Buyer Representation",
        description: "We search, shortlist, negotiate and project-manage your purchase from offer to registration.",
        category: "Buying", pricing_type: "Retainer", price_from: 50000, price_to: null, currency: "INR",
        features: "Off-market search, Negotiation, Due diligence, Registration support",
      },
      {
        title: "Investment Advisory",
        description: "Clear advice on Delhi NCR yields, holding costs and exit timing for your budget.",
        category: "Investment", pricing_type: "Fixed fee", price_from: 15000, price_to: null, currency: "INR",
        features: "Area comparison, Yield modelling, Holding cost review, 90-minute call",
      },
      {
        title: "Relocation Support",
        description: "A complete settling-in service for families moving to Delhi NCR, from schools to utilities.",
        category: "Relocation", pricing_type: "Starting from", price_from: 25000, price_to: null, currency: "INR",
        features: "Neighbourhood shortlist, School guidance, Viewing itinerary, Move-in support",
      },
    ],
  },
  {
    slug: "urban-nest-realty",
    name: "Urban Nest Realty",
    type: "agency",
    owner_name: "Nisha Rao",
    email: "nisha@urbannest.example",
    phone: "+91 80 4550 0420",
    whatsapp: "+91 98860 00420",
    city: "Bengaluru",
    country: "India",
    address: "12th Main, Indiranagar, Bengaluru, Karnataka 560038",
    tagline: "Bengaluru homes, found faster.",
    about:
      "Urban Nest Realty helps Bengaluru families, first-time buyers and investors find well-built homes. We know every neighbourhood we work in, and we handle the paperwork from token advance to registration.",
    specialities: "Apartments, Villas, Rentals, Property valuation",
    license_no: "KA-RERA-AG-4471",
    website: "https://urbannest.example",
    years_experience: 6,
    cover_url: IMG.coverBloom,
    ai_name: "Nest",
    ai_greeting: "Namaskara! I'm Nest, Urban Nest Realty's assistant. Looking for a home, a villa or a rental in Bengaluru?",
    ai_tone: "friendly",
    properties: [
      {
        title: "Indiranagar 3 BHK Apartment",
        description: "A bright three-bedroom apartment in Indiranagar with a balcony, a gym and covered parking. A short walk to 100 Feet Road and the metro.",
        type: "Apartment", purpose: "Sale", price: 33000000, currency: "INR", city: "Bengaluru", location: "Indiranagar",
        bedrooms: 3, bathrooms: 3, area: 1750, features: "Balcony, Gym, Covered parking, Near metro, Lift",
        image_url: IMG.marina, status: "Available", featured: 1,
      },
      {
        title: "Whitefield Family Villa",
        description: "A four-bedroom villa in Whitefield with a private garden, a study and a covered car porch. Close to schools, IT parks and a shopping mall.",
        type: "Villa", purpose: "Sale", price: 45000000, currency: "INR", city: "Bengaluru", location: "Whitefield",
        bedrooms: 4, bathrooms: 4, area: 2900, features: "Private garden, Study room, Car porch, Near schools, Gated community",
        image_url: IMG.hills, status: "Available", featured: 1,
      },
      {
        title: "Koramangala 2 BHK for Rent",
        description: "A furnished two-bedroom flat in Koramangala with a fridge, beds and wardrobes. Walk to cafes, offices and the Forum mall.",
        type: "Apartment", purpose: "Rent", price: 52000, currency: "INR", city: "Bengaluru", location: "Koramangala",
        bedrooms: 2, bathrooms: 2, area: 1150, features: "Furnished, Walk to cafes, Lift, Covered parking, Power backup",
        image_url: IMG.loft, status: "Available", featured: 0,
      },
    ],
    services: [
      {
        title: "Home Buying Advisory",
        description: "Independent shortlisting and negotiation for buyers, with up to five accompanied visits.",
        category: "Buying", pricing_type: "Starting from", price_from: 25000, price_to: null, currency: "INR",
        features: "Requirement review, 5 shortlisted homes, Negotiation, Legal coordination",
      },
      {
        title: "Tenant Verification",
        description: "We check tenant details and prepare the rent agreement before you hand over the keys.",
        category: "Documentation", pricing_type: "Fixed fee", price_from: 3000, price_to: null, currency: "INR",
        features: "ID and address check, Landlord reference, Rent agreement drafting, Police verification support",
      },
      {
        title: "Property Valuation Report",
        description: "A written market estimate of your property based on recent sales in your area.",
        category: "Advisory", pricing_type: "Fixed fee", price_from: 5000, price_to: null, currency: "INR",
        features: "Area price comparison, Recent sale review, Written report, 30-minute call",
      },
    ],
  },
  {
    slug: "coastal-keys-realty",
    name: "Coastal Keys Realty",
    type: "agency",
    owner_name: "Maria Fernandes",
    email: "maria@coastalkeys.example",
    phone: "+91 832 555 0180",
    whatsapp: "+91 98221 00180",
    city: "Panaji",
    country: "India",
    address: "18, 18th June Road, Panaji, Goa 403001",
    tagline: "Find your place in the Goan sun.",
    about:
      "Coastal Keys Realty is a Goa agency focused on coastal homes, holiday villas and rentals. We speak English, Hindi, Konkani and Portuguese, and we guide you through every step from viewing to registration.",
    specialities: "Coastal homes, Holiday rentals, Relocation",
    license_no: "GA-RERA-AG-1184",
    website: "https://coastalkeys.example",
    years_experience: 8,
    cover_url: IMG.coverCasa,
    ai_name: "Mira",
    ai_greeting: "Olá! I'm Mira, Coastal Keys Realty's assistant. Are you looking for a home or holiday villa in Goa?",
    ai_tone: "friendly",
    properties: [
      {
        title: "Panaji River View Apartment",
        description: "A restored three-bedroom apartment in Panaji with a wide balcony, high ceilings and a view of the Mandovi river.",
        type: "Apartment", purpose: "Sale", price: 19500000, currency: "INR", city: "Panaji", location: "Panaji",
        bedrooms: 3, bathrooms: 2, area: 1500, features: "River view, Wide balcony, High ceilings, Recently restored, Covered parking",
        image_url: IMG.lisbon, status: "Available", featured: 1,
      },
      {
        title: "Calangute Pool Villa",
        description: "A four-bedroom villa with a private pool and sea views, ten minutes from Calangute beach and the market.",
        type: "Villa", purpose: "Sale", price: 52500000, currency: "INR", city: "Calangute", location: "Calangute",
        bedrooms: 4, bathrooms: 4, area: 3100, features: "Sea view, Private pool, Garden, Garage, Near beach",
        image_url: IMG.lisbon2, status: "Available", featured: 1,
      },
      {
        title: "Panaji Terrace Studio",
        description: "A charming furnished studio with a small terrace in Panaji, popular for short stays and weekend visits.",
        type: "Apartment", purpose: "Rent", price: 30000, currency: "INR", city: "Panaji", location: "Panaji",
        bedrooms: 1, bathrooms: 1, area: 520, features: "Furnished, Terrace, Walk to market, Short-let licence",
        image_url: IMG.lisbon3, status: "Available", featured: 0,
      },
    ],
    services: [
      {
        title: "Relocation to Goa",
        description: "A guided settling-in service covering housing, schools and utilities for families moving to Goa.",
        category: "Relocation", pricing_type: "Starting from", price_from: 18000, price_to: null, currency: "INR",
        features: "Housing shortlist, School support, Utility setup, Local registration checklist",
      },
      {
        title: "Holiday Home Management",
        description: "We handle guest communication, cleaning and compliance for your Goa holiday home.",
        category: "Management", pricing_type: "Percentage of income", price_from: 15, price_to: 20, currency: "INR",
        features: "Listing and pricing, Guest support, Cleaning team, Compliance reporting",
      },
      {
        title: "Home Buying Advisory",
        description: "Local search and negotiation support for buyers, including legal and home loan coordination.",
        category: "Buying", pricing_type: "Fixed fee", price_from: 35000, price_to: null, currency: "INR",
        features: "Curated viewings, Offer strategy, Legal coordination, Registration support",
      },
    ],
  },
];

/** Inserts one demo agency with its listings and services, and returns the new ids. */
function insertDemoAgency(
  db: Database.Database,
  passwordHash: string,
  demo: DemoAgencySeed
): { id: number; propertyIds: number[] } {
  const insertAgency = db.prepare(`
    INSERT INTO agencies (slug, name, type, owner_name, email, password_hash, phone, whatsapp, city, country, address,
      tagline, about, specialities, license_no, website, years_experience, cover_url, ai_name, ai_greeting, ai_tone, ai_enabled, email_verified)
    VALUES (@slug, @name, @type, @owner_name, @email, @password_hash, @phone, @whatsapp, @city, @country, @address,
      @tagline, @about, @specialities, @license_no, @website, @years_experience, @cover_url, @ai_name, @ai_greeting, @ai_tone, 1, 1)
  `);
  const insertProperty = db.prepare(`
    INSERT INTO properties (agency_id, title, description, type, purpose, price, currency, city, location, bedrooms, bathrooms,
      area, area_unit, features, image_url, images, status, featured)
    VALUES (@agency_id, @title, @description, @type, @purpose, @price, @currency, @city, @location, @bedrooms, @bathrooms,
      @area, 'sq ft', @features, @image_url, @images, @status, @featured)
  `);
  const insertService = db.prepare(`
    INSERT INTO services (agency_id, title, description, category, pricing_type, price_from, price_to, currency, features, file_url, file_name)
    VALUES (@agency_id, @title, @description, @category, @pricing_type, @price_from, @price_to, @currency, @features, '', '')
  `);
  const id = Number(
    insertAgency.run({
      slug: demo.slug,
      name: demo.name,
      type: demo.type,
      owner_name: demo.owner_name,
      email: demo.email,
      password_hash: passwordHash,
      phone: demo.phone,
      whatsapp: demo.whatsapp,
      city: demo.city,
      country: demo.country,
      address: demo.address,
      tagline: demo.tagline,
      about: demo.about,
      specialities: demo.specialities,
      license_no: demo.license_no,
      website: demo.website,
      years_experience: demo.years_experience,
      cover_url: demo.cover_url,
      ai_name: demo.ai_name,
      ai_greeting: demo.ai_greeting,
      ai_tone: demo.ai_tone,
    }).lastInsertRowid
  );
  const propertyIds = demo.properties.map((property) =>
    Number(insertProperty.run({ agency_id: id, ...withDemoPhotos(property) }).lastInsertRowid)
  );
  demo.services.forEach((service) => insertService.run({ agency_id: id, ...service }));
  return { id, propertyIds };
}

function localStamp(offsetDays: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function seed(db: Database.Database) {
  const existing = db.prepare("SELECT COUNT(*) AS count FROM agencies").get() as { count: number };
  if (existing.count > 0) return;

  const demoHash = hashPassword("demo1234");

  const insertLead = db.prepare(`
    INSERT INTO leads (agency_id, session_id, name, email, phone, source, interest, message, status, context, created_at)
    VALUES (@agency_id, @session_id, @name, @email, @phone, @source, @interest, @message, @status, '{}', @created_at)
  `);

  const insertMessage = db.prepare(
    "INSERT INTO messages (lead_id, agency_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)"
  );

  const insertVisit = db.prepare(
    "INSERT INTO visits (agency_id, lead_id, property_id, scheduled_at, status, notes) VALUES (?, ?, ?, ?, ?, ?)"
  );

  const insertFollowup = db.prepare(
    "INSERT INTO followups (agency_id, lead_id, title, channel, due_at, status) VALUES (?, ?, ?, ?, ?, ?)"
  );

  const run = db.transaction(() => {
    // 1. Skyline Realty — the main Indian demo account (Mumbai).
    const skylineDemo = insertDemoAgency(db, demoHash, SKYLINE_DEMO_AGENCY);
    const skyline = skylineDemo.id;
    const skylinePropertyIds = skylineDemo.propertyIds;

    const lead1 = Number(
      insertLead.run({
        agency_id: skyline,
        session_id: "demo-session-1",
        name: "Sara Khan",
        email: "sara.k@example.com",
        phone: "+91 98555 00188",
        source: "AI Assistant",
        interest: "Bandra Sea View Residence",
        message: "Asked about the maintenance charge and booked a viewing.",
        status: "Viewing scheduled",
        created_at: localStamp(-1, 14, 20),
      }).lastInsertRowid
    );
    insertMessage.run(lead1, skyline, "user", "I'd like to see the Bandra apartment. Is Saturday at 4 pm possible?", localStamp(-1, 14, 18));
    insertMessage.run(lead1, skyline, "assistant", "Yes — I've requested Saturday at 4:00 PM for Bandra Sea View Residence. Sara, our team will confirm shortly.", localStamp(-1, 14, 20));
    insertFollowup.run(skyline, lead1, "Confirm Saturday viewing and share directions", "WhatsApp", localStamp(0, 16, 0), "Pending");
    insertVisit.run(skyline, lead1, skylinePropertyIds[0], localStamp(3, 16, 0), "Confirmed", "Visitor asked about maintenance charges.");

    const lead2 = Number(
      insertLead.run({
        agency_id: skyline,
        session_id: "demo-session-2",
        name: "Daniel Okafor",
        email: "daniel.okafor@example.com",
        phone: "+91 98765 00123",
        source: "AI Assistant",
        interest: "Juhu Beachfront Villa",
        message: "Relocating from Singapore. Wants a villa with a pool in Mumbai.",
        status: "Qualified",
        created_at: localStamp(0, 9, 40),
      }).lastInsertRowid
    );
    insertMessage.run(lead2, skyline, "user", "Do you have a 5 bedroom villa with a pool in Juhu?", localStamp(0, 9, 36));
    insertMessage.run(lead2, skyline, "assistant", "Yes — Juhu Beachfront Villa has 5 bedrooms, a private pool and a landscaped garden. It is listed at ₹42,50,00,000. Would you like to arrange a viewing?", localStamp(0, 9, 37));
    insertMessage.run(lead2, skyline, "user", "Yes please. I'm Daniel, my email is daniel.okafor@example.com.", localStamp(0, 9, 40));
    insertMessage.run(lead2, skyline, "assistant", "Thanks, Daniel. I've shared your details with the PropElite team and they will contact you today.", localStamp(0, 9, 40));
    insertFollowup.run(skyline, lead2, "Call Daniel about Juhu Beachfront Villa", "Call", localStamp(0, 13, 0), "Pending");

    const lead3 = Number(
      insertLead.run({
        agency_id: skyline,
        session_id: "demo-session-3",
        name: "Priya Nair",
        email: "priya.nair@example.com",
        phone: "+91 98555 00110",
        source: "Website enquiry",
        interest: "Lower Parel Designer Loft",
        message: "Looking for a furnished 2-bedroom rental from next month.",
        status: "New",
        created_at: localStamp(0, 11, 15),
      }).lastInsertRowid
    );
    insertFollowup.run(skyline, lead3, "Send rental application checklist to Priya", "Email", localStamp(1, 9, 30), "Pending");

    const lead4 = Number(
      insertLead.run({
        agency_id: skyline,
        session_id: "demo-session-4",
        name: "Omar Sheikh",
        email: "omar.sheikh@example.com",
        phone: "+91 98555 00166",
        source: "AI Assistant",
        interest: "Andheri Investment Studio",
        message: "First-time investor. Asked about payment plans and expected yield.",
        status: "Contacted",
        created_at: localStamp(-3, 17, 5),
      }).lastInsertRowid
    );
    insertVisit.run(skyline, lead4, skylinePropertyIds[4], localStamp(1, 11, 0), "Pending", "Ask about launch payment plan options.");
    insertFollowup.run(skyline, lead4, "Share Andheri payment plan PDF", "Email", localStamp(-1, 10, 0), "Done");

    // 2. Indian demo agencies in other states.
    for (const demo of INDIA_DEMO_AGENCIES) insertDemoAgency(db, demoHash, demo);
  });

  run();
}

/** Adds an Indian demo agency once, so the Ludhiana scenario can be tried. */
function ensureLudhianaDemo(db: Database.Database) {
  try {
    const id = db.prepare("SELECT id FROM agencies WHERE slug = ?").get("punjab-prime-realty");
    if (id) return;
    const demoHash = hashPassword("demo1234");
    const insertAgency = db.prepare(`
      INSERT INTO agencies (slug, name, type, owner_name, email, password_hash, phone, whatsapp, city, country, address,
        tagline, about, specialities, license_no, website, years_experience, cover_url, ai_name, ai_greeting, ai_tone, ai_enabled, email_verified)
      VALUES (@slug, @name, @type, @owner_name, @email, @password_hash, @phone, @whatsapp, @city, @country, @address,
        @tagline, @about, @specialities, @license_no, @website, @years_experience, @cover_url, @ai_name, @ai_greeting, @ai_tone, 1, 1)
    `);
    const insertProperty = db.prepare(`
      INSERT INTO properties (agency_id, title, description, type, purpose, price, currency, city, location, bedrooms, bathrooms,
        area, area_unit, features, image_url, images, status, featured)
      VALUES (@agency_id, @title, @description, @type, @purpose, @price, @currency, @city, @location, @bedrooms, @bathrooms,
        @area, 'sq ft', @features, @image_url, @images, @status, @featured)
    `);
    const insertService = db.prepare(`
      INSERT INTO services (agency_id, title, description, category, pricing_type, price_from, price_to, currency, features, file_url, file_name)
      VALUES (@agency_id, @title, @description, @category, @pricing_type, @price_from, @price_to, @currency, @features, '', '')
    `);

    db.transaction(() => {
      const punjab = Number(
        insertAgency.run({
          slug: "punjab-prime-realty",
          name: "Punjab Prime Realty",
          type: "agency",
          owner_name: "Harpreet Singh",
          email: "harpreet@punjabprime.example",
          password_hash: demoHash,
          phone: "+91 161 555 0140",
          whatsapp: "+91 98555 00140",
          city: "Ludhiana",
          country: "India",
          address: "Ferozepur Road, Ludhiana, Punjab 141001",
          tagline: "Ludhiana homes, found faster.",
          about:
            "Punjab Prime Realty helps families, first-time buyers and shop owners find the right property in Ludhiana. We know every sector and colony we work in, and we stay with you from the first visit to the final registry.",
          specialities: "Flats, Independent houses, Commercial shops, Rentals",
          license_no: "PB-RERA-AG-0914",
          website: "https://punjabprime.example",
          years_experience: 11,
          cover_url: IMG.coverBloom,
          ai_name: "Prime",
          ai_greeting: "Sat Sri Akal! I'm Prime, Punjab Prime Realty's assistant. Are you looking for a flat, house, plot or shop in Ludhiana?",
          ai_tone: "friendly",
        }).lastInsertRowid
      );

      [
        {
          title: "Model Town 2 BHK Flat",
          description: "A bright two-bedroom flat on the second floor with a lift, covered parking and a covered balcony. A short walk to Model Town market and schools.",
          type: "Apartment", purpose: "Sale", price: 7500000, currency: "INR", city: "Ludhiana", location: "Model Town",
          bedrooms: 2, bathrooms: 2, area: 1150, features: "2 BHK, Second floor, Lift, Covered parking, Corner balcony, Near Model Town market",
          image_url: IMG.loft, status: "Available", featured: 1,
        },
        {
          title: "Sector 32-B 2 BHK Flat",
          description: "A semi-furnished two-bedroom flat in a gated society with a park, security and a dedicated parking bay.",
          type: "Apartment", purpose: "Sale", price: 7000000, currency: "INR", city: "Ludhiana", location: "Sector 32",
          bedrooms: 2, bathrooms: 2, area: 1050, features: "2 BHK, Gated society, Park facing, Security guard, Dedicated parking",
          image_url: IMG.marina, status: "Available", featured: 0,
        },
        {
          title: "Civil Lines 3 BHK House",
          description: "An independent three-bedroom house on a 150 square yard plot with a front lawn, car porch and a study room.",
          type: "House", purpose: "Sale", price: 13500000, currency: "INR", city: "Ludhiana", location: "Civil Lines",
          bedrooms: 3, bathrooms: 3, area: 1800, features: "3 BHK, 150 sq yd plot, Front lawn, Car porch, Study room",
          image_url: IMG.townhouse, status: "Available", featured: 1,
        },
        {
          title: "Model Town 2 BHK Flat for Rent",
          description: "A furnished two-bedroom flat on the first floor with a fridge, beds, wardrobes and two-wheeler parking. Family preferred.",
          type: "Apartment", purpose: "Rent", price: 25000, currency: "INR", city: "Ludhiana", location: "Model Town",
          bedrooms: 2, bathrooms: 2, area: 1100, features: "2 BHK, Furnished, First floor, Lift, Two-wheeler parking",
          image_url: IMG.chelsea, status: "Available", featured: 0,
        },
        {
          title: "Sarabha Nagar Commercial Shop",
          description: "A ground-floor shop on the main Sarabha Nagar market road with a shutter, washroom and good footfall.",
          type: "Commercial", purpose: "Rent", price: 52000, currency: "INR", city: "Ludhiana", location: "Sarabha Nagar",
          bedrooms: 0, bathrooms: 1, area: 650, features: "Main road frontage, Shutter, Washroom, Good footfall, Power backup",
          image_url: IMG.lahore2, status: "Available", featured: 0,
        },
        {
          title: "Rajguru Nagar 3 BHK House for Rent",
          description: "A newly built three-bedroom house with a modular kitchen, car parking and a small back courtyard.",
          type: "House", purpose: "Rent", price: 40000, currency: "INR", city: "Ludhiana", location: "Rajguru Nagar",
          bedrooms: 3, bathrooms: 3, area: 1600, features: "3 BHK, New construction, Modular kitchen, Car parking, Back courtyard",
          image_url: IMG.lahore, status: "Available", featured: 0,
        },
      ].forEach((p) => insertProperty.run({ agency_id: punjab, ...withDemoPhotos(p) }));

      [
        { title: "Home Buying Advisory", description: "Independent shortlisting and negotiation for buyers, with up to three accompanied visits.", category: "Buying", pricing_type: "Starting from", price_from: 25000, price_to: null, currency: "INR", features: "Requirement review, Shortlisted homes, 3 accompanied visits, Negotiation support" },
        { title: "Tenant Verification", description: "We check tenant details and prepare the rent agreement before you hand over the keys.", category: "Documentation", pricing_type: "Fixed fee", price_from: 3000, price_to: null, currency: "INR", features: "ID and address check, Previous landlord reference, Rent agreement drafting, Police registration support" },
        { title: "Property Valuation Report", description: "A written market estimate of your property based on recent sales in your area.", category: "Advisory", pricing_type: "Fixed fee", price_from: 5000, price_to: null, currency: "INR", features: "Area price comparison, Recent sale review, Written report, 30-minute call" },
      ].forEach((s) => insertService.run({ agency_id: punjab, ...s }));
    })();
  } catch {
    // The demo agency is a convenience. The app works without it.
  }
}

/**
 * Converts the older demo agencies to Indian cities and adds Indian listings once.
 * Existing listings from other countries are demo rows, so they are replaced.
 */
function ensureIndiaDemo(db: Database.Database) {
  try {
    const done = db
      .prepare("SELECT value FROM platform_settings WHERE key = 'india_demo_version'")
      .get() as { value: string } | undefined;
    if (done?.value === "2") return;

    const legacyToIndian: Array<[string, string]> = [
      ["north-and-co", "capital-crest-realty"],
      ["bricks-and-bloom", "urban-nest-realty"],
      ["casamira-estates", "coastal-keys-realty"],
    ];
    const insertProperty = db.prepare(`
      INSERT INTO properties (agency_id, title, description, type, purpose, price, currency, city, location, bedrooms, bathrooms,
        area, area_unit, features, image_url, images, status, featured)
      VALUES (@agency_id, @title, @description, @type, @purpose, @price, @currency, @city, @location, @bedrooms, @bathrooms,
        @area, 'sq ft', @features, @image_url, @images, @status, @featured)
    `);
    const insertService = db.prepare(`
      INSERT INTO services (agency_id, title, description, category, pricing_type, price_from, price_to, currency, features, file_url, file_name)
      VALUES (@agency_id, @title, @description, @category, @pricing_type, @price_from, @price_to, @currency, @features, '', '')
    `);
    const hasProperty = db.prepare("SELECT id FROM properties WHERE agency_id = ? AND title = ?");
    const hasService = db.prepare("SELECT id FROM services WHERE agency_id = ? AND title = ?");

    db.transaction(() => {
      for (const [legacySlug, indianSlug] of legacyToIndian) {
        const legacy = db.prepare("SELECT id FROM agencies WHERE slug = ?").get(legacySlug) as
          | { id: number }
          | undefined;
        const demo = INDIA_DEMO_AGENCIES.find((item) => item.slug === indianSlug);
        if (!legacy || !demo) continue;
        const slugTaken = db
          .prepare("SELECT id FROM agencies WHERE slug = ? AND id != ?")
          .get(indianSlug, legacy.id);
        if (slugTaken) continue;
        db.prepare(
          `UPDATE agencies SET slug = ?, name = ?, type = ?, owner_name = ?, email = ?, phone = ?, whatsapp = ?,
             city = ?, country = ?, address = ?, tagline = ?, about = ?, specialities = ?, license_no = ?, website = ?,
             years_experience = ?, cover_url = ?, ai_name = ?, ai_greeting = ?, ai_tone = ?
           WHERE id = ?`
        ).run(
          demo.slug, demo.name, demo.type, demo.owner_name, demo.email, demo.phone, demo.whatsapp,
          demo.city, demo.country, demo.address, demo.tagline, demo.about, demo.specialities, demo.license_no, demo.website,
          demo.years_experience, demo.cover_url, demo.ai_name, demo.ai_greeting, demo.ai_tone, legacy.id
        );
        db.prepare("DELETE FROM properties WHERE agency_id = ?").run(legacy.id);
        db.prepare("DELETE FROM services WHERE agency_id = ?").run(legacy.id);
        for (const property of demo.properties) {
          insertProperty.run({ agency_id: legacy.id, ...withDemoPhotos(property) });
        }
        for (const service of demo.services) {
          insertService.run({ agency_id: legacy.id, ...service });
        }
      }

      // The main demo agency keeps its listings, and gains the new Indian cities.
      const skyline = db.prepare("SELECT id, about FROM agencies WHERE slug = 'skyline-realty'").get() as
        | { id: number; about: string }
        | undefined;
      if (skyline) {
        db.prepare("UPDATE agencies SET city = 'Ludhiana', country = 'India' WHERE id = ?").run(skyline.id);
        if (/ludhiana/i.test(skyline.about || "")) {
          db.prepare(
            `UPDATE agencies SET owner_name = ?, phone = ?, whatsapp = ?, address = ?, about = ?, license_no = ?, ai_greeting = ?
             WHERE id = ?`
          ).run(
            SKYLINE_DEMO_AGENCY.owner_name,
            SKYLINE_DEMO_AGENCY.phone,
            SKYLINE_DEMO_AGENCY.whatsapp,
            SKYLINE_DEMO_AGENCY.address,
            SKYLINE_DEMO_AGENCY.about,
            SKYLINE_DEMO_AGENCY.license_no,
            SKYLINE_DEMO_AGENCY.ai_greeting,
            skyline.id
          );
        }
        for (const property of SKYLINE_DEMO_AGENCY.properties) {
          if (hasProperty.get(skyline.id, property.title)) continue;
          insertProperty.run({ agency_id: skyline.id, ...withDemoPhotos(property) });
        }
        for (const service of SKYLINE_DEMO_AGENCY.services) {
          if (hasService.get(skyline.id, service.title)) continue;
          insertService.run({ agency_id: skyline.id, ...service });
        }
      }

      db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('india_demo_version', '2')").run();
    })();
  } catch {
    // Demo content is a convenience. The app works without it.
  }
}

/** Adds the newer demo cities (Chandigarh, Ludhiana) to the main demo agency once. */
function ensureSkylineCities(db: Database.Database) {
  try {
    const done = db
      .prepare("SELECT value FROM platform_settings WHERE key = 'skyline_cities_version'")
      .get() as { value: string } | undefined;
    if (done?.value === "3") return;
    const skyline = db.prepare("SELECT id FROM agencies WHERE slug = 'skyline-realty'").get() as
      | { id: number }
      | undefined;
    if (skyline) {
      const hasProperty = db.prepare("SELECT id FROM properties WHERE agency_id = ? AND title = ?");
      const insertProperty = db.prepare(`
        INSERT INTO properties (agency_id, title, description, type, purpose, price, currency, city, location, bedrooms, bathrooms,
          area, area_unit, features, image_url, images, status, featured)
        VALUES (@agency_id, @title, @description, @type, @purpose, @price, @currency, @city, @location, @bedrooms, @bathrooms,
          @area, 'sq ft', @features, @image_url, @images, @status, @featured)
      `);
      db.transaction(() => {
        for (const property of SKYLINE_DEMO_AGENCY.properties) {
          if (hasProperty.get(skyline.id, property.title)) continue;
          insertProperty.run({ agency_id: skyline.id, ...withDemoPhotos(property) });
        }
        db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('skyline_cities_version', '3')").run();
      })();
    }
  } catch {
    // Demo content is a convenience. The app works without it.
  }
}

/**
 * Moves the main demo agency's focus to Punjab once: it drops three Mumbai listings
 * and adds the new Chandigarh and Ludhiana listings.
 */
function ensurePunjabFocus(db: Database.Database) {
  try {
    const done = db
      .prepare("SELECT value FROM platform_settings WHERE key = 'skyline_punjab_version'")
      .get() as { value: string } | undefined;
    if (done?.value === "4") return;
    const skyline = db.prepare("SELECT id FROM agencies WHERE slug = 'skyline-realty'").get() as
      | { id: number }
      | undefined;
    if (!skyline) return;

    const removedTitles = [
      "Powai Family Townhouse",
      "Andheri Investment Studio",
      "Worli Sea Face Signature Home",
    ];
    const removeProperty = db.prepare("DELETE FROM properties WHERE agency_id = ? AND title = ?");
    const hasProperty = db.prepare("SELECT id FROM properties WHERE agency_id = ? AND title = ?");
    const insertProperty = db.prepare(`
        INSERT INTO properties (agency_id, title, description, type, purpose, price, currency, city, location, bedrooms, bathrooms,
          area, area_unit, features, image_url, images, status, featured)
        VALUES (@agency_id, @title, @description, @type, @purpose, @price, @currency, @city, @location, @bedrooms, @bathrooms,
          @area, 'sq ft', @features, @image_url, @images, @status, @featured)
      `);

    db.transaction(() => {
      for (const title of removedTitles) removeProperty.run(skyline.id, title);
      for (const property of SKYLINE_DEMO_AGENCY.properties) {
        if (hasProperty.get(skyline.id, property.title)) continue;
        insertProperty.run({ agency_id: skyline.id, ...withDemoPhotos(property) });
      }
      // The agency shows Ludhiana as its home city, not Mumbai.
      db.prepare("UPDATE agencies SET city = ?, country = 'India' WHERE id = ?").run(SKYLINE_DEMO_AGENCY.city, skyline.id);
      db.prepare("UPDATE agencies SET address = ?, license_no = ? WHERE id = ?").run(
        SKYLINE_DEMO_AGENCY.address,
        SKYLINE_DEMO_AGENCY.license_no,
        skyline.id
      );
      db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('skyline_punjab_version', '4')").run();
    })();
  } catch {
    // Demo content is a convenience. The app works without it.
  }
}

/** Gives the older demo listings their photo set once, so every listing has a gallery. */
function ensureDemoPhotos(db: Database.Database) {
  try {
    const rows = db
      .prepare(
        `SELECT p.id, p.title FROM properties p JOIN agencies a ON a.id = p.agency_id
         WHERE a.slug IN ('skyline-realty', 'capital-crest-realty', 'urban-nest-realty', 'coastal-keys-realty', 'punjab-prime-realty')
           AND (p.images = '' OR p.images = '[]')`
      )
      .all() as Array<{ id: number; title: string }>;
    const update = db.prepare("UPDATE properties SET images = ?, image_url = ? WHERE id = ?");
    for (const row of rows) {
      const set = demoPhotoSet(row.title);
      if (!set) continue;
      update.run(set.images, set.image_url, row.id);
    }
  } catch {
    // Demo photos are a convenience. The app works without them.
  }
}

/** Moves the demo listings to their realistic local photos once. */
function ensureRealisticPhotos(db: Database.Database) {
  try {
    const done = db
      .prepare("SELECT value FROM platform_settings WHERE key = 'market_photos_version'")
      .get() as { value: string } | undefined;
    if (done?.value === "1") return;
    const demoAgencies = "('skyline-realty', 'capital-crest-realty', 'urban-nest-realty', 'coastal-keys-realty', 'punjab-prime-realty')";
    const update = db.prepare(
      `UPDATE properties SET image_url = ?, images = ?
       WHERE title = ? AND agency_id IN (SELECT id FROM agencies WHERE slug IN ${demoAgencies})`
    );
    db.transaction(() => {
      for (const [title, file] of Object.entries(REAL_PHOTO_FILES)) {
        const url = `/property-photos/${file}`;
        update.run(url, JSON.stringify([url]), title);
      }
      db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('market_photos_version', '1')").run();
    })();
  } catch {
    // Demo photos are a convenience. The app works without them.
  }
}

// --- Sample quotation files for the demo agencies -------------------------

interface QuotationRow {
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
  agency_name: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  slug: string;
}

const SAMPLE_FILES: Record<string, string> = {
  "skyline-realty|Home Buyer Representation": "a1b2c3d4e5f60718293a4b5c.pdf",
  "skyline-realty|Property Management": "b2c3d4e5f60718293a4b5c6d.pdf",
  "skyline-realty|Investment Advisory": "c3d4e5f60718293a4b5c6d7.pdf",
  "capital-crest-realty|Buyer Representation": "d4e5f60718293a4b5c6d7e8f.pdf",
  "urban-nest-realty|Property Valuation Report": "e5f60718293a4b5c6d7e8f90.pdf",
  "coastal-keys-realty|Relocation to Goa": "f60718293a4b5c6d7e8f90a1.pdf",
  "punjab-prime-realty|Home Buying Advisory": "a7b8c9d0e1f2a3b4c5d6e7f8.pdf",
};

function pdfEscape(value: string): string {
  return value
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapPdfText(value: string, maxChars: number): string[] {
  const words = value.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (line && line.length + word.length + 1 > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function buildQuotationPdf(row: QuotationRow): Buffer {
  const ops: string[] = [];
  const text = (value: string, size: number, font: "F1" | "F2", y: number, gray = 0) => {
    ops.push(`BT ${gray} g /${font} ${size} Tf 50 ${y} Td (${pdfEscape(value)}) Tj ET`);
  };
  let y = 786;
  text("PROPELITE  /  SERVICE QUOTATION", 9, "F2", y, 0.35);
  y -= 38;
  for (const line of wrapPdfText(row.title, 36)) {
    text(line, 22, "F2", y);
    y -= 28;
  }
  y -= 4;
  text(`${row.agency_name}  -  ${row.city}${row.country ? `, ${row.country}` : ""}`, 10.5, "F1", y, 0.3);
  y -= 22;
  ops.push("0.086 0.247 0.2 RG 1.4 w 50 " + (y + 8) + " m 545 " + (y + 8) + " l S");
  y -= 24;
  text("ABOUT THIS SERVICE", 9.5, "F2", y, 0.35);
  y -= 20;
  const description = row.description || "A professional service from our team.";
  for (const line of wrapPdfText(description.slice(0, 520), 96)) {
    text(line, 10.5, "F1", y);
    y -= 15.5;
  }
  y -= 14;
  text("PRICE", 9.5, "F2", y, 0.35);
  y -= 21;
  text(formatServicePrice(row), 14, "F2", y);
  if (row.pricing_type && !/percentage|%/i.test(row.pricing_type)) {
    y -= 15;
    text(`${row.pricing_type} - final scope and fees confirmed in writing before work starts.`, 9, "F1", y, 0.4);
  }
  const features = splitList(row.features).slice(0, 7);
  if (features.length) {
    y -= 30;
    text("WHAT IS INCLUDED", 9.5, "F2", y, 0.35);
    y -= 20;
    for (const feature of features) {
      for (const [i, line] of wrapPdfText(feature, 90).entries()) {
        text(i === 0 ? `-  ${line}` : `    ${line}`, 10.5, "F1", y);
        y -= 15.5;
      }
    }
  }
  y -= 18;
  ops.push(`0.086 0.247 0.2 RG 0.8 w 50 ${y + 8} m 545 ${y + 8} l S`);
  y -= 16;
  text("NEXT STEP", 9.5, "F2", y, 0.35);
  y -= 19;
  text("Call or message us to confirm your requirements. We will confirm the final quote in writing.", 10, "F1", y);
  y -= 16;
  const contact = [row.phone, row.email].filter(Boolean).join("   |   ");
  if (contact) {
    text(contact, 10, "F1", y);
    y -= 16;
  }
  text(`Sample quotation generated with PropElite for demonstration.  Reference: PROPELITE-${String(row.id).padStart(4, "0")}`, 8.5, "F1", Math.max(y - 10, 40), 0.45);

  const stream = ops.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

/** Adds downloadable sample quotations for the seeded demo agencies once. */
function ensureSampleQuotations(db: Database.Database) {
  try {
    const rows = db
      .prepare(
        `SELECT s.id, s.agency_id, s.title, s.description, s.category, s.pricing_type, s.price_from, s.price_to, s.currency, s.features, s.file_url,
                a.name AS agency_name, a.email, a.phone, a.city, a.country, a.slug
         FROM services s JOIN agencies a ON a.id = s.agency_id
         WHERE a.slug IN ('skyline-realty', 'capital-crest-realty', 'urban-nest-realty', 'coastal-keys-realty', 'punjab-prime-realty')`
      )
      .all() as QuotationRow[];
    if (!rows.length) return;
    const dir = path.join(process.cwd(), "data", "uploads");
    fs.mkdirSync(dir, { recursive: true });
    const update = db.prepare("UPDATE services SET file_url = ?, file_name = ? WHERE id = ? AND file_url = ''");
    for (const row of rows) {
      const stored = SAMPLE_FILES[`${row.slug}|${row.title}`];
      if (!stored) continue;
      const sampleUrl = `/api/files/${stored}`;
      // Leave files the agency uploaded in place.
      if (row.file_url && row.file_url !== sampleUrl) continue;
      const filePath = path.join(dir, stored);
      // Rebuild the file when it is missing or still shows an old location.
      const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, "latin1") : "";
      const stale = !existing || !existing.includes(row.city) || !existing.includes(row.agency_name);
      if (stale) fs.writeFileSync(filePath, buildQuotationPdf(row));
      if (!row.file_url) {
        const display = `${row.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}-quotation.pdf`;
        update.run(sampleUrl, display, row.id);
      }
    }
  } catch {
    // Sample files are a convenience. The app works without them.
  }
}

/** Approximate map pins and nearby facilities for the seeded demo listings. */
const DEMO_LOCATIONS: Record<
  string,
  { latitude: number; longitude: number; nearby: { schools: string[]; hospitals: string[]; markets: string[] } }
> = {
  "Mumbai|Bandra West": {
    latitude: 19.0596,
    longitude: 72.8295,
    nearby: {
      schools: ["St. Andrew's College", "Bandra Hindu High School"],
      hospitals: ["Lilavati Hospital", "Holy Family Hospital"],
      markets: ["Linking Road Market", "Hill Road Market"],
    },
  },
  "Mumbai|Juhu": {
    latitude: 19.1075,
    longitude: 72.8263,
    nearby: {
      schools: ["Jamnabai Narsee School", "Mithibai College"],
      hospitals: ["Cooper Hospital", "Nanavati Hospital"],
      markets: ["Juhu Market", "Juhu Circle shops"],
    },
  },
  "Mumbai|Lower Parel": {
    latitude: 18.9986,
    longitude: 72.8292,
    nearby: {
      schools: ["St. Mary's School", "Podar International School"],
      hospitals: ["KEM Hospital", "Breach Candy Hospital"],
      markets: ["Phoenix Palladium", "Atria Mall"],
    },
  },
  "Mumbai|Powai": {
    latitude: 19.1197,
    longitude: 72.9051,
    nearby: {
      schools: ["Hiranandani Foundation School", "Bombay Scottish School"],
      hospitals: ["Powai Lake Hospital", "Dr. L. H. Hiranandani Hospital"],
      markets: ["Galleria Shopping Mall", "Powai Plaza"],
    },
  },
  "Mumbai|Andheri East": {
    latitude: 19.1136,
    longitude: 72.8697,
    nearby: {
      schools: ["Ryan International School", "Vibgyor High"],
      hospitals: ["Kokilaben Hospital", "CritiCare Asia Hospital"],
      markets: ["Chakala Market", "Infiniti Mall"],
    },
  },
  "Mumbai|Worli": {
    latitude: 19.0176,
    longitude: 72.8178,
    nearby: {
      schools: ["Greenlawns High School", "Bombay International School"],
      hospitals: ["P. D. Hinduja Hospital", "Breach Candy Hospital"],
      markets: ["Worli Sea Face promenade", "Atria Mall"],
    },
  },
  "Pune|Koregaon Park": {
    latitude: 18.5362,
    longitude: 73.894,
    nearby: {
      schools: ["Symbiosis International School", "St. Mary's School"],
      hospitals: ["Ruby Hall Clinic", "Jehangir Hospital"],
      markets: ["Koregaon Park Market", "Phoenix Marketcity"],
    },
  },
  "New Delhi|Vasant Kunj": {
    latitude: 28.52,
    longitude: 77.159,
    nearby: {
      schools: ["DPS Vasant Kunj", "Vasant Valley School"],
      hospitals: ["Fortis Hospital Vasant Kunj", "AIIMS"],
      markets: ["DLF Promenade", "Ambience Mall Vasant Kunj"],
    },
  },
  "Gurugram|Golf Course Road": {
    latitude: 28.4595,
    longitude: 77.1,
    nearby: {
      schools: ["Shri Ram School", "DPS Sector 45"],
      hospitals: ["Medanta Hospital", "Artemis Hospital"],
      markets: ["Golf Course Road market", "DLF Galleria"],
    },
  },
  "Noida|Sector 150": {
    latitude: 28.435,
    longitude: 77.472,
    nearby: {
      schools: ["DPS Sector 132", "Genesis Global School"],
      hospitals: ["Felix Hospital", "Kailash Hospital"],
      markets: ["Sector 150 market", "Gaur City Mall"],
    },
  },
  "Bengaluru|Indiranagar": {
    latitude: 12.9719,
    longitude: 77.6412,
    nearby: {
      schools: ["National Public School", "Kensri School"],
      hospitals: ["Chinmaya Mission Hospital", "Manipal Hospital"],
      markets: ["100 Feet Road market", "Orion Mall"],
    },
  },
  "Bengaluru|Whitefield": {
    latitude: 12.9698,
    longitude: 77.75,
    nearby: {
      schools: ["The International School Bangalore", "Vydehi School of Excellence"],
      hospitals: ["Vydehi Hospital", "Columbia Asia Hospital"],
      markets: ["Phoenix Marketcity", "Whitefield Market"],
    },
  },
  "Bengaluru|Koramangala": {
    latitude: 12.9352,
    longitude: 77.6245,
    nearby: {
      schools: ["Christ University", "St. John's High School"],
      hospitals: ["St. John's Hospital", "Forum Hospital"],
      markets: ["Forum Mall", "Koramangala 5th Block market"],
    },
  },
  "Hyderabad|Gachibowli": {
    latitude: 17.4401,
    longitude: 78.3489,
    nearby: {
      schools: ["Oakridge International School", "Delhi Public School"],
      hospitals: ["Continental Hospital", "AIG Hospital"],
      markets: ["Sarath City Mall", "Gachibowli Market"],
    },
  },
  "Jaipur|Malviya Nagar": {
    latitude: 26.853,
    longitude: 75.814,
    nearby: {
      schools: ["DPS Jaipur", "St. Xavier's School"],
      hospitals: ["Fortis Hospital Jaipur", "SMS Hospital"],
      markets: ["Malviya Nagar Market", "Gaurav Tower"],
    },
  },
  "Calangute|Calangute": {
    latitude: 15.5449,
    longitude: 73.7553,
    nearby: {
      schools: ["St. Anthony's High School", "Little Flower School"],
      hospitals: ["Calangute Health Centre", "Candolim Hospital"],
      markets: ["Calangute Market", "Candolim Market"],
    },
  },
  "Kochi|Marine Drive": {
    latitude: 9.9816,
    longitude: 76.2811,
    nearby: {
      schools: ["St. Teresa's College", "Cochin Refineries School"],
      hospitals: ["Lisie Hospital", "Amrita Hospital"],
      markets: ["Marine Drive promenade", "Centre Square Mall"],
    },
  },
  "Chandigarh|Sector 17": {
    latitude: 30.7398,
    longitude: 76.7827,
    nearby: {
      schools: ["St. John's High School", "Carmel Convent School"],
      hospitals: ["Government Medical College", "Alchemist Hospital"],
      markets: ["Sector 17 Plaza", "Sector 22 Market"],
    },
  },
  "Chandigarh|Sector 35": {
    latitude: 30.7225,
    longitude: 76.7662,
    nearby: {
      schools: ["DAV Model School", "Sacred Heart Senior Secondary School"],
      hospitals: ["Postgraduate Institute (PGIMER)", "Mukat Hospital"],
      markets: ["Sector 35 Market", "Elante Mall"],
    },
  },
  "Chandigarh|Sector 22": {
    latitude: 30.7333,
    longitude: 76.7794,
    nearby: {
      schools: ["DAV College", "Government Model Senior Secondary School"],
      hospitals: ["Government Medical College", "Alchemist Hospital"],
      markets: ["Sector 22 Market", "Sector 22 Bus Stand shops"],
    },
  },
  "Chandigarh|Sector 8": {
    latitude: 30.7469,
    longitude: 76.7936,
    nearby: {
      schools: ["St. Kabir Public School", "Carmel Convent School"],
      hospitals: ["PGIMER", "Chaitanya Hospital"],
      markets: ["Sector 8 Market", "Rose Garden"],
    },
  },
  "Chandigarh|Mohali Sector 70": {
    latitude: 30.7046,
    longitude: 76.7179,
    nearby: {
      schools: ["Shivalik Public School", "Gian Jyoti Global School"],
      hospitals: ["Fortis Hospital Mohali", "Max Super Speciality Hospital"],
      markets: ["Phase 7 Market", "VR Punjab Mall"],
    },
  },
  "Panaji|Panaji": {
    latitude: 15.4909,
    longitude: 73.8278,
    nearby: {
      schools: ["St. Mary's Convent School", "Don Bosco High School"],
      hospitals: ["Goa Medical College", "Vintage Hospital"],
      markets: ["Panaji Municipal Market", "18th June Road shops"],
    },
  },
  "Ludhiana|BRS Nagar": {
    latitude: 30.8977,
    longitude: 75.8076,
    nearby: {
      schools: ["Guru Nanak Public School"],
      hospitals: ["Deep Hospital"],
      markets: ["BRS Nagar Market", "Westend Mall"],
    },
  },
  "Ludhiana|Dugri": {
    latitude: 30.8796,
    longitude: 75.8118,
    nearby: {
      schools: ["Guru Nanak International Public School"],
      hospitals: ["SPS Hospital"],
      markets: ["Dugri Market", "Reliance Mall"],
    },
  },
  "Ludhiana|Mall Road": {
    latitude: 30.914,
    longitude: 75.847,
    nearby: {
      schools: ["Sacred Heart Convent School"],
      hospitals: ["Dayanand Medical College (DMC)"],
      markets: ["Mall Road Market", "Chaura Bazar"],
    },
  },
  "Ludhiana|Pakhowal Road": {
    latitude: 30.8706,
    longitude: 75.803,
    nearby: {
      schools: ["DCM Presidency School"],
      hospitals: ["Fortis Hospital Ludhiana"],
      markets: ["Pakhowal Road Market", "Vardhman Mall"],
    },
  },
  "Ludhiana|Ferozepur Road": {
    latitude: 30.89,
    longitude: 75.83,
    nearby: {
      schools: ["Kundan Vidya Mandir"],
      hospitals: ["Christian Medical College (CMC)"],
      markets: ["Ghumar Mandi", "Ferozepur Road Market"],
    },
  },
  "Ludhiana|Haibowal": {
    latitude: 30.926,
    longitude: 75.827,
    nearby: {
      schools: ["B.C.M. Arya Model School"],
      hospitals: ["Satguru Partap Singh Hospital"],
      markets: ["Haibowal Market", "Vishal Mega Mart"],
    },
  },
  "London|Marylebone": {
    latitude: 51.5225,
    longitude: -0.154,
    nearby: {
      schools: ["Wetherby School"],
      hospitals: ["The London Clinic"],
      markets: ["Marylebone High Street", "Waitrose Marylebone"],
    },
  },
  "London|Belgravia": {
    latitude: 51.497,
    longitude: -0.153,
    nearby: {
      schools: ["Francis Holland School"],
      hospitals: ["Lister Hospital"],
      markets: ["Elizabeth Street shops", "Waitrose Belgravia"],
    },
  },
  "London|Chelsea": {
    latitude: 51.4875,
    longitude: -0.1685,
    nearby: {
      schools: ["Hill House School"],
      hospitals: ["Chelsea and Westminster Hospital"],
      markets: ["King's Road", "Whole Foods Chelsea"],
    },
  },
  "Lahore|DHA Phase 6": {
    latitude: 31.4697,
    longitude: 74.4113,
    nearby: {
      schools: ["Lahore Grammar School DHA"],
      hospitals: ["Ali Medical Centre DHA"],
      markets: ["DHA Phase 6 Market"],
    },
  },
  "Lahore|Bahria Town": {
    latitude: 31.3666,
    longitude: 74.193,
    nearby: {
      schools: ["Bahria Town School"],
      hospitals: ["Bahria International Hospital"],
      markets: ["Bahria Town Commercial Area"],
    },
  },
  "Lahore|Gulberg III": {
    latitude: 31.516,
    longitude: 74.347,
    nearby: {
      schools: ["Beaconhouse Gulberg"],
      hospitals: ["Mid City Hospital"],
      markets: ["Liberty Market"],
    },
  },
  "Lisbon|Príncipe Real": {
    latitude: 38.7169,
    longitude: -9.1485,
    nearby: {
      schools: ["Colégio São Tomás"],
      hospitals: ["Hospital dos Lusíadas"],
      markets: ["Mercado do Príncipe Real"],
    },
  },
  "Cascais|Cascais": {
    latitude: 38.6979,
    longitude: -9.4215,
    nearby: {
      schools: ["Colégio Marista de Carcavelos"],
      hospitals: ["Hospital de Cascais"],
      markets: ["Mercado da Vila de Cascais"],
    },
  },
  "Lisbon|Alfama": {
    latitude: 38.7118,
    longitude: -9.13,
    nearby: {
      schools: ["Escola Básica nº 114"],
      hospitals: ["Hospital de São José"],
      markets: ["Mercado de Santa Clara"],
    },
  },
  "Ludhiana|Model Town": {
    latitude: 30.908,
    longitude: 75.857,
    nearby: {
      schools: ["Sacred Heart Convent School", "B.C.M. Arya Model School"],
      hospitals: ["Christian Medical College (CMC)"],
      markets: ["Model Town Market"],
    },
  },
  "Ludhiana|Sector 32": {
    latitude: 30.905,
    longitude: 75.823,
    nearby: {
      schools: ["B.C.M. School, Sector 32"],
      hospitals: ["SPS Hospital"],
      markets: ["Sector 32 Market"],
    },
  },
  "Ludhiana|Civil Lines": {
    latitude: 30.912,
    longitude: 75.85,
    nearby: {
      schools: ["Sacred Heart Convent School"],
      hospitals: ["Christian Medical College (CMC)"],
      markets: ["Civil Lines Market"],
    },
  },
  "Ludhiana|Sarabha Nagar": {
    latitude: 30.893,
    longitude: 75.801,
    nearby: {
      schools: ["Guru Nanak Khalsa Girls College"],
      hospitals: ["Deep Hospital"],
      markets: ["Sarabha Nagar Market"],
    },
  },
  "Ludhiana|Rajguru Nagar": {
    latitude: 30.902,
    longitude: 75.81,
    nearby: {
      schools: ["Kundan Vidya Mandir"],
      hospitals: ["Satguru Partap Singh Hospital"],
      markets: ["Rajguru Nagar Market"],
    },
  },
};

/** Adds map pins and nearby facilities to seeded demo listings that have none yet. */
function ensureDemoLocations(db: Database.Database) {
  try {
    const rows = db
      .prepare(
        `SELECT p.id, p.city, p.location
         FROM properties p JOIN agencies a ON a.id = p.agency_id
         WHERE a.slug IN ('skyline-realty', 'capital-crest-realty', 'urban-nest-realty', 'coastal-keys-realty', 'punjab-prime-realty')
           AND p.latitude IS NULL AND p.longitude IS NULL
           AND (p.nearby IS NULL OR p.nearby = '' OR p.nearby = '{}')`
      )
      .all() as Array<{ id: number; city: string; location: string }>;
    const update = db.prepare("UPDATE properties SET latitude = ?, longitude = ?, nearby = ? WHERE id = ?");
    for (const row of rows) {
      const location = DEMO_LOCATIONS[`${row.city}|${row.location}`];
      if (!location) continue;
      update.run(location.latitude, location.longitude, JSON.stringify(location.nearby), row.id);
    }
  } catch {
    // Demo location data is a convenience. The app works without it.
  }
}

/** Gives seeded demo listings a view history once, so the analytics page has data to show. */
const DEMO_VIEWS: Record<string, number[]> = {
  "skyline-realty": [148, 126, 118, 97, 84, 64, 58, 52, 47, 41, 38, 33, 27, 22, 17],
  "capital-crest-realty": [88, 75, 52],
  "urban-nest-realty": [71, 45, 33],
  "coastal-keys-realty": [64, 58, 30],
  "punjab-prime-realty": [93, 67, 54, 38, 29, 21],
};

function ensureDemoViews(db: Database.Database) {
  try {
    const getAgency = db.prepare("SELECT id FROM agencies WHERE slug = ?");
    const getRows = db.prepare("SELECT id FROM properties WHERE agency_id = ? ORDER BY id ASC");
    const getMax = db.prepare("SELECT COALESCE(MAX(view_count), 0) AS max FROM properties WHERE agency_id = ?");
    const update = db.prepare("UPDATE properties SET view_count = ? WHERE id = ?");
    for (const [slug, views] of Object.entries(DEMO_VIEWS)) {
      const agency = getAgency.get(slug) as { id: number } | undefined;
      if (!agency) continue;
      const { max } = getMax.get(agency.id) as { max: number };
      if (max > 0) continue;
      const rows = getRows.all(agency.id) as Array<{ id: number }>;
      rows.forEach((row, index) => {
        const value = views[index] ?? Math.max(5, 20 - index * 5);
        update.run(value, row.id);
      });
    }
  } catch {
    // Demo view counts are a convenience. The app works without them.
  }
}

/** Makes sure every agency has at least one assignable agent. */
function ensureAgents(db: Database.Database) {
  try {
    const agencies = db.prepare("SELECT id, name, owner_name, email, phone FROM agencies").all() as Array<{
      id: number;
      name: string;
      owner_name: string;
      email: string;
      phone: string;
    }>;
    const countAgents = db.prepare("SELECT COUNT(*) AS c FROM agents WHERE agency_id = ?");
    const insertAgent = db.prepare("INSERT INTO agents (agency_id, name, email, phone, role) VALUES (?, ?, ?, ?, ?)");
    for (const agency of agencies) {
      const { c } = countAgents.get(agency.id) as { c: number };
      if (c > 0) continue;
      insertAgent.run(agency.id, agency.owner_name || agency.name, agency.email || "", agency.phone || "", "Owner");
      insertAgent.run(agency.id, "Sales Team", "", "", "Agent");
    }
  } catch {
    // Agents are a convenience for demo data. The app works without them.
  }
}

/** New demo agencies start on Business. Registered accounts get their plan set at sign-up. */
function ensureDemoPlans(db: Database.Database) {
  try {
    db.prepare(
      `UPDATE agencies SET plan = 'business', plan_started_at = datetime('now'), plan_renews_at = datetime('now', '+1 month')
       WHERE plan_renews_at = '' AND slug IN ('skyline-realty', 'capital-crest-realty', 'urban-nest-realty', 'coastal-keys-realty', 'punjab-prime-realty')`
    ).run();
  } catch {
    // Plan defaults are a convenience for demo data. The app works without them.
  }
}

/** Current (December 2026) asking prices for the demo listings, based on live market rates by city and locality. */
const MARKET_PRICES_2026: Record<string, { price: number; source: string }> = {
  "Bandra Sea View Residence": { price: 155000000, source: "Bandra West Dec 2026 rate (₹71,351/sq ft)" },
  "Juhu Beachfront Villa": { price: 425000000, source: "Juhu Dec 2026 rate (₹61,754/sq ft)" },
  "Lower Parel Designer Loft": { price: 225000, source: "Lower Parel Dec 2026 2 BHK furnished rent" },
  "Pune Koregaon Park 3 BHK": { price: 32000000, source: "Koregaon Park Dec 2026 rate (₹18,336/sq ft)" },
  "New Delhi Vasant Kunj Apartment": { price: 38500000, source: "Vasant Kunj Dec 2026 rate (₹23,150/sq ft)" },
  "Gurugram Golf Course Road Home": { price: 66000000, source: "Golf Course Road Dec 2026 rate (₹27,000/sq ft)" },
  "Noida Sector 150 Family Flat": { price: 19000000, source: "Sector 150 Dec 2026 rate (₹13,450/sq ft)" },
  "Bengaluru Indiranagar Villa": { price: 65000000, source: "Indiranagar Dec 2026 rate (₹20,300/sq ft)" },
  "Hyderabad Gachibowli 2 BHK": { price: 42000, source: "Gachibowli Dec 2026 2 BHK furnished rent" },
  "Jaipur Malviya Nagar House": { price: 17000000, source: "Malviya Nagar Dec 2026 house rate (₹8,450/sq ft)" },
  "Calangute Holiday Villa": { price: 95000, source: "Calangute Dec 2026 villa monthly rent" },
  "Kochi Marine Drive Apartment": { price: 22000000, source: "Marine Drive Dec 2026 rate (₹14,650/sq ft)" },
  "Chandigarh Sector 17 Apartment": { price: 31000000, source: "Sector 17 Dec 2026 rate (₹19,400/sq ft)" },
  "Chandigarh Sector 35 Family Home": { price: 77500000, source: "Sector 35 Dec 2026 rate (₹32,300/sq ft)" },
  "Mohali Sector 70 2 BHK": { price: 25000, source: "Mohali Sector 70 Dec 2026 2 BHK rent" },
  "Ludhiana Model Town House": { price: 14500000, source: "Model Town Dec 2026 house rate (₹7,037/sq ft)" },
  "Ludhiana Sarabha Nagar 3 BHK Flat": { price: 18000000, source: "Sarabha Nagar Dec 2026 flat rate (₹12,600/sq ft)" },
  "Chandigarh Sector 22 3 BHK": { price: 24000000, source: "Sector 22 Dec 2026 rate (₹15,500/sq ft)" },
  "Chandigarh Sector 8 Villa": { price: 157500000, source: "Sector 8 Dec 2026 rate (₹49,350/sq ft)" },
  "Ludhiana BRS Nagar 2 BHK Flat": { price: 8000000, source: "BRS Nagar Dec 2026 rate (₹7,300/sq ft)" },
  "Ludhiana Dugri Independent Villa": { price: 16000000, source: "Dugri Dec 2026 rate (₹8,400/sq ft)" },
  "Ludhiana Pakhowal Road House": { price: 36000, source: "Pakhowal Road Dec 2026 house rent" },
  "Vasant Kunj 3 BHK Apartment": { price: 38500000, source: "Vasant Kunj Dec 2026 rate (₹23,150/sq ft)" },
  "Golf Course Road 4 BHK Home": { price: 66000000, source: "Golf Course Road Dec 2026 rate (₹27,000/sq ft)" },
  "Noida Sector 150 3 BHK": { price: 45000, source: "Sector 150 Dec 2026 3 BHK rent" },
  "Indiranagar 3 BHK Apartment": { price: 33000000, source: "Indiranagar Dec 2026 rate (₹18,753/sq ft)" },
  "Whitefield Family Villa": { price: 45000000, source: "Whitefield Dec 2026 villa rate (₹15,440/sq ft)" },
  "Koramangala 2 BHK for Rent": { price: 52000, source: "Koramangala Dec 2026 2 BHK rent" },
  "Panaji River View Apartment": { price: 19500000, source: "Panaji Dec 2026 rate (₹12,900/sq ft)" },
  "Calangute Pool Villa": { price: 52500000, source: "Calangute Dec 2026 villa rate (₹17,000/sq ft)" },
  "Panaji Terrace Studio": { price: 30000, source: "Panaji Dec 2026 furnished studio rent" },
  "Model Town 2 BHK Flat": { price: 7500000, source: "Model Town Dec 2026 flat rate (₹6,500/sq ft)" },
  "Sector 32-B 2 BHK Flat": { price: 7000000, source: "Ludhiana Sector 32 Dec 2026 flat rate (₹6,700/sq ft)" },
  "Civil Lines 3 BHK House": { price: 13500000, source: "Civil Lines Dec 2026 house rate (₹7,500/sq ft)" },
  "Model Town 2 BHK Flat for Rent": { price: 25000, source: "Model Town Dec 2026 2 BHK rent" },
  "Sarabha Nagar Commercial Shop": { price: 52000, source: "Sarabha Nagar Dec 2026 shop rent (₹80/sq ft)" },
  "Rajguru Nagar 3 BHK House for Rent": { price: 40000, source: "Rajguru Nagar Dec 2026 3 BHK rent" },
};

/** Moves the demo listings to current market prices once and labels each price with the rate it is based on. */
function ensureCurrentMarketPrices(db: Database.Database) {
  try {
    const done = db
      .prepare("SELECT value FROM platform_settings WHERE key = 'market_prices_version'")
      .get() as { value: string } | undefined;
    if (done?.value === "2026-12") return;
    const demoAgencies = "('skyline-realty', 'capital-crest-realty', 'urban-nest-realty', 'coastal-keys-realty', 'punjab-prime-realty')";
    const updateProperty = db.prepare(
      `UPDATE properties
       SET price = ?, market_value = ?, valuation_verified = 1, valuation_source = ?
       WHERE title = ? AND agency_id IN (SELECT id FROM agencies WHERE slug IN ${demoAgencies})`
    );
    const resetHistory = db.prepare(
      `DELETE FROM property_price_history
       WHERE property_id IN (
         SELECT p.id FROM properties p JOIN agencies a ON a.id = p.agency_id
         WHERE p.title = ? AND a.slug IN ${demoAgencies}
       )`
    );
    db.transaction(() => {
      for (const [title, info] of Object.entries(MARKET_PRICES_2026)) {
        updateProperty.run(info.price, info.price, info.source, title);
        resetHistory.run(title);
      }
      db.prepare("INSERT OR REPLACE INTO platform_settings (key, value) VALUES ('market_prices_version', '2026-12')").run();
    })();
  } catch {
    // Market prices are demo data. The app works without them.
  }
}

/** Adds sample verified valuations so the public price comparison can be tried at once. */
function ensureDemoValuations(db: Database.Database) {
  try {
    const rows = db
      .prepare(
        `SELECT p.id, p.price, a.name AS agency_name FROM properties p
         JOIN agencies a ON a.id = p.agency_id
         WHERE p.market_value IS NULL AND p.status = 'Available' AND p.price > 0
           AND a.slug IN ('skyline-realty', 'capital-crest-realty', 'urban-nest-realty', 'coastal-keys-realty', 'punjab-prime-realty')`
      )
      .all() as Array<{ id: number; price: number; agency_name: string }>;
    const update = db.prepare(
      "UPDATE properties SET market_value = ?, valuation_verified = 1, valuation_source = ? WHERE id = ?"
    );
    const factors = [0.96, 1.03, 0.92, 1.06, 0.98, 1.01];
    rows.forEach((row, index) => {
      update.run(Math.round(row.price * factors[index % factors.length]), `${row.agency_name} valuation desk`, row.id);
    });
  } catch {
    // Demo valuations are a convenience. The app works without them.
  }
}

/** Gives the main demo agency one staff login that can be tried right away. */
function ensureDemoAgentLogin(db: Database.Database) {
  try {
    const agency = db.prepare("SELECT id FROM agencies WHERE slug = 'skyline-realty'").get() as { id: number } | undefined;
    if (!agency) return;
    const existing = db.prepare("SELECT id FROM agents WHERE agency_id = ? AND lower(email) = 'agent@skyline.estate'").get(agency.id);
    if (existing) return;
    db.prepare(
      "INSERT INTO agents (agency_id, name, email, phone, role, active, password_hash) VALUES (?, ?, ?, ?, 'Agent', 1, ?)"
    ).run(agency.id, "Jordan Lee", "agent@skyline.estate", "+91 98555 00177", hashPassword("demo1234"));
  } catch {
    // Demo staff login is a convenience. The app works without it.
  }
}

/** Seeds the platform owner account and the default platform settings once. */
function ensurePlatformDefaults(db: Database.Database) {
  try {
    const admin = db.prepare("SELECT id FROM platform_admins WHERE lower(email) = 'admin@dari.app'").get();
    if (!admin) {
      db.prepare("INSERT INTO platform_admins (name, email, password_hash) VALUES (?, ?, ?)").run(
        "Platform Owner",
        "admin@dari.app",
        hashPassword("admin1234")
      );
    }
    const defaults: Record<string, string> = {
      platform_name: "PropElite",
      default_city: "Ludhiana",
      default_country: "India",
      default_currency: "INR",
      allow_registrations: "1",
    };
    const insert = db.prepare("INSERT OR IGNORE INTO platform_settings (key, value) VALUES (?, ?)");
    for (const [key, value] of Object.entries(defaults)) insert.run(key, value);
  } catch {
    // Platform defaults are a convenience. The app works without them.
  }
}
