// Browsers may offer installation on the first visit, long before Profile
// mounts. Hold that single-use event in memory until the player asks for it.
interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
type State = InstallEvent | 'installed' | null;
let state: State = null;
const listeners = new Set<() => void>();
function update(next: State) {
  state = next;
  listeners.forEach(notify => notify());
}
export function subscribeInstallation(notify: () => void) {
  listeners.add(notify);
  return () => { listeners.delete(notify); };
}
export function installationState() { return state; }

export function listenForInstallation() {
  const available = (event: Event) => {
    event.preventDefault();
    update(event as InstallEvent);
  };
  const done = () => update('installed');
  window.addEventListener('beforeinstallprompt', available);
  window.addEventListener('appinstalled', done);
  return () => {
    window.removeEventListener('beforeinstallprompt', available);
    window.removeEventListener('appinstalled', done);
  };
}

export async function requestInstallation() {
  const offer = state;
  if (offer === 'installed') return;
  if (!offer) return 'instructions';
  update(null);
  try {
    await offer.prompt();
    if ((await offer.userChoice).outcome === 'accepted') update('installed');
  } catch { return 'instructions'; }
}
