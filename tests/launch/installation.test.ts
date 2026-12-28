import { afterEach, expect, it, vi } from 'vitest';
import { installationState, listenForInstallation, requestInstallation, subscribeInstallation } from '@/lib/appInstallation';

afterEach(() => { vi.unstubAllGlobals(); });

it('defers an early browser offer until the player taps install and consumes it only once', async () => {
  const events = new EventTarget();
  vi.stubGlobal('window', events);
  const stop = listenForInstallation();
  const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(), userChoice: Promise.resolve({ outcome: 'dismissed' }),
  });
  events.dispatchEvent(offer);
  expect(offer.defaultPrevented).toBe(true);
  expect(offer.prompt).not.toHaveBeenCalled();
  expect(installationState()).toBe(offer);
  const notify = vi.fn();
  const unsubscribe = subscribeInstallation(notify);
  await requestInstallation();
  expect(offer.prompt).toHaveBeenCalledOnce();
  expect(notify).toHaveBeenCalledOnce();
  expect(await requestInstallation()).toBe('instructions');
  unsubscribe();
  events.dispatchEvent(new Event('appinstalled'));
  expect(installationState()).toBe('installed');
  expect(notify).toHaveBeenCalledOnce();
  stop();
  events.dispatchEvent(offer);
  expect(installationState()).toBe('installed');
});
