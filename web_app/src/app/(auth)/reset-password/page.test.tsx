import { render, screen } from "@testing-library/react";
import ResetPasswordPage from "./page";

jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock("@/contexts/language-context", () => ({
  useLanguage: () => ({
    t: (key: string) => key,
    language: "en",
    isRTL: false,
  }),
}));

jest.mock("@/components/localized-link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}));

jest.mock("@/components/auth/auth-page-frame", () => ({
  AuthPageFrame: ({
    title,
    subtitle,
    children,
  }: {
    title?: string;
    subtitle?: string;
    children: React.ReactNode;
  }) => (
    <div>
      <h1>{title}</h1>
      {subtitle ? <p data-testid="frame-subtitle">{subtitle}</p> : null}
      {children}
    </div>
  ),
}));

jest.mock("@/components/auth/auth-showcase-panel", () => ({
  AuthShowcasePanel: () => null,
}));

jest.mock("@/lib/api", () => ({
  apiClient: { post: jest.fn() },
}));

describe("reset password page without a token", () => {
  it("uses a short title and shows the invalid-link sentence once", () => {
    render(<ResetPasswordPage />);

    expect(
      screen.getByRole("heading", { name: "auth.reset_password_invalid_title" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("auth.reset_password_invalid_token")).toHaveLength(1);
  });
});
