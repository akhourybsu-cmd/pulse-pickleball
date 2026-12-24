import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { useChatComposerSize, useChatViewport } from '@/hooks/useChatViewport';

afterEach(() => { vi.unstubAllGlobals(); });

it('follows the real bottom after the browser has already adjusted for a smaller composer', () => {
  const log = {
    scrollHeight: 1000, clientHeight: 350, scrollTop: 650,
    querySelector: () => ({}),
  };
  const viewport = { current: log as unknown as HTMLDivElement };
  let resize!: () => void;
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(observer: () => void) { resize = observer; }
    observe() {}
    disconnect = disconnect;
  });
  function Harness({ following }: { following: boolean }) {
    useChatViewport(viewport, true, following);
    return null;
  }

  let view!: ReactTestRenderer;
  act(() => { view = create(<Harness following />); });
  // Simulate browser clamping before the resize callback.
  log.clientHeight = 450;
  log.scrollTop = 550;
  resize();
  expect(log.scrollTop).toBe(550);
  log.scrollHeight += 120;
  resize();
  expect(log.scrollTop).toBe(670);

  act(() => view.update(<Harness following={false} />));
  log.scrollTop = 100;
  log.scrollHeight += 90;
  resize();
  expect(log.scrollTop).toBe(100);
  log.clientHeight -= 80;
  resize();
  expect(log.scrollTop).toBe(180);
  act(() => view.unmount());
  expect(disconnect).toHaveBeenCalledOnce();
});

it('reserves the previous draft height while measuring and caps long drafts', () => {
  const row = { style: { minHeight: '' } };
  const input = {
    parentElement: row,
    style: { height: '70px', overflowY: '' },
    get scrollHeight() {
      expect(row.style.minHeight).toBe('70px');
      expect(input.style.height).toBe('auto');
      return 180;
    },
  };
  function Composer() {
    useChatComposerSize({ current: input as unknown as HTMLTextAreaElement }, 'draft', 120);
    return null;
  }
  let view!: ReactTestRenderer;
  act(() => { view = create(<Composer />); });
  expect(input.style).toEqual({ height: '120px', overflowY: 'auto' });
  expect(row.style.minHeight).toBe('');
  act(() => view.unmount());
});
