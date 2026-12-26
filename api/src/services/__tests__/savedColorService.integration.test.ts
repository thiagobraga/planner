import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestUserWithCollection } from "../../test/fixtures.js";
import { addSavedColor, listSavedColors } from "../savedColorService.js";
import { failNextTransactionOn } from "./failQuery.js";

describe("savedColorService", () => {
  let user: Awaited<ReturnType<typeof createTestUserWithCollection>>;
  let other: typeof user;
  beforeEach(async () => {
    user = await createTestUserWithCollection();
    other = await createTestUserWithCollection();
  });
  afterEach(async () => {
    await user.cleanup();
    await other.cleanup();
  });

  it("keeps each user's colors, most recent first, without case duplicates", async () => {
    await addSavedColor(user.userId, "#d56b64");
    await addSavedColor(user.userId, "rgba(201,72,59,0.5)");
    await addSavedColor(user.userId, "hsl(4,55%,51%)");

    await expect(addSavedColor(user.userId, "#D56B64"))
      .resolves.toEqual(["#D56B64", "hsl(4,55%,51%)", "rgba(201,72,59,0.5)"]);
    await expect(listSavedColors(other.userId)).resolves.toEqual([]);
  });

  it("keeps the saved list intact when a write fails partway", async () => {
    await addSavedColor(user.userId, "#d56b64");
    await failNextTransactionOn(/INSERT INTO user_saved_colors/);

    await expect(addSavedColor(user.userId, "#D56B64")).rejects.toThrow("injected failure");

    await expect(listSavedColors(user.userId)).resolves.toEqual(["#d56b64"]);
  });

  it("drops the oldest color past 16", async () => {
    const colors = Array.from({ length: 17 }, (_, i) => `#0000${(i + 16).toString(16)}`);
    for (const color of colors) await addSavedColor(user.userId, color);

    await expect(listSavedColors(user.userId)).resolves.toEqual(colors.slice(1).reverse());
  });

  it.each([["not-a-color"], [undefined]])("rejects %s", async (color) => {
    await expect(addSavedColor(user.userId, color)).rejects.toMatchObject({ statusCode: 400 });
    await expect(listSavedColors(user.userId)).resolves.toEqual([]);
  });
});
