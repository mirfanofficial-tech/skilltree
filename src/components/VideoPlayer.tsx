/**
 * One player for lesson videos.
 *
 * A YouTube video shows its picture with our own play button until it is clicked, and goes back to
 * the picture when it ends. While it plays, YouTube's control bar (settings, logo) is switched off
 * and our own controls sit under the video. YouTube's terms do not allow covering its player, so
 * nothing is ever placed on top of it.
 */
import { useEffect, useRef, useState } from 'react';
import { Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import clsx from 'clsx';
import { formatClock, getEmbedUrl, getVideoThumbnail, isPlayableVideo } from '@/utils/video';

type Player = {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setPlaybackRate: (rate: number) => void;
};
type PlayerApi = {
  Player: new (
    frame: HTMLIFrameElement,
    options: { events: { onReady: (event: { target: Player }) => void; onStateChange: (event: { data: number }) => void } },
  ) => unknown;
};
type ApiWindow = Window & { YT?: PlayerApi; onYouTubeIframeAPIReady?: () => void };

const ENDED = 0;
const PLAYING = 1;
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
let apiPromise: Promise<PlayerApi> | null = null;

/** YouTube's player script, loaded once and only after someone presses play. */
function loadPlayerApi(): Promise<PlayerApi> {
  const host = window as ApiWindow;
  apiPromise ??= new Promise((resolve) => {
    if (host.YT?.Player) return resolve(host.YT);
    host.onYouTubeIframeAPIReady = () => resolve(host.YT as PlayerApi);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(script);
  });
  return apiPromise;
}

function YouTubePlayer({ embed, thumbnail, title, className }: { embed: string; thumbnail: string; title: string; className?: string }) {
  const [started, setStarted] = useState(false);
  const [player, setPlayer] = useState<Player | null>(null);
  const [running, setRunning] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!started) return;
    let active = true;
    void loadPlayerApi().then((api) => {
      if (!active || !frame.current) return;
      new api.Player(frame.current, {
        events: {
          onReady: (event) => active && setPlayer(event.target),
          onStateChange: (event) => {
            if (!active) return;
            setRunning(event.data === PLAYING);
            if (event.data === ENDED) {
              if (document.fullscreenElement) void document.exitFullscreen();
              setPlayer(null);
              setStarted(false);
            }
          },
        },
      });
    });
    return () => {
      active = false;
    };
  }, [started]);

  // The player does not report the time by itself, so ask for it.
  useEffect(() => {
    if (!player) return;
    const timer = window.setInterval(() => {
      setTime(player.getCurrentTime());
      setDuration(player.getDuration());
      setMuted(player.isMuted());
    }, 250);
    return () => window.clearInterval(timer);
  }, [player]);

  useEffect(() => {
    const update = () => setFullscreen(Boolean(box.current) && document.fullscreenElement === box.current);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  if (!started) {
    return (
      <button
        type="button"
        onClick={() => {
          setTime(0);
          setSpeed(1);
          setStarted(true);
        }}
        aria-label={`Play video: ${title}`}
        className={clsx('group relative block aspect-video w-full overflow-hidden bg-black', className)}
      >
        <img src={thumbnail} alt="" className="h-full w-full object-cover" />
        <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition group-hover:bg-black/35">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg transition group-hover:scale-105">
            <Play className="h-7 w-7 translate-x-0.5" fill="currentColor" aria-hidden="true" />
          </span>
        </span>
      </button>
    );
  }

  // controls=0 removes YouTube's control bar; rel=0 keeps suggestions to the same channel.
  const query = new URLSearchParams({
    autoplay: '1',
    controls: '0',
    rel: '0',
    iv_load_policy: '3',
    playsinline: '1',
    enablejsapi: '1',
    origin: window.location.origin,
  });
  const control = 'rounded-md p-1.5 hover:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 disabled:opacity-40';
  // iPhones cannot put a page element into full screen, so the button is left out there.
  const canFullscreen = Boolean(document.fullscreenEnabled);

  return (
    <div ref={box} className={clsx('flex w-full flex-col overflow-hidden bg-black', className)}>
      <iframe
        ref={frame}
        src={`${embed}?${query}`}
        title={title}
        className={clsx('w-full', fullscreen ? 'min-h-0 flex-1' : 'aspect-video')}
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
      <div className="flex items-center gap-2 bg-slate-950 px-2 py-1.5 text-white">
        <button
          type="button"
          className={control}
          disabled={!player}
          aria-label={running ? 'Pause' : 'Play'}
          onClick={() => (running ? player?.pauseVideo() : player?.playVideo())}
        >
          {running ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
        </button>
        <input
          type="range"
          min={0}
          max={Math.floor(duration) || 0}
          value={Math.floor(time)}
          disabled={!player}
          aria-label="Seek"
          aria-valuetext={`${formatClock(time)} of ${formatClock(duration)}`}
          onChange={(event) => {
            const next = Number(event.target.value);
            setTime(next);
            player?.seekTo(next, true);
          }}
          className="min-w-0 flex-1 cursor-pointer accent-brand-500"
        />
        <span className="shrink-0 text-xs tabular-nums">
          {formatClock(time)} / {formatClock(duration)}
        </span>
        <button
          type="button"
          className={control}
          disabled={!player}
          aria-label={muted ? 'Unmute' : 'Mute'}
          onClick={() => {
            if (muted) player?.unMute();
            else player?.mute();
            setMuted(!muted);
          }}
        >
          {muted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button
          type="button"
          className={clsx(control, 'w-11 shrink-0 text-xs font-semibold tabular-nums')}
          disabled={!player}
          aria-label={`Playback speed ${speed}x, change`}
          onClick={() => {
            const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
            player?.setPlaybackRate(next);
            setSpeed(next);
          }}
        >
          {speed}x
        </button>
        {canFullscreen && (
          <button
            type="button"
            className={control}
            aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}
            onClick={() => void (fullscreen ? document.exitFullscreen() : box.current?.requestFullscreen())}
          >
            {fullscreen ? <Minimize className="h-4 w-4" aria-hidden="true" /> : <Maximize className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
      </div>
    </div>
  );
}

/** Renders nothing when the address is not a video the site can play. */
export function VideoPlayer({ url, title, className }: { url: string; title: string; className?: string }) {
  const frame = clsx('aspect-video w-full', className);
  const embed = getEmbedUrl(url);
  const thumbnail = getVideoThumbnail(url);

  if (embed && thumbnail) {
    // The key resets the player to its picture when another lesson is chosen.
    return <YouTubePlayer key={embed} embed={embed} thumbnail={thumbnail} title={title} className={className} />;
  }
  if (embed) {
    return (
      <iframe
        src={embed}
        title={title}
        className={clsx('bg-black', frame)}
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    );
  }
  if (isPlayableVideo(url)) {
    return <video src={url} controls preload="metadata" aria-label={title} className={clsx('bg-black', frame)} />;
  }
  return null;
}
