import { expect, it } from "vitest";
import { productSchema } from "@/lib/validation/products";

const image = productSchema("USD").shape.imageUrl;

it("accepts web addresses and the demo pictures, and nothing else", () => {
  expect(image.parse(" https://example.com/mug.jpg ")).toBe("https://example.com/mug.jpg");
  expect(image.parse("/demo/kit-101.svg")).toBe("/demo/kit-101.svg");
  expect(image.parse("")).toBeNull();
  for (const bad of ["javascript:alert(1)", "/demo/../login", "/other.svg", "//example.com/a.svg", "mug.jpg"]) {
    expect(image.safeParse(bad).error?.issues[0].message).toBe("Enter a full web address that starts with https://");
  }
});
