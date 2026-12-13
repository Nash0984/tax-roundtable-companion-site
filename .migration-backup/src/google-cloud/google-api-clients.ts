import { auth as gmailAuth, gmail, type gmail_v1 } from "@googleapis/gmail";
import { auth as sheetsAuth, sheets, type sheets_v4 } from "@googleapis/sheets";

// Google Sheets: the app signs in as its own Cloud Run service account.
// Share the Errata_Master spreadsheet with that service account's email (Editor).
export function getSheetsClient(): sheets_v4.Sheets {
  const googleAuth = new sheetsAuth.GoogleAuth({ scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  return sheets({ version: "v4", auth: googleAuth });
}

// Gmail: the topic reader reads the mailbox that receives the Roundtable list.
// It uses an OAuth refresh token for that mailbox (read-only scope), kept in Secret Manager
// and passed to the Cloud Run job as an environment variable.
export function getGmailClient(): gmail_v1.Gmail {
  const clientId = requireEnvironmentValue("GMAIL_OAUTH_CLIENT_ID");
  const clientSecret = requireEnvironmentValue("GMAIL_OAUTH_CLIENT_SECRET");
  const refreshToken = requireEnvironmentValue("GMAIL_OAUTH_REFRESH_TOKEN");
  const oauthClient = new gmailAuth.OAuth2(clientId, clientSecret);
  oauthClient.setCredentials({ refresh_token: refreshToken });
  return gmail({ version: "v1", auth: oauthClient });
}

export function requireEnvironmentValue(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The ${name} setting is missing. See .env.example and README.md.`);
  return value;
}
