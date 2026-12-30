import { captureAuthArrival } from "./lib/authArrival";
import { isSkillAssessmentEnabled } from "./lib/skill/featureFlag";
import "./index.css";
import { validateBackend } from "./lib/backendPolicy.mjs";
import { venueHostDestination } from "./lib/communityAccess";
import { recoverStaleAsset } from "./lib/assetRecovery";

// Validate before importing any module that starts an auth/data client. A bad
// build shows a recovery screen instead of sending a session to another project.
function showStartupRecovery() {
  const root = document.getElementById("root")!;
  root.replaceChildren();
  const panel = document.createElement("main");
  panel.className =
    "min-h-screen flex flex-col items-center justify-center gap-5 px-6 text-center bg-background text-foreground";
  const logo = document.createElement("img");
  logo.src = "/pulse-icon-192.png?v=2";
  logo.className = "rounded-2xl";
  logo.alt = "PULSE";
  logo.width = 80;
  logo.height = 80;
  const heading = document.createElement("h1");
  heading.className = "text-2xl font-bold";
  heading.textContent = "PULSE needs to refresh";
  const message = document.createElement("p");
  message.className = "max-w-sm text-muted-foreground";
  message.textContent =
    "Reload to get the latest version. If you installed PULSE from an app store, check for an update there.";
  const reload = document.createElement("button");
  reload.className =
    "rounded-xl bg-primary px-6 py-3 font-semibold text-primary-foreground";
  reload.textContent = "Reload PULSE";
  reload.onclick = () => window.location.reload();
  const support = document.createElement("a");
  support.href = "mailto:support@pulsepb.com";
  support.textContent = "Contact PULSE support";
  panel.append(logo, heading, message, reload, support);
  root.append(panel);
}

try {
  validateBackend(
    import.meta.env,
    import.meta.env.MODE,
    window.location.hostname,
  );
  const venueDestination = venueHostDestination(new URL(window.location.href));
  if (venueDestination) window.location.replace(venueDestination);
  else if (/^\/courtside-v4\/?$/.test(window.location.pathname)) {
    // Standalone, account-free entry. Remove the one-use fragment before any
    // authentication, navigation recovery, analytics or app bootstrap can run.
    const ticket = window.location.hash.slice(1);
    window.history.replaceState(null, "", window.location.pathname);
    document.title = "Courtside · PULSE V4";
    void import("./pilotEntry")
      .then(({ mountField }) => mountField(ticket))
      .catch(showStartupRecovery);
  } else {
    captureAuthArrival(new URL(window.location.href), path => window.history.replaceState(window.history.state, "", path));
    if (window.location.pathname === "/" && window.matchMedia?.("(max-width: 650px)").matches) {
      const photo = document.createElement("link");
      photo.rel = "preload";
      photo.as = "image";
      photo.href = "/images/marketing/pickleball-court-mobile.jpg";
      document.head.append(photo);
    }
    // Resolve the selected public route alongside bootstrap. Vite starts its
    // stylesheet and static dependencies now, instead of after React mounts.
    // The normal lazy route still owns rendering and error recovery.
    const path = window.location.pathname;
    if (path === "/") void import("./pages/Index").catch(() => undefined);
    if ((path === "/skill-assessment" || path === "/skill-assessment/") && isSkillAssessmentEnabled()) {
      void import("./pages/GuestSkillAssessment").catch(() => undefined);
    }
    void import("./bootstrap").catch(async (error) => {
      if (!(await recoverStaleAsset(error))) showStartupRecovery();
    });
  }
} catch {
  showStartupRecovery();
}
