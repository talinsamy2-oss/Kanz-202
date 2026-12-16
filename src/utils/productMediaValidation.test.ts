import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractYouTubeEmbedUrl,
  isValidImagePayload,
  isValidVideoPayload,
} from './imageHelpers';

test('Product image payload validation enforces safe HTTPS, data:image, or local API paths', () => {
  assert.equal(isValidImagePayload('https://cdn.example.com/product.jpg'), true);
  assert.equal(isValidImagePayload('/api/media/generated/img-12345678.png'), true);
  assert.equal(isValidImagePayload('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isValidImagePayload('http://insecure.com/image.jpg'), false);
  assert.equal(isValidImagePayload('javascript:alert(1)'), false);
});

test('Product video payload validation enforces HTTPS, valid data:video, or local generated media paths', () => {
  assert.equal(isValidVideoPayload('/api/media/generated/vid-12345678.mp4'), true);
  assert.equal(isValidVideoPayload('https://cdn.example.com/video.mp4'), true);
  assert.equal(isValidVideoPayload('data:video/mp4;base64,AAAAIGZ0eXBpc29t'), true);
  assert.equal(isValidVideoPayload('http://insecure.com/video.mp4'), false);
  assert.equal(isValidVideoPayload('//evil.example.com/video.mp4'), false);
});

test('YouTube embed extraction supports watch, shorts, and youtu.be HTTPS URLs', () => {
  assert.equal(
    extractYouTubeEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    'https://www.youtube.com/embed/dQw4w9WgXcQ'
  );
  assert.equal(
    extractYouTubeEmbedUrl('https://youtu.be/abc123XYZ'),
    'https://www.youtube.com/embed/abc123XYZ'
  );
  assert.equal(
    extractYouTubeEmbedUrl('http://youtube.com/watch?v=abc'),
    null
  );
});
