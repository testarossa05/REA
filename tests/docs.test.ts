// 문서의 숫자가 코드와 같은지 확인한다. 어긋나면 `npm run docs`로 다시 쓴다.
import { expect, it } from 'vitest';
import { SOURCES } from '../src/content/wiki/sources';
import { refDoc } from '../tools/refdoc';

it('docs/REFERENCE_DATA.md가 코드의 값과 같다', async () => {
  const doc = refDoc();
  for (const s of SOURCES) expect(doc).toContain(s.url);
  expect(doc).not.toMatch(/undefined|NaN/);
  await expect(doc).toMatchFileSnapshot('../docs/REFERENCE_DATA.md');
});
