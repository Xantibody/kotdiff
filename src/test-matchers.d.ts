import type { TestingLibraryMatchers } from "@testing-library/jest-dom/matchers";

// AIDEV-NOTE: what @testing-library/jest-dom/vitest does, aimed at vite-plus/test because
// "vitest" itself does not resolve from this package under Vite+. jest-dom 6.9 augments the
// one-parameter Assertion of Vitest 3; Vitest 5's extension point is Matchers<R, T>.
declare module "vite-plus/test" {
  interface Matchers<
    R extends void | Promise<void> = void | Promise<void>,
    T = unknown,
  > extends TestingLibraryMatchers<unknown, R> {}
}
