import * as matchers from "@testing-library/jest-dom/matchers";
import { expect } from "vite-plus/test";

// AIDEV-NOTE: @testing-library/jest-dom/vitest imports "vitest", which Vite+ only re-exports
// through vite-plus/test, so the matchers are registered here (types in test-matchers.d.ts).
// The namespace import is the whole matcher set expect.extend expects.
expect.extend(matchers);
