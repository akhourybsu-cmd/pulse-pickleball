import { useLayoutEffect, useRef, type RefObject } from 'react';
import { viewportResizeAnchoredScrollTop } from '@/lib/chat/scroll';

/**
 * Follow a resizing keyboard, composer, or late-loading attachment. The browser
 * can already have clamped scrollTop by the time ResizeObserver runs. At the
 * end of the thread use the actual new bottom, never subtract the height twice.
 * While reading history, preserve the content just above the composer.
 */
export function useChatViewport(
  viewport: RefObject<HTMLDivElement>, active: boolean, atBottom: boolean,
) {
  const following = useRef(atBottom);
  useLayoutEffect(() => { following.current = atBottom; }, [atBottom]);

  useLayoutEffect(() => {
    const el = viewport.current;
    if (!active || !el || typeof ResizeObserver === 'undefined') return;
    let height = el.clientHeight;
    const observer = new ResizeObserver(() => {
      const next = el.clientHeight;
      if (!next) return;
      if (following.current) {
        el.scrollTop = Math.max(0, el.scrollHeight - next);
      } else if (next !== height) {
        el.scrollTop = viewportResizeAnchoredScrollTop(el.scrollTop, height, next, el.scrollHeight);
      }
      height = next;
    });
    observer.observe(el);
    const thread = el.querySelector('.pulse-thread');
    if (thread) observer.observe(thread);
    return () => observer.disconnect();
  }, [active, viewport]);
}

/** Keep the previous field height reserved during the measuring pass. Without
 * it, shrinking to one row for a layout read scrolls the log up on every key. */
export function useChatComposerSize(field: RefObject<HTMLTextAreaElement>, value: string, limit = 128) {
  useLayoutEffect(() => {
    const input = field.current;
    const row = input?.parentElement;
    if (!input || !row) return;
    const previous = row.style.minHeight;
    row.style.minHeight = input.style.height;
    input.style.height = 'auto';
    const height = input.scrollHeight + 2; // include the one-pixel borders
    input.style.height = Math.min(height, limit) + 'px';
    input.style.overflowY = height > limit ? 'auto' : 'hidden';
    row.style.minHeight = previous;
  }, [field, value, limit]);
}
