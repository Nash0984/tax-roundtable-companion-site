// What the moderator desk shows about the nightly source check.
import type { getNeonPool } from "@workspace/db/neon";

type Queryable = Pick<ReturnType<typeof getNeonPool>, "query">;

export interface SourceCheckItem {
  url: string;
  status: "changed" | "unreachable" | "too_large";
  /** Set while a change is waiting to be checked. */
  changedAt: string | null;
  figures: string[];
  guides: string[];
  corrections: string[];
  missingNumbers: string[];
}

export interface SourceChecks {
  lastRunAt: string | null;
  items: SourceCheckItem[];
}

const UNCHECKED = "changed_at IS NOT NULL AND (checked_off_at IS NULL OR changed_at > checked_off_at)";

export async function listSourceChecks(pool: Queryable): Promise<SourceChecks> {
  const run = await pool.query("SELECT completed_at FROM source_check_runs WHERE id = 1");
  const { rows } = await pool.query(`
    SELECT c.url, c.last_status, c.newly_absent,
           CASE WHEN ${UNCHECKED} THEN c.changed_at END AS changed_at,
           ARRAY(SELECT label || ' (' || tax_year || ')' FROM tax_parameters
                 WHERE authority_url = c.url AND status = 'active'
                 ORDER BY label, tax_year) AS figures,
           (SELECT jsonb_object_agg(parameter_key, label) FROM tax_parameters
            WHERE authority_url = c.url AND status = 'active') AS labels,
           ARRAY(SELECT title FROM guides
                 WHERE status = 'published' AND sources @> jsonb_build_array(jsonb_build_object('url', c.url))
                 ORDER BY title) AS guides,
           ARRAY(SELECT trim(publication_label || ' ' || coalesce(page, '')) FROM pub_corrections
                 WHERE primary_sources @> jsonb_build_array(jsonb_build_object('url', c.url))
                 ORDER BY 1) AS corrections
    FROM source_checks c
    WHERE c.last_status <> 'ok' OR (${UNCHECKED})
    ORDER BY changed_at DESC NULLS LAST, c.url`);
  return {
    lastRunAt: run.rows[0] ? new Date(run.rows[0].completed_at).toISOString() : null,
    items: rows.map((row) => ({
      url: String(row.url),
      status: row.last_status === "ok" ? "changed" : row.last_status,
      changedAt: row.changed_at ? new Date(row.changed_at).toISOString() : null,
      figures: row.figures,
      guides: row.guides,
      corrections: row.corrections,
      // Stored as "<tax number key>:<number>".
      missingNumbers: (row.newly_absent as string[]).map((entry) => {
        const split = entry.indexOf(":");
        const key = entry.slice(0, split);
        return `${row.labels?.[key] ?? key}: ${entry.slice(split + 1)}`;
      }),
    })),
  };
}

/**
 * Checks off the change the moderator saw, named by its changedAt. A later change
 * stays listed. Returns false when the source is not one the check knows.
 */
export async function checkOffSource(
  pool: Queryable,
  url: string,
  userId: string,
  changedAt: string,
): Promise<boolean> {
  const updated = await pool.query(
    `UPDATE source_checks SET checked_off_at = GREATEST(checked_off_at, $3::timestamptz), checked_off_by = $2,
       newly_absent = CASE WHEN changed_at > $3::timestamptz THEN newly_absent ELSE '[]'::jsonb END
     WHERE url = $1
     RETURNING COALESCE(changed_at > $3::timestamptz, false) AS newer`,
    [url, userId, changedAt],
  );
  if (!updated.rows[0]) return false;
  if (updated.rows[0].newer) return true;
  await pool.query(
    `UPDATE guides SET source_changed_urls = array_remove(source_changed_urls, $1)
     WHERE source_changed_urls @> ARRAY[$1]`,
    [url],
  );
  return true;
}
