import { describe, expect, it } from "vitest";
import { ROLE_NAMES, STATUS_FA } from "./types";
import type { ControlStatus, RoleId } from "./types";

describe("ROLE_NAMES", () => {
  it("names every role", () => {
    const roles: RoleId[] = ["admin", "supervisor", "engineer", "technician", "viewer"];
    expect(Object.keys(ROLE_NAMES).sort()).toEqual([...roles].sort());
    expect(Object.values(ROLE_NAMES).every(Boolean)).toBe(true);
  });
});

describe("STATUS_FA", () => {
  it("labels every control status plus draft", () => {
    const statuses: Array<ControlStatus | "draft"> = ["draft", "inprogress", "completed", "nok", "cancelled"];
    expect(Object.keys(STATUS_FA).sort()).toEqual([...statuses].sort());
    expect(new Set(Object.values(STATUS_FA)).size).toBe(statuses.length);
  });
});
