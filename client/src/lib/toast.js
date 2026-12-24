let listener = null;
export function toast(msg) { if (listener) listener(msg); }
export function onToast(fn) { listener = fn; return () => { if (listener === fn) listener = null; }; }
