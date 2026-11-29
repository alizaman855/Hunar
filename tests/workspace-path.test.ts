import { describe, expect, it } from "vitest";
import { switchWorkspacePath } from "@/lib/workspace";

describe("switchWorkspacePath", () => {
  it("keeps the section when switching between workspaces", () => {
    expect(switchWorkspacePath("/thehunar-pk/leads", "hunarinstruments")).toBe("/hunarinstruments/leads");
  });

  it("keeps static sub-routes but drops record ids", () => {
    expect(switchWorkspacePath("/thehunar-pk/leads/board", "x")).toBe("/x/leads/board");
    expect(switchWorkspacePath("/thehunar-pk/leads/clx123", "x")).toBe("/x/leads");
    expect(switchWorkspacePath("/thehunar-pk/outreach/sequences/clx9", "x")).toBe("/x/outreach/sequences");
  });

  it("sends workspace-only sections to the dashboard in the All view", () => {
    expect(switchWorkspacePath("/thehunar-pk/leads", "all")).toBe("/all/dashboard");
    expect(switchWorkspacePath("/thehunar-pk/suppliers", "all")).toBe("/all/suppliers");
    expect(switchWorkspacePath("/thehunar-pk/outreach/emails", "all")).toBe("/all/outreach/emails");
    expect(switchWorkspacePath("/thehunar-pk/outreach/templates", "all")).toBe("/all/dashboard");
  });

  it("defaults to the dashboard", () => {
    expect(switchWorkspacePath("/", "x")).toBe("/x/dashboard");
  });
});
