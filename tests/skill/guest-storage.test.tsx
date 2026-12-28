import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useGuestSkillAssessment } from '@/hooks/useGuestSkillAssessment';
import { GUEST_ASSESSMENT_KEY, readGuestAssessment, writeGuestAssessment } from '@/lib/skill/guestAssessment';

const data = new Map<string, string>();
let blocked = false;
const storage = {
  getItem: (key: string) => data.get(key) ?? null,
  removeItem: (key: string) => data.delete(key),
  setItem(key: string, value: string) {
    if (blocked) throw new DOMException('Storage full', 'QuotaExceededError');
    data.set(key, value);
  },
};
let view: ReactTestRenderer;
let guest: ReturnType<typeof useGuestSkillAssessment>;
function Assessment() {
  guest = useGuestSkillAssessment();
  return null;
}

beforeEach(async () => {
  data.clear();
  blocked = false;
  vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage: storage }));
  act(() => { view = create(<Assessment />); });
  await act(() => guest.start());
});
afterEach(() => {
  act(() => view.unmount());
  vi.unstubAllGlobals();
});

async function answer() {
  await act(async () => { expect(await guest.answer(guest.nextItemKey!, 'count_7')).toBe(true); });
}

it('keeps all intermediate answers when a readable browser stops accepting writes', async () => {
  await answer();
  const first = readGuestAssessment(storage)!;
  blocked = true;
  await answer();
  await answer();
  expect(guest.durable).toBe(false);
  expect(guest.answeredCount).toBe(3);
  expect(readGuestAssessment(storage)).toEqual(first);
  blocked = false;
  await answer();
  expect(guest.durable).toBe(true);
  expect(guest.answeredCount).toBe(4);
  expect(readGuestAssessment(storage)).toEqual({ ...first, responses: guest.responses });
});

it('recovers a completed report without restoring stale answers or authorizing an abandoned signup', async () => {
  await answer();
  blocked = true;
  for (let i = 0; i < 64 && guest.nextItemKey; i++) await answer();
  expect(guest.canFinalize).toBe(true);
  await act(() => guest.finalize());
  const result = guest.draft;
  expect(result?.completedAt).toBeTruthy();
  act(() => { expect(guest.requestSave()).toBe(false); });
  expect(guest.phase).toBe('result');
  expect(guest.draft).toEqual(result);
  blocked = false;
  act(() => { expect(guest.retryStorage()).toBe(true); });
  expect(readGuestAssessment(storage)).toEqual(result);
  expect(readGuestAssessment(storage)?.saveRequested).toBe(false);
  act(() => { expect(guest.requestSave()).toBe(true); });
  expect(readGuestAssessment(storage)).toEqual({ ...result, saveRequested: true });
});

it('keeps both copies if a different tab edits the same question before storage recovers', async () => {
  await answer();
  const base = readGuestAssessment(storage)!;
  const next = guest.nextItemKey!;
  blocked = true;
  await answer();
  blocked = false;
  const other = { ...base, responses: { ...base.responses, [next]: 'count_5' as const } };
  expect(writeGuestAssessment(storage, other)).toBe(true);
  act(() => { window.dispatchEvent(Object.assign(new Event('storage'), { key: GUEST_ASSESSMENT_KEY })); });
  expect(guest.storageConflict).toBe(true);
  act(() => { expect(guest.retryStorage()).toBe(false); });
  await answer();
  expect(guest.responses[next]).toBe('count_7');
  expect(readGuestAssessment(storage)).toEqual(other);
  guest.clearSaved(base.id);
  expect(readGuestAssessment(storage)).toEqual(other);
});
