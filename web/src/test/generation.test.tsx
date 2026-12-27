import { fireEvent, render, screen, act, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { InstallModal } from "@/components/InstallModal";
import { prepareBatch, complete } from "../../../cron-server/src/jobs/questions/generation";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it("opens on the home page, switches instructions and remembers dismissal", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("iPhone");
  const view = render(<InstallModal active={false} />);
  expect(screen.queryByRole("dialog")).toBeNull();
  view.rerender(<InstallModal />);
  expect(screen.getByText(/Safari on your iPhone/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Android" }));
  expect(screen.getByText(/Chrome on your Android/)).toBeInTheDocument();
  fireEvent.click(screen.getByText("Maybe later"));
  view.unmount();
  render(<InstallModal />);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("uses the deferred prompt and hides after acceptance", async () => {
  render(<InstallModal />);
  const prompt = vi.fn();
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome: "accepted" }),
  });
  act(() => {
    window.dispatchEvent(event);
  });
  expect(event.defaultPrevented).toBe(true);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Install Callit" }));
  });
  expect(prompt).toHaveBeenCalledOnce();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("validates model output and preserves the answer through shuffling", async () => {
  const market = {
    topic: "science",
    question: "Will it rain tomorrow?",
    options: ["Yes", "No"],
    closesAt: "2030-01-01T00:00:00Z",
  };
  const quiz = {
    question: "Which is a planet?",
    options: ["Mars", "Moon", "Sun", "Io"],
    correctIndex: 0,
    difficulty: "easy",
  };
  const batch = { markets: [market], questions: [quiz] };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json({ choices: [{ message: { content: JSON.stringify(batch) } }] }),
      ),
  );
  try {
    const result = prepareBatch(await complete("test", "fake", "model"), "science", 0);
    const row = result.calls[0]!;
    expect(row.options[row.correct_index]).toBe("Mars");
    expect(result.upcoming).toHaveLength(1);
    expect(() => prepareBatch(batch, "science", Date.parse(market.closesAt))).toThrow();
    expect(() =>
      prepareBatch({ ...batch, questions: [{ ...quiz, correctIndex: 4 }] }, "science", 0),
    ).toThrow();
  } finally {
    vi.unstubAllGlobals();
  }
});
