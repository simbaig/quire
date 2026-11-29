// Shared app handle + action registry (filled in by app.js / views).
export const app = {
  refresh: () => {},
  go: (h) => { location.hash = h; },
  route: { path: '', query: {} },
  installPrompt: null,
};
export const ACTIONS = {};
export const defineActions = (o) => Object.assign(ACTIONS, o);
