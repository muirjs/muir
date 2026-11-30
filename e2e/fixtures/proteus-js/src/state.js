const state = {};

export function track(id) {
  state.latest = label(id);
  state.ready = true;
  state.retries = 1;
  process.env.MUIR_E2E_LATEST = label(id);
}

export function snapshot() {
  return { ...state };
}

function label(id) {
  return `#${id}`;
}
