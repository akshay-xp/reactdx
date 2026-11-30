import { expect, test } from "vitest"
import { ago } from "../src/ago.ts"

test("under a minute is now; then minutes and hours ago", () => {
  expect(ago(0)).toBe("now")
  expect(ago(59_999)).toBe("now")
  expect(ago(-5)).toBe("now")
  expect(ago(60_000)).toBe("1m ago")
  expect(ago(3_599_999)).toBe("59m ago")
  expect(ago(3_600_000)).toBe("1h ago")
})
