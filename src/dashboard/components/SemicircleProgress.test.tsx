import { describe, test, expect, vi } from "vite-plus/test";
import { render, screen } from "@testing-library/react";
import { SemicircleProgress } from "./SemicircleProgress";

vi.setConfig({ testTimeout: 5000 });

describe("SemicircleProgress", () => {
  test("renders an SVG element", () => {
    const { container } = render(<SemicircleProgress percent={50} />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
  });

  test("displays the percentage text", () => {
    render(<SemicircleProgress percent={75} />);
    expect(screen.getByText("75%")).toBeInstanceOf(Element);
  });

  test("rounds the percentage to nearest integer", () => {
    render(<SemicircleProgress percent={66.6} />);
    expect(screen.getByText("67%")).toBeInstanceOf(Element);
  });

  test("uses orange color when percent < 80", () => {
    const { container } = render(<SemicircleProgress percent={50} />);
    const [, progressPath] = container.querySelectorAll("path");
    expect(progressPath?.getAttribute("stroke")).toBe("#ea580c");
  });

  test("uses blue color when percent >= 80 and < 100", () => {
    const { container } = render(<SemicircleProgress percent={85} />);
    const [, progressPath] = container.querySelectorAll("path");
    expect(progressPath?.getAttribute("stroke")).toBe("#2563eb");
  });

  test("uses green color when percent >= 100", () => {
    const { container } = render(<SemicircleProgress percent={110} />);
    const [, progressPath] = container.querySelectorAll("path");
    expect(progressPath?.getAttribute("stroke")).toBe("#16a34a");
  });

  test("renders with default size of 80", () => {
    const { container } = render(<SemicircleProgress percent={50} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("width")).toBe("80");
  });

  test("renders with custom size", () => {
    const { container } = render(<SemicircleProgress percent={50} size={120} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("width")).toBe("120");
  });

  test("caps the arc at full when percent exceeds 100 (strokeDashoffset never negative)", () => {
    const { container } = render(<SemicircleProgress percent={150} />);
    const [, progressPath] = container.querySelectorAll("path");
    const offset = Number(progressPath?.getAttribute("stroke-dashoffset"));
    expect(offset).toBeGreaterThanOrEqual(0);
  });

  test("still displays the raw percentage text above 100", () => {
    render(<SemicircleProgress percent={150} />);
    expect(screen.getByText("150%")).toBeInstanceOf(Element);
  });
});
