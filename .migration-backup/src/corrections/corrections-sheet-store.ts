import { getSheetsClient, requireEnvironmentValue } from "@/google-cloud/google-api-clients";
import type { Correction, CorrectionStatus } from "@/site-content/site-content-types";
import {
  CORRECTIONS_SHEET_APPEND_RANGE,
  CORRECTIONS_SHEET_DATA_RANGE,
  CORRECTIONS_SHEET_TAB,
  STATUS_COLUMN_LETTER,
  VERIFIED_ON_COLUMN_LETTER,
  correctionToRow,
  readCorrectionRow,
} from "./corrections-sheet-layout";

// Reads and writes the Errata_Master sheet. Writes use "RAW" input, so text that starts
// with "=" is stored as text and can never run as a spreadsheet formula.

export function correctionsSheetUrl(): string {
  const sheetId = process.env.CORRECTIONS_SHEET_ID;
  return sheetId ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit` : "";
}

export async function readAllCorrectionRows(): Promise<Correction[]> {
  const response = await getSheetsClient().spreadsheets.values.get({
    spreadsheetId: requireEnvironmentValue("CORRECTIONS_SHEET_ID"),
    range: CORRECTIONS_SHEET_DATA_RANGE,
  });
  const rows = (response.data.values ?? []) as string[][];
  return rows.map(readCorrectionRow).filter((correction): correction is Correction => correction !== null);
}

export async function appendCorrectionRow(correction: Correction): Promise<void> {
  await getSheetsClient().spreadsheets.values.append({
    spreadsheetId: requireEnvironmentValue("CORRECTIONS_SHEET_ID"),
    range: CORRECTIONS_SHEET_APPEND_RANGE,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [correctionToRow(correction)] },
  });
}

/** Sets the Status cell (and Verified on, for Verified) of the row with this id. */
export async function setCorrectionStatus(correctionId: string, status: CorrectionStatus, today: string): Promise<boolean> {
  const spreadsheetId = requireEnvironmentValue("CORRECTIONS_SHEET_ID");
  const client = getSheetsClient();
  const response = await client.spreadsheets.values.get({ spreadsheetId, range: CORRECTIONS_SHEET_DATA_RANGE });
  const rows = (response.data.values ?? []) as string[][];
  const index = rows.findIndex((row) => readCorrectionRow(row)?.id === correctionId);
  if (index < 0) return false;
  const sheetRow = index + 2; // Row 1 holds the headers.
  const data: { range: string; values: string[][] }[] = [{ range: `${CORRECTIONS_SHEET_TAB}!${STATUS_COLUMN_LETTER}${sheetRow}`, values: [[status]] }];
  if (status === "Verified") data.push({ range: `${CORRECTIONS_SHEET_TAB}!${VERIFIED_ON_COLUMN_LETTER}${sheetRow}`, values: [[today]] });
  await client.spreadsheets.values.batchUpdate({ spreadsheetId, requestBody: { valueInputOption: "RAW", data } });
  return true;
}
