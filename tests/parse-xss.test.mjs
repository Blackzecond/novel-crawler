import test from 'node:test';
import assert from 'node:assert/strict';
import { processNovelContent } from '../lib/parseNovelContent.mjs';
import { restoreCachedReaderContent, sanitizeReaderHtml } from '../lib/readerIntegrity.mjs';

test('parsed chapter HTML escapes tags so they cannot render as live markup', () => {
  const rawHtml = `
    <div>
      <p>บทที่ 1 เขาพูดว่า "สวัสดี" & จากไป</p>
      <p>&lt;img src=x onerror=alert(1)&gt;</p>
      <p>&lt;script&gt;alert(1)&lt;/script&gt;</p>
      <p>ข้อความไทยยังอ่านได้ตามปกติ</p>
    </div>
  `;
  const { formattedHtml, plainText } = processNovelContent(rawHtml);

  assert.match(plainText, /<img src=x onerror=alert\(1\)>/);
  assert.match(plainText, /<script>alert\(1\)<\/script>/);
  assert.match(plainText, /ข้อความไทยยังอ่านได้ตามปกติ/);
  assert.equal(formattedHtml.includes('<img'), false);
  assert.equal(formattedHtml.includes('<script'), false);
  assert.match(formattedHtml, /<p>&lt;img src=x onerror=alert\(1\)&gt;<\/p>/);
  assert.match(formattedHtml, /<p>&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/p>/);
  assert.match(formattedHtml, /<p>บทที่ 1 เขาพูดว่า &quot;สวัสดี&quot; &amp; จากไป<\/p>/);
  assert.match(formattedHtml, /<p>ข้อความไทยยังอ่านได้ตามปกติ<\/p>/);
});

test('list-item chapter text is escaped the same way as paragraphs', () => {
  const { formattedHtml, plainText } = processNovelContent('<ul><li>&lt;script&gt;alert(1)&lt;/script&gt;</li><li>รายการปกติ</li></ul>');
  assert.equal(plainText, '<script>alert(1)</script>\n\nรายการปกติ');
  assert.equal(formattedHtml, '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p><p>รายการปกติ</p>');
});

test('sanitizeReaderHtml does not double-escape parsed chapter entities', () => {
  const formattedHtml = processNovelContent('<p>เขาพูดว่า "สวัสดี" &amp; \'ลาก่อน\' &lt;img src=x onerror=alert(1)&gt;</p>').formattedHtml;
  const sanitized = sanitizeReaderHtml(formattedHtml);

  assert.equal(formattedHtml, '<p>เขาพูดว่า &quot;สวัสดี&quot; &amp; &#39;ลาก่อน&#39; &lt;img src=x onerror=alert(1)&gt;</p>');
  assert.equal(sanitized, formattedHtml);
  assert.equal(sanitized.includes('&amp;quot;'), false);
  assert.equal(sanitized.includes('&amp;amp;'), false);
  assert.equal(sanitized.includes('&amp;lt;'), false);
  assert.equal(sanitized.includes('&amp;#39;'), false);
  assert.equal(sanitized.includes('<img'), false);
  assert.match(sanitized, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.equal(sanitizeReaderHtml('<p><img src=x onerror=alert(1)></p><p><script>alert(1)</script></p>').includes('<img'), false);
  assert.equal(sanitizeReaderHtml('<p><script>alert(1)</script></p>').includes('<script'), false);
});

test('cached reader HTML sanitizes previously stored tags before rendering', () => {
  const restored = restoreCachedReaderContent(
    '<p>safe</p><p><img src=x onerror=alert(1)></p><p><script>alert(1)</script></p>',
    'safe\n\n<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>',
  );
  assert.equal(restored.includes('<img'), false);
  assert.equal(restored.includes('<script'), false);
  assert.match(restored, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(restored, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(sanitizeReaderHtml('<p class="x">หนึ่ง</p><br><p>สอง</p>'), '<p>หนึ่ง</p><br><p>สอง</p>');
});
