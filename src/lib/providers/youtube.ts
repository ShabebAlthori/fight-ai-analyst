/**
 * Official UFC YouTube videos through the YouTube Data API v3 (requires YOUTUBE_API_KEY):
 * the channel's uploads playlist (up to 100 uploads) with durations and the `embeddable` flag.
 * The public RSS feed is not used: youtube.com/robots.txt disallows /feeds/videos.xml.
 * Videos are only ever played through YouTube's own embedded player or linked out.
 */
import { fetchJson } from './http';
import type { NormalizedVideo } from './types';

export function embedUrlFor(videoId: string) {
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}

type ApiItem = { id: string; title: string; description: string; publishedAt: string; channelTitle: string };

/** Maps an uploads-playlist item plus its video details to our normalized shape. */
export function toVideo(x: ApiItem, d?: { duration: number | null; embeddable: boolean }): NormalizedVideo {
  return {
    sourceId: 'youtube',
    provider: 'youtube' as const,
    externalId: x.id,
    title: x.title,
    description: x.description,
    thumbnailUrl: `https://i.ytimg.com/vi/${x.id}/hqdefault.jpg`,
    url: `https://www.youtube.com/watch?v=${x.id}`,
    embedUrl: d?.embeddable === false ? null : embedUrlFor(x.id),
    channelName: x.channelTitle,
    isOfficial: true,
    publishedAt: new Date(x.publishedAt),
    durationSeconds: d?.duration ?? null,
  };
}

/** ISO-8601 duration "PT1H2M3S" → seconds */
export function parseIsoDuration(d: string | undefined | null): number | null {
  const m = d?.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  return Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0);
}

async function viaApi(channelId: string, apiKey: string): Promise<NormalizedVideo[]> {
  const uploads = `UU${channelId.slice(2)}`;
  const items: ApiItem[] = [];
  let pageToken = '';
  for (let page = 0; page < 2; page++) {
    const url = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
    url.search = new URLSearchParams({ part: 'snippet', playlistId: uploads, maxResults: '50', ...(pageToken ? { pageToken } : {}) }).toString();
    const res = await fetchJson<any>(url.toString(), { headers: { 'X-Goog-Api-Key': apiKey } });
    for (const it of res.items ?? []) {
      const sn = it.snippet;
      if (sn?.resourceId?.videoId) {
        items.push({ id: sn.resourceId.videoId, title: sn.title, description: sn.description, publishedAt: sn.publishedAt, channelTitle: sn.channelTitle });
      }
    }
    pageToken = res.nextPageToken;
    if (!pageToken) break;
  }
  const details = new Map<string, { duration: number | null; embeddable: boolean }>();
  for (let i = 0; i < items.length; i += 50) {
    const ids = items.slice(i, i + 50).map((x) => x.id).join(',');
    const url = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status&id=${ids}`;
    const res = await fetchJson<any>(url, { headers: { 'X-Goog-Api-Key': apiKey } });
    for (const v of res.items ?? []) {
      details.set(v.id, { duration: parseIsoDuration(v.contentDetails?.duration), embeddable: v.status?.embeddable !== false });
    }
  }
  return items.map((x) => toVideo(x, details.get(x.id)));
}

export const youtubeProvider = {
  fetchChannel(channelId: string, apiKey: string): Promise<NormalizedVideo[]> {
    return viaApi(channelId, apiKey);
  },
};
