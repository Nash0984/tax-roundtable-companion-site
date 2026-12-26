import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { SITE_WALKTHROUGH_VIDEO, videoLength } from "./site-walkthrough";
import { clearOldDescriptionPause } from "./video-player-settings";

// tsx executes .tsx files with the classic JSX runtime during Node tests.
(globalThis as { React?: typeof React }).React = React;

const videoDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../public/videos",
);

/** Reads an MP4's length in seconds from its movie header box (mvhd) without needing ffprobe. */
function mp4Seconds(filePath: string): number {
  const bytes = readFileSync(filePath);
  const at = bytes.indexOf("mvhd");
  assert.ok(at > 0, `${path.basename(filePath)} has no movie header`);
  const version = bytes[at + 4];
  if (version === 1) {
    return Number(bytes.readBigUInt64BE(at + 28)) / bytes.readUInt32BE(at + 24);
  }
  return bytes.readUInt32BE(at + 20) / bytes.readUInt32BE(at + 16);
}

describe("videoLength", () => {
  it("formats singular and plural minutes and seconds", () => {
    assert.equal(videoLength(0), "0 seconds");
    assert.equal(videoLength(1), "1 second");
    assert.equal(videoLength(60), "1 minute");
    assert.equal(videoLength(61), "1 minute 1 second");
    assert.equal(videoLength(125), "2 minutes 5 seconds");
  });
});

describe("clearOldDescriptionPause", () => {
  it("clears prefDescPause once and preserves later user changes", () => {
    const store = new Map<string, string>();
    store.set(
      "Able-Player",
      JSON.stringify({
        preferences: { prefDescPause: true, prefCaptions: 1 },
        sign: {},
        transcript: {},
        voices: [],
      }),
    );
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    clearOldDescriptionPause(() => storage);
    const afterFirst = JSON.parse(store.get("Able-Player") ?? "{}");
    assert.equal("prefDescPause" in afterFirst.preferences, false);
    assert.equal(afterFirst.preferences.prefCaptions, 1);
    assert.equal(afterFirst.preferences.descPauseReset, true);

    // User turns pausing back on after the one-time reset; subsequent mounts must keep it.
    afterFirst.preferences.prefDescPause = true;
    store.set("Able-Player", JSON.stringify(afterFirst));

    clearOldDescriptionPause(() => storage);
    const afterSecond = JSON.parse(store.get("Able-Player") ?? "{}");
    assert.equal(afterSecond.preferences.prefDescPause, true);
  });
});

describe("site walkthrough media bundle", () => {
  it("ships valid MP4, JPEG poster, WebVTT captions, and transcript matching site metadata", () => {
    const slug = SITE_WALKTHROUGH_VIDEO.file;
    const mp4Path = path.join(videoDir, `${slug}.mp4`);
    const posterPath = path.join(videoDir, `${slug}-poster.jpg`);
    const vttPath = path.join(videoDir, `${slug}.vtt`);
    const txtPath = path.join(videoDir, `${slug}.txt`);

    for (const file of [mp4Path, posterPath, vttPath, txtPath]) {
      assert.ok(existsSync(file), `Missing walkthrough asset: ${path.basename(file)}`);
    }

    const mp4 = readFileSync(mp4Path);
    assert.equal(mp4.toString("ascii", 4, 8), "ftyp", "MP4 must have an ISO BMFF ftyp header");
    const actualSeconds = mp4Seconds(mp4Path);
    assert.ok(actualSeconds > 0 && actualSeconds <= 150, `Unexpected MP4 duration: ${actualSeconds}s`);
    assert.ok(
      Math.abs(SITE_WALKTHROUGH_VIDEO.seconds - actualSeconds) <= 1,
      `SITE_WALKTHROUGH_VIDEO.seconds (${SITE_WALKTHROUGH_VIDEO.seconds}) must match MP4 (${actualSeconds.toFixed(1)}s)`,
    );

    const poster = readFileSync(posterPath);
    assert.deepEqual([...poster.subarray(0, 3)], [0xff, 0xd8, 0xff], "Poster must start with JPEG SOI");
    assert.deepEqual([...poster.subarray(-2)], [0xff, 0xd9], "Poster must end with JPEG EOI");

    const vtt = readFileSync(vttPath, "utf8");
    assert.match(vtt, /^WEBVTT\r?\n\r?\n/u, "Captions must start with WEBVTT header");
    const cueCount = (vtt.match(/\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}/gu) ?? []).length;
    assert.ok(cueCount >= 6, `Expected at least 6 WebVTT cues, found ${cueCount}`);

    const txt = readFileSync(txtPath, "utf8");
    assert.ok(txt.trim().length > 0, "Transcript must not be empty");

    assert.doesNotMatch(
      `${vtt}\n${txt}\n${SITE_WALKTHROUGH_VIDEO.shows}`,
      /Maryland/i,
      "Walkthrough assets must not reference Maryland",
    );
    assert.doesNotMatch(
      SITE_WALKTHROUGH_VIDEO.shows,
      /\b202[0-9]\b/u,
      "SITE_WALKTHROUGH_VIDEO.shows must stay timeless without hardcoded tax years",
    );
  });
});
