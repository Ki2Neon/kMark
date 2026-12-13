// CodeMirror ignores already-canceled events. Let editor, table and preview
// handlers receive the event before canceling the browser's default action.
window.addEventListener("contextmenu", event => event.preventDefault());
