import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CountdownPieTimer } from "@/features/player/countdown-pie-timer";

describe("CountdownPieTimer", () => {
  it("renders a pie slice based on remaining progress", () => {
    render(<CountdownPieTimer progress={0.5} />);

    expect(screen.getByRole("timer", { name: /viewing time remaining/i })).toHaveStyle({
      background: "conic-gradient(#ef4444 0deg 180deg, #ffffff 180deg 360deg)"
    });
  });

  it("flashes when expired", () => {
    render(<CountdownPieTimer expired progress={0} />);

    expect(screen.getByRole("timer", { name: /viewing time remaining/i })).toHaveClass(
      "countdown-timer-expired"
    );
  });
});
