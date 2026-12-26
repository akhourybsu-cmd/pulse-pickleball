/** Keep the native shell's gesture handling separate from browser zoom. */
export function preventPinchZoom(): void {
  const block = (e: Event) => e.preventDefault();

  // Safari (desktop + iOS) pinch.
  document.addEventListener("gesturestart", block, { passive: false });
  document.addEventListener("gesturechange", block, { passive: false });
  document.addEventListener("gestureend", block, { passive: false });

  // Chromium/desktop trackpad pinch + Ctrl/⌘ + scroll arrive as a wheel
  // event with ctrlKey set. Only intercept that case so normal scrolling
  // (and horizontal scroll) is untouched.
  document.addEventListener(
    "wheel",
    (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    },
    { passive: false },
  );
}
