import { expect, it } from "vitest";
import { visitorAddress } from "@/lib/hosting";

it("ignores headers that a visitor can fake on Netlify", () => {
  const faked = new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" });
  expect(visitorAddress(faked, true)).toBe("unknown");
  faked.set("x-nf-client-connection-ip", "3.3.3.3");
  expect(visitorAddress(faked, true)).toBe("3.3.3.3");
});

it("uses the usual headers everywhere else", () => {
  expect(visitorAddress(new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }), false)).toBe("1.1.1.1");
  expect(visitorAddress(new Headers({ "x-forwarded-for": "2.2.2.2, 4.4.4.4" }), false)).toBe("2.2.2.2");
  expect(visitorAddress(new Headers(), false)).toBe("local");
});
