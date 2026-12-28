/** Column list for team member rows. Never includes the stored password hash. */
export const PUBLIC_AGENT_COLUMNS =
  "id, agency_id, name, email, phone, role, active, created_at, (password_hash != '') AS has_login";
