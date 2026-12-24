import axe from "axe-core";
import { expect } from "vitest";

// jsdom cannot measure contrast. Verify rendered colors and zoom separately in a browser.
export async function checkAccessibility() {
  const { violations } = await axe.run(document.body, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    rules: { "color-contrast": { enabled: false } },
  });
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
}
