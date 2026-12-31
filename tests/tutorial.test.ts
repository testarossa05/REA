import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stepsOf } from '../src/content/tutorial';
import { WIKI_BY } from '../src/content/wiki';
import { SCENARIOS } from '../src/sim/scenarios';

const bar = readFileSync(new URL('../src/ui/app.tsx', import.meta.url), 'utf8');

describe('안내', () => {
  for (const sc of SCENARIOS) {
    const guided = sc.make().s.tut === 0;
    it(`${sc.name}: 안내가 ${guided ? '있고 단계가 온전하다' : '없다'}`, () => {
      const steps = stepsOf(sc.id);
      expect(steps.length > 0).toBe(guided);
      steps.forEach((st, i) => {
        // 할 일이 있으면 끝났는지 판단하는 조건도 있어야 한다
        expect(!!st.todo, st.title).toBe(!!st.done);
        if (st.wiki) expect(WIKI_BY[st.wiki], st.wiki).toBeTruthy();
        if (st.hot) expect(bar.includes(`'${st.hot}'`), st.hot).toBe(true);
        expect(st.text.length, st.title).toBeLessThan(260);
        if (i === steps.length - 1) expect(st.done).toBeUndefined();
      });
      expect(new Set(steps.map((s) => s.title)).size).toBe(steps.length);
    });
  }
});
