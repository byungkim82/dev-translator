// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = url.startsWith("/api/settings")
        ? {
            settings: { default_model: "gemini-flash-lite", default_style: "casual-work", auto_copy: 0 },
            stats: { total: 0, thisWeek: 0, uncategorized: 0, favorites: 0 },
          }
        : { translations: [], entries: [], total: 0, page: 1, limit: 20, hasMore: false };
      return { ok: true, json: async () => body } as unknown as Response;
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const PAGES = [
  ["/", "번역", "번역하기"],
  ["/history", "히스토리", /번역 히스토리/],
  ["/reading-history", "읽기 기록", "읽기 기록이 없습니다."],
  ["/settings", "설정", "기본 설정"],
] as const;

const isActive = (tab: string) => screen.getByRole("link", { name: tab }).className.includes("bg-gradient-primary");

describe("App routing", () => {
  it.each(PAGES)("opens %s directly with its tab active", async (path, tab, content) => {
    window.history.replaceState(null, "", path);
    render(<App />);
    expect(await screen.findByText(content)).toBeTruthy();
    expect(PAGES.filter(([, name]) => isActive(name)).map(([, name]) => name)).toEqual([tab]);
  });

  it("switches page, URL and active tab on click", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("link", { name: "히스토리" }));
    expect(await screen.findByText(/번역 히스토리/)).toBeTruthy();
    expect(screen.queryByText("번역하기")).toBeNull();
    expect(window.location.pathname).toBe("/history");
    expect(isActive("히스토리")).toBe(true);
    expect(isActive("번역")).toBe(false);
  });

  it("shows a message for an unknown address", () => {
    window.history.replaceState(null, "", "/nope");
    render(<App />);
    expect(screen.getByText("페이지를 찾을 수 없습니다.")).toBeTruthy();
  });
});
