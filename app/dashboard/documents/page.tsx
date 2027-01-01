import { redirect } from "next/navigation";
import { DocumentsManager } from "@/components/dashboard/DocumentsManager";
import { getCurrentSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { PropertyDocumentWithProperty } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardDocumentsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  const agency = session.agency;
  const db = getDb();
  const documents = await db
    .prepare(
      `SELECT d.*, p.title AS property_title
       FROM property_documents d
       LEFT JOIN properties p ON p.id = d.property_id AND p.agency_id = d.agency_id
       WHERE d.agency_id = ?
       ORDER BY d.id DESC`
    )
    .all(agency.id) as PropertyDocumentWithProperty[];
  const properties = await db
    .prepare("SELECT id, title, location, city FROM properties WHERE agency_id = ? ORDER BY title ASC")
    .all(agency.id) as Array<{ id: number; title: string; location: string; city: string }>;

  return <DocumentsManager documents={documents} properties={properties} />;
}
