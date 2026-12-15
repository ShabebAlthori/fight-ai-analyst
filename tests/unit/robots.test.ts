import { describe, expect, it } from 'vitest';
import { isAllowed, parseRobots, policyAllows, productToken } from '@/lib/providers/robots';
import { ProviderError, redactUrl } from '@/lib/providers/http';

const UA = 'UFCHub/1.0';

describe('robots.txt', () => {
  const youtube = parseRobots(`# robots.txt file for YouTube
User-agent: Mediapartners-Google*
Disallow:

User-agent: *
Disallow: /api/
Disallow: /feeds/videos.xml
Disallow: /results
`);
  const wikipedia = parseRobots(`User-agent: SemrushBot
Crawl-delay: 5

User-agent: *
Allow: /w/api.php?action=mobileview&
Allow: /api/rest_v1/?doc
Disallow: /w/
Disallow: /api/
Disallow: /wiki/Special:
`);

  it('blocks the YouTube RSS feed for generic agents', () => {
    expect(isAllowed(youtube, '/feeds/videos.xml?channel_id=UCvgfXK4nTYKudb0rFR6noLA', UA)).toBe(false);
    expect(isAllowed(youtube, '/watch?v=abc', UA)).toBe(true);
  });

  it('allows Wikipedia article pages but not the APIs', () => {
    expect(isAllowed(wikipedia, '/wiki/UFC_rankings', UA)).toBe(true);
    expect(isAllowed(wikipedia, '/api/rest_v1/page/html/UFC_rankings', UA)).toBe(false);
    expect(isAllowed(wikipedia, '/api/rest_v1/?doc', UA)).toBe(true);
    expect(isAllowed(wikipedia, '/w/api.php?action=parse', UA)).toBe(false);
    expect(isAllowed(wikipedia, '/w/api.php?action=mobileview&page=x', UA)).toBe(true);
  });

  it('uses the most specific group and the longest matching rule', () => {
    const g = parseRobots(`User-agent: *
Disallow: /

User-agent: ufchub
User-agent: otherbot
Disallow: /private
Allow: /private/public
Disallow: /*.json$
`);
    expect(isAllowed(g, '/events', UA)).toBe(true);
    expect(isAllowed(g, '/private/x', UA)).toBe(false);
    expect(isAllowed(g, '/private/public/x', UA)).toBe(true);
    expect(isAllowed(g, '/data/file.json', UA)).toBe(false);
    expect(isAllowed(g, '/data/file.json?x=1', UA)).toBe(true);
    expect(isAllowed(g, '/events', 'SomeoneElse/2.0')).toBe(false);
    expect(isAllowed(g, '/robots.txt', 'SomeoneElse/2.0')).toBe(true);
  });

  it('prefers allow on equal-length conflicts and ignores empty disallow', () => {
    const g = parseRobots(`User-agent: *
Disallow: /a
Allow: /a
Disallow:
`);
    expect(isAllowed(g, '/a/b', UA)).toBe(true);
  });

  it('handles missing and unreachable robots.txt per RFC 9309', () => {
    const url = new URL('https://example.com/anything');
    expect(policyAllows({ kind: 'allow-all' }, url, UA)).toBe(true);
    expect(policyAllows({ kind: 'disallow-all' }, url, UA)).toBe(false);
  });

  it('derives the product token', () => {
    expect(productToken('UFCHub/1.0')).toBe('ufchub');
  });
});

describe('credential redaction', () => {
  it('removes keys and tokens from URLs and error messages', () => {
    expect(redactUrl('https://www.googleapis.com/youtube/v3/videos?id=1&key=SECRET')).toBe('https://www.googleapis.com/youtube/v3/videos?id=1&key=[redacted]');
    const e = new ProviderError('HTTP 403 for https://x.test/a?api_key=SECRET&b=1', 403, 'https://x.test/a?access_token=SECRET');
    expect(e.message).not.toContain('SECRET');
    expect(e.url).not.toContain('SECRET');
  });
});
