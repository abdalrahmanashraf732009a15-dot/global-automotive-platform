// An empty stand-in for the `server-only` marker, used by the Node test runner only.
//
// The marker's whole job is to fail a client bundle that imports a server module. The Node
// test runner is not a client bundle: it has no client/server split, so the marker would
// fail every test that imports a server module through the app's own graph. This stub is
// resolved only where the test tsconfig below is in force, and the app keeps the real
// marker.
module.exports = {};
