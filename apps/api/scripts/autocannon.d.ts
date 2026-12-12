/**
 * autocannon ships no type declarations and `@types/autocannon` is not a
 * dependency. Adding a package to the lockfile for a measurement script is a
 * bigger change than this file, so the module is declared untyped here and the
 * script annotates the two fields it reads with its own local interface.
 */
declare module 'autocannon';
