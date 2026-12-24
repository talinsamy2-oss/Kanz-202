import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractJsonObjectFromText,
  extractUrlsFromText,
  extractYouTubeVideoId,
  isLikelyDirectImageUrl,
  isSafeExternalHttpUrl,
  isSafeExternalHttpsUrl,
  normalizeImageSearchResults,
  normalizeVideoSearchResults,
  parseBingImageAsyncHtml,
  parseDuckDuckGoImageResults,
  parseOpenverseImageResults,
  parseYouTubeSearchHtml,
} from './mediaSearchHelpers';

test('isSafeExternalHttpUrl blocks unsafe schemes and private hosts', () => {
  assert.equal(isSafeExternalHttpUrl('javascript:alert(1)'), null);
  assert.equal(isSafeExternalHttpUrl('data:image/png;base64,abc'), null);
  assert.equal(isSafeExternalHttpUrl('http://localhost:3000/img.png'), null);
  assert.equal(isSafeExternalHttpUrl('http://127.0.0.1/secret'), null);
  assert.equal(isSafeExternalHttpUrl('http://192.168.1.1/a.jpg'), null);
  assert.equal(isSafeExternalHttpUrl('https://user:pass@example.com/a.jpg'), null);
  assert.equal(
    isSafeExternalHttpUrl('https://images.unsplash.com/photo-123.jpg'),
    'https://images.unsplash.com/photo-123.jpg'
  );
  assert.equal(
    isSafeExternalHttpsUrl('http://example.com/product.jpg'),
    'https://example.com/product.jpg'
  );
});

