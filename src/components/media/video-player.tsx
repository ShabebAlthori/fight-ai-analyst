'use client';
import { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';

/**
 * Click-to-load player: shows the thumbnail until the user presses play, then mounts the
 * publisher's official embedded player. Sources that do not permit embedding open externally.
 */
export function VideoPlayer({
  title,
  thumbnailUrl,
  embedUrl,
  url,
  playLabel,
  externalLabel,
  duration,
  autoLoad,
}: {
  title: string;
  thumbnailUrl: string | null;
  embedUrl: string | null;
  url: string;
  playLabel: string;
  externalLabel: string;
  duration?: string | null;
  autoLoad?: boolean;
}) {
  const [playing, setPlaying] = useState(Boolean(autoLoad));
  if (playing && embedUrl) {
    return (
      <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
        <iframe
          src={`${embedUrl}?autoplay=1&rel=0&modestbranding=1`}
          title={title}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }
  const inner = (
    <>
      {thumbnailUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumbnailUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover transition-transform duration-300 group-hover/player:scale-[1.02]" />
      ) : (
        <div className="h-full w-full bg-surface-3" />
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" aria-hidden />
      <span className="absolute start-3 bottom-3 inline-flex size-10 items-center justify-center rounded-full bg-accent text-white shadow-lg transition-transform group-hover/player:scale-105">
        {embedUrl ? <Play className="size-4 translate-x-px fill-current" aria-hidden /> : <ExternalLink className="size-4" aria-hidden />}
      </span>
      {duration && <span className="absolute end-2 bottom-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white tabular">{duration}</span>}
    </>
  );
  if (!embedUrl) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${externalLabel}: ${title}`} className="group/player relative block aspect-video overflow-hidden rounded-lg bg-surface-2">
        {inner}
      </a>
    );
  }
  return (
    <button type="button" onClick={() => setPlaying(true)} aria-label={`${playLabel}: ${title}`} className="group/player relative block aspect-video w-full overflow-hidden rounded-lg bg-surface-2 text-start">
      {inner}
    </button>
  );
}
