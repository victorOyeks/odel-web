"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { api, xsrfNow } from "@/lib/api/client";
import { PROGRESS_DIRTY, clock } from "@/lib/b3";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import type { Playback } from "@/lib/types-b3";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";

type Mode = "video" | "audio";
const BEAT_MS = 20_000;


/**
 * L-06 / L-07 / L-08 player. Nothing loads until she presses play (the data cost is shown first); 360p by default, a
 * quality picker with sizes, audio only (an audio file, or the 240p stream with the picture hidden), speed, resume, and a
 * progress heartbeat every 20 seconds (and on pause, seek and leaving). HLS plays natively on Safari and iOS, through
 * hls.js elsewhere (loaded only when needed), with the MP4 as the fallback.
 */
export function VideoPlayer({ itemId, title, playback, onDone }: { itemId: string; title: string; playback: Playback; onDone?: () => void }) {
  const p = playback;
  // Watched to the end: start again from 0:00 ("Watch again"), never "Resume at 2:00" of a 2:00 video.
  const resumeAt = p.finished ? 0 : (p.resumeAt ?? 0);
  const def = p.qualities.find((q) => q.quality === p.defaultQuality) ?? p.qualities.find((q) => q.default) ?? p.qualities[0];
  const [started, setStarted] = useState(false);
  const [mode, setMode] = useState<Mode>("video");
  const [quality, setQuality] = useState<string>(def?.quality ?? "auto");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(resumeAt);
  const [duration, setDuration] = useState(p.durationSeconds || 0);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [embed, setEmbed] = useState(false);
  const [reload, setReload] = useState(0);
  const router = useRouter();
  const [note, setNote] = useState<string | null>(resumeAt ? `We saved your place at ${clock(resumeAt)}. Playing starts there.` : null);
  const [done, setDone] = useState(!!p.done);
  const [justDone, setJustDone] = useState(false);

  const wrap = useRef<HTMLDivElement>(null);
  const media = useRef<HTMLMediaElement | null>(null);
  const hls = useRef<Hls | null>(null);
  const from = useRef<number>(resumeAt);
  const last = useRef<number>(resumeAt);
  const seeking = useRef(false);
  const startAt = useRef<number>(resumeAt);
  const wantPlay = useRef(false);
  const modeRef = useRef<Mode>("video");
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const audioFile = p.audio?.kind === "AUDIO_FILE";
  const q = p.qualities.find((x) => x.quality === quality) ?? def;

  /** Sends what was watched since the last beat (from → to) and where she is. */
  const beat = useCallback(
    (keepalive = false) => {
      const to = Math.floor(last.current);
      const f = Math.floor(from.current);
      from.current = to;
      const body = { positionSeconds: to, fromSeconds: Math.min(f, to), toSeconds: to, mode: modeRef.current === "audio" ? "AUDIO" : "VIDEO", speed: media.current?.playbackRate ?? 1 };
      if (keepalive) {
        // the week or course page she goes back to refreshes itself once this lands
        try {
          sessionStorage.setItem(PROGRESS_DIRTY, String(Date.now()));
        } catch {
          /* storage off: the page shows it on the next visit */
        }
        const t = xsrfNow();
        void fetch(`/api/v1/content/me/items/${itemId}/progress`, { method: "POST", keepalive: true, credentials: "same-origin", headers: { "content-type": "application/json", ...(t ? { "x-xsrf-token": t } : {}) }, body: JSON.stringify(body) }).catch(() => undefined);
        return;
      }
      void api<{ done: boolean; percentWatched: number }>("POST", `/content/me/items/${itemId}/progress`, body).then((r) => {
        if (r.ok && r.data.done && !done) {
          setDone(true);
          setJustDone(true);
          onDone?.();
          router.refresh(); // the week list beside the player, and the router's cached pages, show Done at once
        }
      });
    },
    [itemId, done, onDone, router],
  );

  // Heartbeat while playing; a last one when she leaves the page.
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => beat(), BEAT_MS);
    return () => window.clearInterval(t);
  }, [playing, beat]);
  const startedRef = useRef(false);
  const beatRef = useRef(beat);
  useEffect(() => {
    startedRef.current = started;
    beatRef.current = beat;
  }, [started, beat]);
  useEffect(() => {
    const leave = () => {
      if (startedRef.current) beatRef.current(true);
    };
    const hidden = () => document.visibilityState === "hidden" && leave();
    window.addEventListener("pagehide", leave);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", hidden);
      leave(); // she moved to another page of the portal: save her place on the way out
    };
  }, []);

  // Load the source for the current mode and quality.
  useEffect(() => {
    if (!started || embed) return;
    const el = media.current;
    if (!el) return;
    let cancelled = false;
    setError(null);
    hls.current?.destroy();
    hls.current = null;
    const src =
      mode === "audio" && p.audio
        ? audioFile
          ? { mp4: p.audio.url }
          : p.audio.url.includes(".m3u8")
            ? { hls: p.audio.url, mp4: p.qualities.find((x) => x.quality === "240p")?.mp4Url ?? undefined }
            : { mp4: p.audio.url }
        : quality === "auto"
          ? { hls: p.auto?.hlsUrl, mp4: def?.mp4Url ?? undefined }
          : { hls: q?.hlsUrl ?? undefined, mp4: q?.mp4Url ?? undefined };
    const fail = () => !cancelled && setError(mode === "audio" ? "The audio did not load. Check your connection and try again." : "This video did not load. Check your connection and try again, or switch to Audio only to use less data.");
    const onMeta = () => {
      if (startAt.current > 3 && (!el.duration || startAt.current < el.duration - 5)) el.currentTime = startAt.current;
      el.playbackRate = speed;
      if (el.duration && Number.isFinite(el.duration)) setDuration(el.duration);
      if (wantPlay.current) el.play().catch(() => setPlaying(false));
    };
    el.addEventListener("loadedmetadata", onMeta, { once: true });
    // The element exists only after she pressed play, so it may load: "metadata" fires loadedmetadata, which seeks to her place
    // and plays. (With preload "none" a native-HLS browser, Safari or a recent Chrome, waited for a play() that never came, and
    // a quality or audio switch stayed at 0:00.)
    (async () => {
      if (src.hls && el.canPlayType("application/vnd.apple.mpegurl")) {
        el.src = src.hls;
      } else if (src.hls) {
        const H = (await import("hls.js")).default;
        if (cancelled) return;
        if (H.isSupported()) {
          const h = new H({ capLevelToPlayerSize: true });
          hls.current = h;
          h.on(H.Events.ERROR, (_e, data) => {
            if (!data.fatal) return;
            h.destroy();
            hls.current = null;
            if (src.mp4 && !cancelled) el.src = src.mp4;
            else fail();
          });
          h.loadSource(src.hls);
          h.attachMedia(el);
        } else if (src.mp4) el.src = src.mp4;
        else fail();
      } else if (src.mp4) {
        el.src = src.mp4;
      } else fail();
    })();
    const onErr = () => {
      if (!hls.current) fail();
    };
    el.addEventListener("error", onErr);
    return () => {
      cancelled = true;
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("error", onErr);
    };
    // speed is applied separately; reloading on a speed change would waste data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, mode, quality, embed, reload]);

  useEffect(() => () => hls.current?.destroy(), []);
  useEffect(() => {
    if (media.current) media.current.playbackRate = speed;
  }, [speed]);

  /** Change quality or mode without losing her place. */
  function switchTo(next: { mode?: Mode; quality?: string }) {
    const el = media.current;
    if (el && started) {
      startAt.current = el.currentTime;
      wantPlay.current = !el.paused;
      beat();
    }
    if (next.mode) setMode(next.mode);
    if (next.quality) setQuality(next.quality);
  }

  function start(m: Mode) {
    wantPlay.current = true;
    setMode(m);
    setStarted(true);
    setNote(null);
  }

  const toggle = () => {
    const el = media.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => setError("Press play again to start."));
    else el.pause();
  };
  /**
   * A jump (the bar, ±10 s): save what was played up to here first, then move. The browser reports the new time before its
   * "seeking" event, so without this the jump itself was counted as watched.
   */
  const seekTo = (t: number) => {
    const el = media.current;
    if (!el || Math.abs(t - el.currentTime) < 0.5) return;
    if (!seeking.current) {
      last.current = el.currentTime;
      seeking.current = true;
      beat();
    }
    el.currentTime = t;
  };
  const skip = (d: number) => {
    const el = media.current;
    if (el) seekTo(Math.max(0, Math.min((el.duration || duration) - 1, el.currentTime + d)));
  };

  const handlers = {
    onPlay: () => {
      setPlaying(true);
      from.current = media.current?.currentTime ?? from.current;
    },
    onPause: () => {
      setPlaying(false);
      beat();
    },
    onEnded: () => {
      setPlaying(false);
      const el = media.current;
      if (el && Number.isFinite(el.duration)) last.current = el.duration; // count the last stretch up to the very end
      beat();
    },
    onTimeUpdate: () => {
      const el = media.current;
      if (!el || seeking.current) return;
      last.current = el.currentTime;
      setTime(el.currentTime);
    },
    onSeeking: () => {
      if (!seeking.current) {
        seeking.current = true;
        beat();
      }
    },
    onSeeked: () => {
      seeking.current = false;
      const el = media.current;
      if (el) {
        from.current = el.currentTime;
        last.current = el.currentTime;
        setTime(el.currentTime);
      }
    },
    onDurationChange: () => {
      const d = media.current?.duration;
      if (d && Number.isFinite(d)) setDuration(d);
    },
  };

  const setRef = (el: HTMLMediaElement | null) => {
    media.current = el;
  };

  return (
    <div className="flex flex-col gap-3">
      <div ref={wrap} className="relative overflow-hidden rounded-lg bg-[#16181d] text-white">
        {embed && p.embedUrl ? (
          <iframe src={p.embedUrl} title={title} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen className="aspect-video w-full border-0" />
        ) : !started ? (
          <div className="flex aspect-video flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="text-label-lg">{title}</p>
            <p className="text-body-sm opacity-80">
              {def ? `Plays at ${def.quality}: about ${def.sizeLabel} for the whole lecture (${def.perMinuteLabel.replace(/^about /, "")}).` : "Plays when you press play."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="lg" variant="accent" leadingIcon="play_arrow" onClick={() => start("video")}>
                {resumeAt ? `Resume at ${clock(resumeAt)}` : p.finished ? "Watch again" : `Play at ${quality === "auto" ? "auto quality" : quality}`}
              </Button>
              {p.audio ? (
                <button type="button" onClick={() => start("audio")} className="inline-flex h-12 items-center gap-2 rounded-md border border-white/60 px-4 text-label hover:bg-white/10">
                  <Icon name="headphones" /> Audio only · {p.audio.sizeLabel}
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            {mode === "audio" && audioFile ? (
              <audio ref={setRef} preload="metadata" className="hidden" {...handlers} />
            ) : (
              <video ref={setRef} preload="metadata" playsInline className={cn("w-full bg-black", mode === "audio" ? "hidden" : "aspect-video")} onClick={toggle} {...handlers} />
            )}
            {mode === "audio" ? (
              <div className="flex aspect-[3/1] flex-col items-center justify-center gap-1 p-4 text-center sm:aspect-[4/1]">
                <Icon name="headphones" size={32} />
                <p className="text-label-lg">Audio only</p>
                <p className="text-body-sm opacity-80">{p.audio?.saving ?? "The picture is off to save data."}</p>
              </div>
            ) : null}
            {error ? (
              <div role="alert" className="absolute inset-x-0 top-0 flex flex-col items-center gap-2 bg-black/80 p-4 text-center text-body">
                {error}
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" className="inline-flex h-10 items-center rounded-md border border-white/60 px-3 text-label" onClick={() => {
                      switchTo({});
                      setReload((n) => n + 1);
                    }}>
                    Try again
                  </button>
                  {p.embedUrl ? (
                    <button type="button" className="inline-flex h-10 items-center rounded-md border border-white/60 px-3 text-label" onClick={() => setEmbed(true)}>
                      Use the backup player
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
            <div className="flex flex-col gap-1 bg-black/60 px-3 pt-2 pb-2">
              <input
                type="range"
                aria-label="Position"
                min={0}
                max={Math.max(1, Math.floor(duration))}
                step={1}
                value={Math.floor(time)}
                onChange={(e) => {
                  seekTo(Number(e.target.value));
                  setTime(Number(e.target.value));
                }}
                className="w-full accent-[var(--accent,#f59e0b)]"
              />
              <div className="flex items-center gap-1">
                <button type="button" aria-label="Back 10 seconds" onClick={() => skip(-10)} className="flex size-10 items-center justify-center rounded-md hover:bg-white/10">
                  <Icon name="replay_10" size={24} />
                </button>
                <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={toggle} className="flex size-10 items-center justify-center rounded-full bg-white/15 hover:bg-white/25">
                  <Icon name={playing ? "pause" : "play_arrow"} size={24} />
                </button>
                <button type="button" aria-label="Forward 10 seconds" onClick={() => skip(10)} className="flex size-10 items-center justify-center rounded-md hover:bg-white/10">
                  <Icon name="forward_10" size={24} />
                </button>
                <span className="ml-1 font-mono text-body-sm tabular-nums">
                  {clock(time)} / {clock(duration)}
                </span>
                <span className="flex-1" />
                <label className="flex items-center gap-1 text-body-sm">
                  <span className="sr-only">Speed</span>
                  <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-9 rounded-md bg-white/10 px-1.5 text-white">
                    {(p.speeds.length ? p.speeds : [1, 1.25, 1.5, 2]).map((s) => (
                      <option key={s} value={s} className="text-ink">
                        {s}x
                      </option>
                    ))}
                  </select>
                </label>
                {mode === "video" ? (
                  <button type="button" aria-label="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : wrap.current?.requestFullscreen?.())} className="flex size-10 items-center justify-center rounded-md hover:bg-white/10">
                    <Icon name="fullscreen" size={24} />
                  </button>
                ) : null}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div role="group" aria-label="Video or audio" className="grid h-12 grid-cols-2 rounded-md border border-line-strong bg-surface p-1 sm:w-auto">
            {(
              [
                ["video", "play_arrow", "Video"],
                ["audio", "headphones", "Audio only"],
              ] as const
            ).map(([m, icon, label]) =>
              m === "audio" && !p.audio ? null : (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => (m === "audio" ? (started ? switchTo({ mode: "audio" }) : start("audio")) : started ? switchTo({ mode: "video" }) : setMode("video"))}
                  className={cn("inline-flex h-full items-center justify-center gap-1.5 rounded-sm px-4 text-label", mode === m ? "bg-brand-subtle text-brand" : "text-ink hover:bg-subtle")}
                >
                  <Icon name={icon} size={20} />
                  {label}
                </button>
              ),
            )}
          </div>
          {mode === "video" ? <QualityMenu playback={p} quality={quality} def={def?.quality} onPick={(x) => switchTo({ mode: "video", quality: x })} /> : null}
        </div>
        <p className="text-body-sm text-ink-2">
          {done ? <span className="mr-2 font-semibold text-success">Done ✓</span> : null}
          {mode === "audio" && p.audio
            ? `Listening · ${p.audio.sizeLabel} · ${p.audio.perMinuteLabel}`
            : `${quality === "auto" || !q ? "Auto quality changes with your connection." : `Uses ${q.perMinuteLabel}.`}${p.audio ? ` Audio only would use ${p.audio.sizeLabel} (${p.audio.saving.replace(/ of the data$/, "")}).` : ""}`}
        </p>
      </div>
      {justDone ? <Banner tone="success" title="Done ✓">You have watched 90% of this lecture.</Banner> : note && !done ? <Banner tone="info" icon="history" title={note} /> : null}
    </div>
  );
}

/** "Quality: 360p · 2.7 MB ▾": a small menu with Auto and each quality, its size and data a minute, a tick on the current one. */
function QualityMenu({ playback: p, quality, def, onPick }: { playback: Playback; quality: string; def?: string; onPick: (q: string) => void }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      btn.current?.focus();
    };
    document.addEventListener("mousedown", off);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", off);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const cur = p.qualities.find((x) => x.quality === quality);
  const options = [
    ...(p.auto ? [{ key: "auto", label: "Auto", sub: "changes with your connection" }] : []),
    ...p.qualities.map((x) => ({ key: x.quality, label: `${x.quality} · ${x.sizeLabel}${x.quality === def ? " (recommended)" : ""}`, sub: x.perMinuteLabel })),
  ];
  return (
    <div ref={wrap} className="relative">
      <button
        ref={btn}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          const r = btn.current?.getBoundingClientRect();
          // open upwards when the menu (about 260 px) would run off the bottom of the window
          setUp(!!r && window.innerHeight - r.bottom < 350 && r.top > 270); // 350: the menu plus a phone's bottom tab bar
          setOpen((o) => !o);
        }}
        className="inline-flex h-12 w-full items-center justify-between gap-2 rounded-md border border-line-strong bg-surface px-4 text-label text-ink hover:bg-subtle sm:w-auto"
      >
        <span>Quality: {quality === "auto" || !cur ? "Auto" : `${cur.quality} · ${cur.sizeLabel}`}</span>
        <Icon name="expand_more" size={20} className="text-icon-2" />
      </button>
      {open ? (
        <div role="menu" aria-label="Quality" className={cn("absolute right-0 z-30 flex w-full min-w-64 flex-col rounded-lg border border-line bg-surface p-1 shadow-pop sm:w-72", up ? "bottom-full mb-2" : "top-full mt-2")}>
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              role="menuitemradio"
              aria-checked={quality === o.key}
              onClick={() => {
                setOpen(false);
                if (o.key !== quality) onPick(o.key);
              }}
              className="flex min-h-12 items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-subtle"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn("text-label", quality === o.key ? "text-brand" : "text-ink")}>{o.label}</span>
                <span className="text-body-sm text-ink-2">{o.sub}</span>
              </span>
              {quality === o.key ? <Icon name="check" size={20} className="text-brand" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
