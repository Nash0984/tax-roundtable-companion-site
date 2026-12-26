import AblePlayer from "ableplayer";
import { useEffect, useRef, type ReactNode } from "react";

import { clearOldDescriptionPause } from "./video-player-settings";

import "ableplayer/styles/ableplayer.css";

export interface WalkthroughVideoProps {
  id: string;
  title: string;
  src: string;
  poster: string;
  /** Leave out when narration and burned-in captions already carry the same words. */
  descriptionsSrc?: string;
  transcriptSrc: string;
  transcriptLabel: string;
  downloadLabel: string;
  width: number;
  height: number;
  preload?: "none" | "metadata" | "auto";
  testId: string;
  figureClassName?: string;
  captionId: string;
  caption: ReactNode;
}

/**
 * Shared accessible video player for site walkthroughs using Able Player.
 * Exposes keyboard- and screen-reader-accessible controls, optional WebVTT scene
 * descriptions for silent videos, and a linked plain-text transcript.
 *
 * Both description attributes stay on every video so Able Player does not save
 * pausing-on-descriptions as the global default on first visit.
 */
export function WalkthroughVideo({
  id,
  title,
  src,
  poster,
  descriptionsSrc,
  transcriptSrc,
  transcriptLabel,
  downloadLabel,
  width,
  height,
  preload = "none",
  testId,
  figureClassName = "tools-recording",
  captionId,
  caption,
}: WalkthroughVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    clearOldDescriptionPause();
    const player = new AblePlayer(video);
    return () => player.dispose();
  }, []);

  return (
    <figure className={figureClassName} aria-label={title}>
      <video
        ref={videoRef}
        id={id}
        className="tool-video"
        preload={preload}
        playsInline
        poster={poster}
        width={width}
        height={height}
        title={title}
        aria-label={title}
        aria-describedby={captionId}
        data-testid={testId}
        data-state-descriptions="on"
        data-desc-pause-default="off"
      >
        <source src={src} type="video/mp4" />
        {descriptionsSrc && (
          <track kind="descriptions" src={descriptionsSrc} srcLang="en" label="Scene descriptions" />
        )}
        <a href={src}>{downloadLabel}</a>
      </video>
      <figcaption id={captionId} className="tool-video-note">
        {caption}
      </figcaption>
      <p className="tool-video-transcript">
        <a href={transcriptSrc} aria-label={transcriptLabel}>
          Read the scene descriptions
        </a>
      </p>
    </figure>
  );
}

export default WalkthroughVideo;