test('extractYouTubeVideoId validates standard YouTube links and rejects invalid IDs', () => {
  assert.equal(
    extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    'dQw4w9WgXcQ'
  );
  assert.equal(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://m.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('https://youtube.com/watch?v=short'), null);
  assert.equal(extractYouTubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
});

test('isLikelyDirectImageUrl detects extensions and known CDNs', () => {
  assert.equal(isLikelyDirectImageUrl('https://example.com/honey.webp?w=800'), true);
  assert.equal(isLikelyDirectImageUrl('https://images.unsplash.com/photo-1514432324607'), true);
  assert.equal(isLikelyDirectImageUrl('https://example.com/product-page'), false);
});

test('normalizeImageSearchResults prioritizes direct images and filters search redirects', () => {
  const results = normalizeImageSearchResults(
    [
      { title: 'Google redirect', imageUrl: 'https://www.google.com/url?q=https://example.com/a.jpg' },
      { title: 'Page', imageUrl: 'https://shop.example.com/item' },
      { title: 'Direct', imageUrl: 'https://cdn.shopify.com/s/files/honey.jpg' },
      { title: 'Dup', imageUrl: 'https://cdn.shopify.com/s/files/honey.jpg' },
    ],
    'عسل سدر'
  );
  assert.equal(results.length, 2);
  assert.equal(results[0].isDirectImage, true);
  assert.equal(results[0].domain, 'cdn.shopify.com');
  assert.equal(results[1].isDirectImage, false);
});

test('normalizeVideoSearchResults deduplicates and builds thumbnail/embed URLs with duration', () => {
  const results = normalizeVideoSearchResults(
    [
      {
        title: '<b>مراجعة العسل</b>',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        channel: 'قناة اليمن',
        duration: '3:45',
      },
      { title: 'مكرر', url: 'https://youtu.be/dQw4w9WgXcQ' },
      { title: 'غير صالح', url: 'https://vimeo.com/123456' },
    ],
    'عسل'
  );
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'مراجعة العسل');
  assert.equal(results[0].duration, '3:45');
  assert.equal(results[0].embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');
  assert.equal(results[0].thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
});

test('extractJsonObjectFromText and extractUrlsFromText handle fenced output cleanly', () => {
  const sample = 'نتائج البحث:\n```json\n{"items":[{"title":"بن","url":"https://youtu.be/dQw4w9WgXcQ"}]}\n```';
  const obj = extractJsonObjectFromText(sample);
  assert.ok(obj && Array.isArray(obj.items));
  assert.deepEqual(extractUrlsFromText(sample), ['https://youtu.be/dQw4w9WgXcQ']);
});

test('parseOpenverseImageResults skips SVGs and unsafe hosts and cleans hashtags', () => {
  const payload = {
    results: [
      { title: 'vector', url: 'https://example.com/icon.svg' },
      { title: 'unsafe', url: 'http://127.0.0.1/secret.jpg' },
      {
        title: 'عسل سدر يمني #honey #yemen',
        url: 'https://live.staticflickr.com/1234/honey.jpg',
        foreign_landing_url: 'https://www.flickr.com/photos/demo/1234',
      },
    ],
  };
  const parsed = parseOpenverseImageResults(payload, 'عسل');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].title, 'عسل سدر يمني');
  assert.equal(parsed[0].isDirectImage, true);
  assert.equal(parsed[0].imageUrl, 'https://live.staticflickr.com/1234/honey.jpg');
});

test('parseYouTubeSearchHtml extracts real videoRenderer metadata safely', () => {
  const ytJson = JSON.stringify({
    contents: {
      twoColumnSearchResultsRenderer: {
        primaryContents: {
          sectionListRenderer: {
            contents: [
              {
                itemSectionRenderer: {
                  contents: [
                    {
                      videoRenderer: {
                        videoId: 'FNFmZWXkAdA',
                        title: { runs: [{ text: 'عسل السدر الملكي' }] },
                        ownerText: { runs: [{ text: 'قناة العسل اليمني' }] },
                        lengthText: { simpleText: '7:57' },
                      },
                    },
                    {
                      videoRenderer: {
                        videoId: 'bad_id',
                        title: { runs: [{ text: 'invalid' }] },
                      },
                    },
                  ],
                },
              },
            ],
          },
        },
      },
    },
  });
  const html = `<html><script>var ytInitialData = ${ytJson};</script></html>`;
  const results = parseYouTubeSearchHtml(html, 'عسل');
  assert.equal(results.length, 1);
  assert.equal(results[0].videoId, 'FNFmZWXkAdA');
  assert.equal(results[0].title, 'عسل السدر الملكي');
  assert.equal(results[0].channel, 'قناة العسل اليمني');
  assert.equal(results[0].duration, '7:57');
  assert.equal(results[0].watchUrl, 'https://www.youtube.com/watch?v=FNFmZWXkAdA');
  assert.equal(results[0].embedUrl, 'https://www.youtube.com/embed/FNFmZWXkAdA');
});

test('parseDuckDuckGoImageResults filters SVGs and unsafe hosts while keeping full product URLs', () => {
  const payload = {
    results: [
      {
        title: 'سامسونج جالكسي S24',
        image: 'https://images.samsung.com/sa/smartphones/galaxy-s24/s24.jpg',
        url: 'https://www.samsung.com/sa/smartphones/galaxy-s24/',
      },
      { title: 'svg', image: 'https://example.com/logo.svg' },
      { title: 'local', image: 'http://localhost/private.jpg' },
    ],
  };
  const results = parseDuckDuckGoImageResults(payload, 'سامسونج جالكسي S24');
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'سامسونج جالكسي S24');
  assert.equal(results[0].domain, 'images.samsung.com');
  assert.equal(results[0].isDirectImage, true);
});

test('parseBingImageAsyncHtml decodes metadata JSON and rejects invalid URLs', () => {
  const card = JSON.stringify({
    t: 'عسل سدر دوعني فاخر',
    murl: 'https://alfakhirhoney.com/cdn/shop/files/sidr-duani-fakhir.png?v=1',
    purl: 'https://alfakhirhoney.com/products/sidr-duani',
  })
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;');
  const badCard = JSON.stringify({
    t: 'bad',
    murl: 'javascript:alert(1)',
  }).replace(/"/g, '&quot;');
  const html = `<a class="iusc" m="${card}"></a><a class="iusc" m="${badCard}"></a>`;
  const results = parseBingImageAsyncHtml(html, 'عسل سدر دوعني');
  assert.equal(results.length, 1);
  assert.equal(results[0].title, 'عسل سدر دوعني فاخر');
  assert.equal(
    results[0].imageUrl,
    'https://alfakhirhoney.com/cdn/shop/files/sidr-duani-fakhir.png?v=1'
  );
  assert.equal(results[0].sourceUrl, 'https://alfakhirhoney.com/products/sidr-duani');
});
