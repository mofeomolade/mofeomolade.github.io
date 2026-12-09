// Tracks Omnitrix session state across in-app route transitions.
// Resets on full page loads/refreshes; persists when navigating between home and project pages.
export const bootState = {
  done: false,
  lastProjectId: null,
};
