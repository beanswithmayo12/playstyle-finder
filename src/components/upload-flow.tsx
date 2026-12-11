"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SignUp } from "@clerk/nextjs";
import { POSITION_OPTIONS } from "@/data/quiz";
import { clearPendingReel, loadPendingReel } from "@/lib/pending-reel";
import { SiteHeader } from "@/components/site-header";
import { SignUpStage } from "@/components/signup-stage";
import { VideoDropzone, reelContentType } from "./video-dropzone";

type Stage = "form" | "uploading" | "analyzing" | "queued" | "error";

const ANALYZING_LINES = [
  "Pulling frames from your reel…",
  "Finding you on film (jersey check)…",
  "Logging take-ons, passes, and pressing actions…",
  "Scoring your 12 attributes…",
  "Matching you against the pros…",
];

export function UploadFlow({
  signedIn,
  initialPosition,
  proNames,
  concierge = false,
  hasReport = false,
}: {
  signedIn: boolean;
  initialPosition: string | null;
  /** Roster names for the locked report's shuffle on the sign-up step. */
  proNames: string[];
  /** Beta: film is reviewed by hand (docs/12), so uploads join a queue. */
  concierge?: boolean;
  /** The player already has a report (quiz or film) to go back to. */
  hasReport?: boolean;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("form");
  const [file, setFile] = useState<File | null>(null);
  const [position, setPosition] = useState(initialPosition ?? "");
  const [jerseyColor, setJerseyColor] = useState("");
  const [jerseyNumber, setJerseyNumber] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [lineIdx, setLineIdx] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Pick up a reel dropped on the landing page.
  useEffect(() => {
    loadPendingReel().then((f) => f && setFile(f));
  }, []);

  useEffect(() => {
    if (stage !== "analyzing") return;
    const t = setInterval(() => setLineIdx((i) => (i + 1) % ANALYZING_LINES.length), 4000);
    return () => clearInterval(t);
  }, [stage]);

  useEffect(
    () => () => {
      if (pollRef.current) clearInterval(pollRef.current);
    },
    [],
  );

  const ready = !!file && !!position && !!jerseyColor.trim() && !!jerseyNumber.trim();

  async function start() {
    if (!file || !ready) return;
    const contentType = reelContentType(file);
    if (!contentType) {
      setError("That file isn't a video we can read — use an mp4, mov, or webm.");
      return;
    }
    setError("");
    setStage("uploading");
    try {
      const presign = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentType, sizeBytes: file.size }),
      });
      const presignData = await presign.json();
      if (!presign.ok) throw new Error(presignData.error ?? "upload setup failed");

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", presignData.uploadUrl);
        xhr.setRequestHeader("Content-Type", contentType);
        xhr.upload.onprogress = (e) =>
          e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
        xhr.onload = () =>
          xhr.status >= 200 && xhr.status < 300
            ? resolve()
            : reject(new Error(`upload failed (${xhr.status})`));
        xhr.onerror = () => reject(new Error("upload failed — check your connection"));
        xhr.send(file);
      });
      await clearPendingReel();

      const analyze = await fetch("/api/analyze/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoKey: presignData.videoKey,
          jerseyColor,
          jerseyNumber,
          positionGroup: position,
        }),
      });
      const analyzeData = await analyze.json();
      if (!analyze.ok) throw new Error(analyzeData.error ?? "could not start analysis");
      if (analyzeData.review === "concierge") {
        setStage("queued");
        return;
      }

      setStage("analyzing");
      pollRef.current = setInterval(async () => {
        const res = await fetch(`/api/assessments/${analyzeData.assessmentId}`).catch(() => null);
        if (!res?.ok) return;
        const { status } = await res.json();
        if (status === "COMPLETE") {
          if (pollRef.current) clearInterval(pollRef.current);
          router.replace("/dashboard?reveal=1");
        } else if (status === "FAILED") {
          if (pollRef.current) clearInterval(pollRef.current);
          setError("Analysis failed — the footage may be too unclear. Try a different reel.");
          setStage("error");
        }
      }, 5000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "something went wrong");
      setStage("error");
    }
  }

  if (!signedIn) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <SignUpStage
          steps={["Film", "Account", "Your report"]}
          current={1}
          eyebrow="Highlight reel"
          heading="Your film is ready to scout."
          lede="Create your free account and we'll analyze your reel and reveal which professional player your game matches."
          teaser={{ names: proNames, position: null, match: null }}
        >
          <SignUp routing="hash" forceRedirectUrl="/upload" signInForceRedirectUrl="/upload" />
        </SignUpStage>
      </div>
    );
  }

  return (
    <main className="flex min-h-screen flex-col text-ink">
      <SiteHeader width="max-w-xl" />

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 pb-16">
        {stage === "form" || stage === "error" ? (
          <>
            <h1 className="display text-4xl">Scout my film</h1>
            <p className="mt-3 text-soft">
              Tell us where you play and how to spot you, and we&apos;ll do the rest.
            </p>
            {concierge && (
              <p className="mt-4 border-l-[3px] border-cobalt pl-3 text-sm text-ink-2">
                During the beta, every tape is broken down by hand: every take-on, pass, shot and
                tackle, where it happened, and whether it worked. Free. Your report appears on your
                dashboard within a couple of days.
              </p>
            )}

            <div className="mt-8 space-y-5">
              {file ? (
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-cobalt/40 bg-cobalt/5 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{file.name}</p>
                    <p className="text-sm text-soft">{(file.size / 1024 / 1024).toFixed(1)} MB</p>
                  </div>
                  <button
                    onClick={() => {
                      setFile(null);
                      clearPendingReel();
                    }}
                    className="shrink-0 text-sm text-soft underline hover:text-cobalt"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <VideoDropzone onFile={setFile} />
              )}

              <label className="block">
                <span className="mb-2 block text-sm font-medium text-ink-2">Your position</span>
                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="w-full rounded-lg border border-rule bg-surface p-3 text-ink focus:border-cobalt focus:outline-none"
                >
                  <option value="" disabled>
                    Where do you play most often?
                  </option>
                  {POSITION_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-ink-2">Jersey color</span>
                  <input
                    value={jerseyColor}
                    onChange={(e) => setJerseyColor(e.target.value)}
                    placeholder="e.g. red with white stripes"
                    className="w-full rounded-lg border border-rule bg-surface p-3 text-ink placeholder:text-faint focus:border-cobalt focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-ink-2">Jersey number</span>
                  <input
                    value={jerseyNumber}
                    onChange={(e) => setJerseyNumber(e.target.value)}
                    placeholder="e.g. 10"
                    className="w-full rounded-lg border border-rule bg-surface p-3 text-ink placeholder:text-faint focus:border-cobalt focus:outline-none"
                  />
                </label>
              </div>

              {error && <p className="text-sm text-bad">{error}</p>}
              <button
                onClick={start}
                disabled={!ready}
                className="pop w-full rounded-lg bg-cobalt px-6 py-3 font-semibold text-on-cobalt transition hover:bg-cobalt-hover disabled:opacity-40"
              >
                {concierge ? "Upload my film" : <>Upload &amp; analyze my film</>}
              </button>
              <p className="text-center text-sm text-soft">
                No highlights?{" "}
                <Link href="/quiz" className="text-ink-2 underline hover:text-cobalt">
                  Take the 3-minute quiz instead
                </Link>
              </p>
            </div>
          </>
        ) : stage === "queued" ? (
          <div className="text-center">
            <p className="label">Got it</p>
            <h1 className="display mt-3 text-3xl">Your film is with our scout.</h1>
            <p className="mx-auto mt-3 max-w-sm text-soft">
              We&apos;ll break down every action and add your film report to your dashboard,
              usually within a couple of days.
            </p>
            {hasReport ? (
              <Link href="/dashboard" className="btn-primary mt-6">
                Back to my dashboard
              </Link>
            ) : (
              <>
                <p className="mx-auto mt-6 max-w-sm text-sm text-ink-2">
                  While you wait, take the 3-minute self-scout. Your film report gets compared with it.
                </p>
                <Link href="/quiz" className="btn-primary mt-4">
                  Take my self-scout <span className="nudge">→</span>
                </Link>
              </>
            )}
          </div>
        ) : stage === "uploading" ? (
          <div className="text-center">
            <h1 className="display text-3xl">Uploading your reel…</h1>
            <div className="mx-auto mt-6 h-2 w-full max-w-sm overflow-hidden rounded-full bg-track">
              <div className="h-2 rounded-full bg-cobalt transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-3 text-sm text-soft">{progress}% — keep this tab open</p>
          </div>
        ) : (
          <div className="text-center">
            <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-rule border-t-cobalt" />
            <h1 className="display mt-6 text-3xl">Analyzing your film…</h1>
            <p className="mt-2 text-soft">{ANALYZING_LINES[lineIdx]}</p>
            <p className="mt-6 text-sm text-faint">
              This takes a minute or two. You&apos;ll land on your match automatically.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
