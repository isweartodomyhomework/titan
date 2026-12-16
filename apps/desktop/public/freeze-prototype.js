// Hardening for the launcher's own page, before any other script: nothing can
// add to or change what every object inherits. Tauri's `freezePrototype`
// setting would also do this to titan.tf pages shown in the window
// (`src-tauri/src/site_view.rs`), whose libraries may not expect it.
Object.freeze(Object.prototype);
