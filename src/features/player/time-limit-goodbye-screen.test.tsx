import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { TimeLimitGoodbyeScreen } from "@/features/player/time-limit-goodbye-screen";

describe("TimeLimitGoodbyeScreen", () => {
  it("only exposes the exit action", async () => {
    const user = userEvent.setup();
    const onExit = vi.fn();

    render(<TimeLimitGoodbyeScreen onExit={onExit} />);

    expect(screen.getByText("Bye for now!")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /exit child mode/i }));

    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
