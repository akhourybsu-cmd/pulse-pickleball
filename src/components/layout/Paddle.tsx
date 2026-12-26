import { createLucideIcon } from "lucide-react";

// An angled paddle with a short grip, edge guard and ball at the contact point.
export const Paddle = createLucideIcon("Paddle", [
  ["path", { d: "M7.2 13.6C5.7 11.8 5.8 9.4 7.5 7.7l4.2-4.2c1.8-1.8 4.3-1.8 6.1 0l2.7 2.7c1.8 1.8 1.8 4.3 0 6.1l-4.2 4.2c-1.7 1.7-4.1 1.8-5.9.3Z", key: "face" }],
  ["path", { d: "m7.6 14-5.2 5.2a1 1 0 0 0 0 1.4l1 1a1 1 0 0 0 1.4 0l5.2-5.2M9 6.4l8.6 8.6", key: "grip" }],
  ["circle", { cx: "19.5", cy: "20", r: "2", key: "ball" }],
]);
