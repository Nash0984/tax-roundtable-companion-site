import { lazy, Suspense, useEffect, useState } from "react";

const WalkthroughVideo = lazy(() => import("./walkthrough-video"));

export interface SiteWalkthroughMeta {
  file: string;
  seconds: number;
  width: number;
  height: number;
  narrated: true;
  shows: string;
}

export const SITE_WALKTHROUGH_VIDEO: SiteWalkthroughMeta = {
  file: "free-tax-prep-roundtable",
  seconds: 121,
  width: 1920,
  height: 1080,
  narrated: true,
  shows:
    "A volunteer moves from home-page search and quick jump through role-based training, plain-language guides and printable sheets, publication corrections with privacy blocking, tax numbers, IRS notices and e-file rejects, the refundable credits check, desk calculators and VIN lookup, handouts, site operations, and the cited tax law assistant.",
};

/** Formats a video's running time in plain words, such as "2 minutes 4 seconds". */
export function videoLength(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  const unit = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  return [minutes > 0 ? unit(minutes, "minute") : "", seconds > 0 || minutes === 0 ? unit(seconds, "second") : ""]
    .filter(Boolean)
    .join(" ");
}

/**
 * Collapsible, lazy-mounted accessible walkthrough player.
 * Stays closed until requested (or navigated to via #site-walkthrough) so initial
 * page weight and layout stability are unchanged.
 */
export function SiteWalkthrough({
  siteTitle,
  surface,
}: {
  siteTitle?: string;
  surface: "home" | "training";
}) {
  const [open, setOpen] = useState(
    () => typeof window !== "undefined" && window.location.hash === "#site-walkthrough",
  );

  useEffect(() => {
    const syncFromHash = () => {
      if (window.location.hash === "#site-walkthrough") {
        setOpen(true);
      }
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const name = siteTitle?.trim() || "Free Tax Prep Roundtable";
  const base = `${import.meta.env.BASE_URL}videos/${SITE_WALKTHROUGH_VIDEO.file}`;
  const title = `Walkthrough of ${name}`;

  return (
    <details
      id="site-walkthrough"
      className="tools-video"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary data-testid={`summary-walkthrough-${surface}`}>Watch walkthrough: {name}</summary>
      {open ? (
        <Suspense
          fallback={
            <p className="small muted tool-video-loading" role="status">
              Loading video player…
            </p>
          }
        >
          <WalkthroughVideo
            id={`video-walkthrough-${surface}`}
            title={title}
            src={`${base}.mp4`}
            poster={`${base}-poster.jpg`}
            transcriptSrc={`${base}.txt`}
            transcriptLabel={`Read the scene descriptions: ${name}`}
            downloadLabel={`Download the walkthrough of ${name}`}
            width={SITE_WALKTHROUGH_VIDEO.width}
            height={SITE_WALKTHROUGH_VIDEO.height}
            preload="none"
            testId={`video-walkthrough-${surface}`}
            captionId={`caption-walkthrough-${surface}`}
            caption={
              <>
                <strong>{title}.</strong> {videoLength(SITE_WALKTHROUGH_VIDEO.seconds)}. A voice
                explains each step, and the captions are part of the picture. A written transcript
                is linked below. {SITE_WALKTHROUGH_VIDEO.shows}
              </>
            }
          />
        </Suspense>
      ) : null}
    </details>
  );
}
