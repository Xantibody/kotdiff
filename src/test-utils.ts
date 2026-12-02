export function defined<T>(x: T | null | undefined): T {
  if (x === undefined || x === null) {
    throw new Error("expected defined value");
  }
  return x;
}
