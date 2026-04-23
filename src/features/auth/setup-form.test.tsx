import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SetupForm } from "@/features/auth/setup-form";

describe("SetupForm", () => {
  it("keeps typed values in the controlled inputs", async () => {
    const user = userEvent.setup();

    render(<SetupForm onLogin={vi.fn()} onSuccess={vi.fn()} />);

    const emailInput = screen.getByLabelText(/email/i);
    const passwordInput = screen.getByLabelText(/^password$/i);

    await user.type(emailInput, "parent@example.com");
    await user.type(passwordInput, "correcthorseb");

    expect(emailInput).toHaveValue("parent@example.com");
    expect(passwordInput).toHaveValue("correcthorseb");
  });

  it("marks the signup password as a new password field", () => {
    render(<SetupForm onLogin={vi.fn()} onSuccess={vi.fn()} />);

    expect(screen.getByLabelText(/^password$/i)).toHaveAttribute(
      "autocomplete",
      "section-zoetube-signup new-password"
    );
  });
});
