// Tracks whether the Omnitrix startup-to-hologram sequence has already played in this page load.
// Replays on fresh page loads/refreshes, stays skipped when returning home from a project.
export const bootState = { done: false };
