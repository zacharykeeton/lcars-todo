// Runs the app's logic class in Node with no browser, so tests and tools/todo.mjs use the very code the page runs
// (the day list with its recurring tasks, placement, done/undone rules) instead of a second copy of it.
//
//   const { logic, saved } = await headless({ data, autoCfg, calendar });
//   logic.toggleTask(id);        // any method of the class
//   saved()                      // { data, autoCfg } as the page would have sent to the server, or null if nothing changed
//
// Only state-level methods make sense here: nothing is rendered, and componentDidMount is not run.
const noop = () => {};
// The few browser globals the class touches while it is constructed.
globalThis.window ??= { innerWidth: 1280, innerHeight: 800, scrollY: 0, addEventListener: noop, removeEventListener: noop,
  React: { createRef: () => ({ current: null }), createElement: () => null, isValidElement: () => false, Fragment: 'fragment', Component: class {} }, ReactDOM: {} };
globalThis.localStorage ??= { getItem: () => null, setItem: noop, removeItem: noop };

const { store } = await import('../app/store.js');
const { Component } = await import('../app/logic.js');
const { settings } = await import('../app/settings.js');

export async function headless(doc = {}, props = {}) {
  let out = null;
  const cur = { data: doc.data ?? null, autoCfg: doc.autoCfg ?? {} };
  store.use(doc);
  // Saves are caught here instead of being sent; the caller decides what to do with them.
  store.save = data => { cur.data = data; out = { ...cur }; };
  store.saveAuto = autoCfg => { cur.autoCfg = autoCfg; out = { ...cur }; };
  const logic = new Component({ ...settings, ...props });
  // Stands in for the React host: state changes apply at once and "after render" callbacks run straight away.
  logic.__host = { setLogicState(update, cb) { const prev = logic.state; logic.state = { ...prev, ...(typeof update === 'function' ? update(prev) : update) }; cb?.(); }, forceUpdate: noop };
  return { logic, saved: () => out };
}
