import { readFile } from "node:fs/promises";

import {
  type Browser,
  devices,
  expect,
  type Page,
  test,
} from "@playwright/test";
import { zipSync } from "fflate";

const PHONE = devices["iPhone 15"];
const PICTURES = 100;
const ANIMALS =
  "Ant,Bear,Beaver,Camel,Cat,Dog,Eagle,Elephant,Fox,Giraffe,Lion,Octopus,Polar bear,Tiger,Toucan,Turtle,Zebra".split(
    ",",
  );

test("a phone runs a 100 picture game on the screen", async ({ browser }) => {
  const { screen, phone } = await pair(browser);
  await addPictures(screen, phone);

  await expect(phone.getByTestId("connection")).toHaveText("Connected", {
    timeout: 30_000,
  });
  await phone.locator("[data-item]", { hasText: "animal 042" }).click();
  await expect(phone.getByTestId("delivery")).toHaveText("On screen");
  await expect(
    screen.getByTestId("stage").getByTestId("picture"),
  ).toBeVisible();
  await expect(screen.locator("body")).not.toContainText("animal");
  expect(await screen.title()).not.toContain("animal");

  await phone.getByRole("button", { name: "Hide from screen" }).click();
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "1");
  await phone.getByRole("button", { name: "Show again" }).click();
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "0");
});

test("the deck is edited in private while the screen is black", async ({
  browser,
}) => {
  const { screen, phone } = await pair(browser);
  await addWords(phone, "Tiger\nLion");
  await tile(phone, "Tiger").click();
  await expect(screen.getByTestId("stage")).toHaveText("Tiger");
  await phone.getByRole("button", { name: "Hide from screen" }).click();
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "1");

  await addWords(phone, ANIMALS.join("\n"));
  await tile(phone, "Fox").click();
  await expect(phone.getByRole("dialog")).toContainText("Fox");
  await phone.getByRole("button", { name: "Remove" }).click();
  await expect(phone.getByRole("dialog")).toBeHidden();
  await key(phone, "Z");
  await expect(phone.getByTestId("show-best")).toHaveText("Open Zebra");
  await phone.getByTestId("show-best").click();
  await expect(phone.getByRole("dialog")).toContainText("Zebra");
  await phone.keyboard.press("Escape");
  await expect(phone.getByRole("dialog")).toBeHidden();
  await expect(screen.getByTestId("stage")).toHaveText("Tiger");

  await screen.reload();
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "1");
  await phone.getByRole("button", { name: "Show again" }).click();
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "0");
  await expect(screen.getByTestId("stage")).toHaveText("Tiger");

  await phone.getByRole("button", { name: "Hide from screen" }).click();
  await tile(phone, "Tiger").click();
  await phone.getByRole("button", { name: "Remove" }).click();
  await expect(phone.getByTestId("hidden-notice")).toContainText(
    "Edit in private.",
  );
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "1");
  await expect(screen.getByTestId("pairing")).toBeHidden();
  await tile(phone, "Lion").click();
  await phone.getByRole("button", { name: "Show on screen" }).click();
  await expect(screen.getByTestId("stage")).toHaveText("Lion");
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "0");
});

test("the screen's buttons stay tidy on a phone", async ({ browser }) => {
  const { screen, phone } = await pair(browser);
  await addWords(phone, "Tiger\nLion");
  await tile(phone, "Tiger").click();
  await expect(screen.getByTestId("stage")).toHaveText("Tiger");

  for (const width of [320, 390]) {
    await screen.setViewportSize({ width, height: 664 });
    const boxes = await screen
      .locator("aside, [data-chrome] button")
      .evaluateAll((elements) =>
        elements.map((element) => element.getBoundingClientRect().toJSON()),
      );
    expect(boxes.length).toBeGreaterThan(4);
    for (const [index, box] of boxes.entries()) {
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(width);
      for (const other of boxes.slice(index + 1))
        expect(overlaps(box, other)).toBe(false);
    }
  }
});

test("the screen survives a reload and the phone catches up", async ({
  browser,
}) => {
  const { screen, phone } = await pair(browser);
  await addWords(phone, "# Animals\nElephant\nOctopus\n# Cities\nLisbon");
  await tile(phone, "Octopus").click();
  await expect(screen.getByTestId("stage")).toHaveText("Octopus");

  await phone.context().setOffline(true);
  await screen.reload();
  await expect(screen.getByTestId("stage")).toHaveText("Octopus");
  await phone.context().setOffline(false);

  await expect(phone.getByTestId("connection")).toHaveText("Connected", {
    timeout: 40_000,
  });
  await tile(phone, "Lisbon").click();
  await expect(screen.getByTestId("stage")).toHaveText("Lisbon");
});

test("a link always opens the remote and later devices need an OK", async ({
  browser,
}) => {
  const { screen, phone, link } = await pair(browser);
  await addWords(phone, "Tiger");
  expect(new URL(screen.url()).pathname).toBe("/screen");

  const friend = await (await browser.newContext()).newPage();
  await friend.goto(link);
  const number = await friend.getByTestId("join-number").innerText();
  await expect(friend.locator("body")).not.toContainText("Tiger");
  await expect(phone.getByRole("alertdialog")).toContainText(number);
  await expect(screen.getByRole("alertdialog")).toBeHidden();
  await phone.getByRole("button", { name: "Don't allow" }).click();
  await expect(friend.locator("h1")).toContainText("didn't let this device in");

  await friend.reload();
  await phone.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(tile(friend, "Tiger")).toBeVisible();
  await addWords(friend, "Elephant");
  await expect(tile(phone, "Elephant")).toBeVisible();

  await friend.reload();
  await expect(tile(friend, "Tiger")).toBeVisible();
  await expect(phone.getByRole("alertdialog")).toBeHidden();
});

test("the phone says when the network blocks the screen", async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const { screen, phone, link } = await pair(browser);
  await blockDirectConnections(phone);
  await phone.reload();
  const connection = phone.getByTestId("connection");
  await expect(connection).toHaveText("Blocked", { timeout: 90_000 });
  await connection.click();
  await expect(phone.getByRole("dialog")).toContainText("same Wi-Fi");

  const friend = await (await browser.newContext(PHONE)).newPage();
  await friend.goto(link);
  await expect(friend.getByTestId("join-number")).toBeVisible();
  await expect(screen.getByRole("alertdialog")).toBeVisible();
});

test("ending a room cuts everyone off and clears a borrowed screen", async ({
  browser,
}) => {
  const { screen, phone, link } = await pair(browser);
  await addWords(phone, "Tiger");
  await expect(screen.getByRole("button", { name: "Edit deck" })).toBeVisible();

  await phone.getByTestId("connection").click();
  await phone.getByRole("button", { name: "End room" }).click();
  await phone
    .getByRole("button", { name: "End and clear other devices" })
    .click();
  await expect(phone.locator("h1")).toHaveText("That room has ended");
  await expect(screen.locator("[data-link]")).not.toHaveAttribute(
    "data-link",
    link,
  );
  await expect(
    screen.getByRole("button", { name: "Choose a deck" }),
  ).toBeHidden();

  await phone.goto(link);
  await expect(phone.locator("h1")).toHaveText("That room has ended");
  await phone.goto("/decks");
  await phone.getByTestId("deck-choice").click();
  await expect(tile(phone, "Tiger")).toBeVisible();

  await phone.goto(await linkOf(screen));
  await expect(phone.getByTestId("connection")).toHaveText("Connected");
  await expect(phone.locator("h1")).toHaveText("Choose a deck");
  await expect(
    screen.getByRole("button", { name: "Add content" }),
  ).toBeVisible();
  await phone.getByTestId("deck-choice").click();
  await tile(phone, "Tiger").click();
  await expect(screen.getByTestId("stage")).toHaveText("Tiger");
});

test("a room is over 12 hours after its last use", async ({ browser }) => {
  const { screen, phone, link } = await pair(browser);
  await addWords(phone, "Tiger");
  for (const page of [screen, phone]) {
    await page.evaluate(() => {
      const name = Object.keys(localStorage).find((key) =>
        key.startsWith("tapshow:room2:"),
      )!;
      const room = JSON.parse(localStorage.getItem(name)!);
      room.usedAt -= 12 * 60 * 60 * 1000;
      localStorage.setItem(name, JSON.stringify(room));
    });
  }
  await expect(phone.locator("h1")).toHaveText("That room has ended");
  await expect(screen.locator("[data-link]")).not.toHaveAttribute(
    "data-link",
    link,
  );
  await phone.goto("/remote");
  await expect(phone.locator("h1")).toHaveText("This device is the remote");
  await phone.goto(link);
  await expect(phone.locator("h1")).toHaveText("Connecting to the room");
});

test("the show moves to another screen and the laptop closes", async ({
  browser,
}) => {
  const { screen: laptop, phone, link } = await pair(browser);
  await laptop.getByRole("button", { name: "Add content" }).click();
  await laptop.getByRole("textbox", { name: "Words" }).fill("Tiger\nLion");
  await laptop.getByRole("button", { name: "Add words" }).click();
  await tile(phone, "Tiger").click();
  await expect(laptop.getByTestId("stage")).toHaveText("Tiger");

  const tv = await (await browser.newContext()).newPage();
  await tv.goto(link);
  await phone.getByRole("button", { name: "Allow", exact: true }).click();
  await tv.getByTestId("connection").click();
  await tv.getByRole("button", { name: "Use as the screen instead" }).click();
  await expect(tv.getByTestId("stage")).toHaveText("Tiger");
  await expect(phone.getByTestId("connection")).toHaveText("2 screens");

  await laptop.context().close();
  await expect(phone.getByTestId("connection")).toHaveText("Connected");
  await tile(phone, "Lion").click();
  await expect(tv.getByTestId("stage")).toHaveText("Lion");
  await expect(phone.getByTestId("delivery")).toHaveText("On screen");
});

test("a screen without a wake lock stays awake with a video", async ({
  browser,
}) => {
  const { screen, phone } = await pair(browser, () =>
    Object.defineProperty(navigator, "wakeLock", { value: undefined }),
  );
  await addWords(phone, "Tiger");
  await tile(phone, "Tiger").click();
  await expect(screen.getByTestId("stage")).toHaveText("Tiger");
  const video = screen.getByTestId("awake");
  const isPlaying = (node: HTMLVideoElement) => !node.paused && node.muted;
  await expect.poll(() => video.evaluate(isPlaying)).toBe(true);
  await video.evaluate((node: HTMLVideoElement) => node.pause());
  await expect.poll(() => video.evaluate(isPlaying)).toBe(true);
});

test("the phone says when the screen stops answering", async ({ browser }) => {
  const { screen, phone } = await pair(browser);
  const context = screen.context();
  await addWords(phone, "Tiger");
  await screen.close();
  const connection = phone.getByTestId("connection");
  await expect(connection).toHaveText("No answer", { timeout: 40_000 });
  await tile(phone, "Tiger").click();
  const reopened = await context.newPage();
  await reopened.goto("/screen");
  await expect(reopened.getByTestId("stage")).toHaveText("Tiger");
  await expect(connection).toHaveText("Connected");
});

test("a link from before private rooms asks for a reload", async ({
  browser,
}) => {
  const page = await (await browser.newContext()).newPage();
  for (const address of ["/ABCDEF", "/r/ABCDEF"]) {
    await page.goto(address);
    await expect(page.locator("h1")).toHaveText(
      "That link is from an older version",
    );
  }
});

test("the phone survives a reload and keeps its deck", async ({ browser }) => {
  const { screen, phone } = await pair(browser);
  await addWords(phone, "Elephant\nOctopus");
  await phone.reload();
  await tile(phone, "Elephant").click();
  await expect(screen.getByTestId("stage")).toHaveText("Elephant");
});

test("long lists are quick to narrow down", async ({ browser }) => {
  const { phone } = await pair(browser);
  const words = Array.from(
    { length: 104 },
    (_, index) =>
      `${String.fromCharCode(65 + (index % 26))}word ${Math.floor(index / 26)}`,
  );
  await addWords(phone, words.join("\n"));

  await phone.getByRole("button", { name: "Keyboard" }).click();
  const rail = (await phone.getByTestId("letter-rail").boundingBox())!;
  await phone.mouse.click(rail.x + rail.width / 2, rail.y + rail.height - 4);
  await expect(tile(phone, "Zword 0")).toBeInViewport();

  await phone.getByRole("button", { name: "Keyboard" }).click();
  await key(phone, "Q");
  await expect(phone.locator("[data-item]").first()).toHaveText("Qword 0");
});

test("a host finds names by typing and keeps going", async ({ browser }) => {
  const { screen, phone } = await pair(browser);
  await addWords(phone, ANIMALS.join("\n"));

  for (const [letters, name] of [
    ["TI", "Tiger"],
    ["ELE", "Elephant"],
    ["BEA", "Bear"],
    ["POLARB", "Polar bear"],
  ] as const) {
    for (const letter of letters) await key(phone, letter);
    await expect(phone.getByTestId("show-best")).toHaveText(`Show ${name}`);
    await phone.getByTestId("show-best").click();
    await expect(screen.getByTestId("stage")).toHaveText(name);
    await expect(phone.getByTestId("query")).toBeHidden();
  }

  await key(phone, "T");
  await key(phone, "Q");
  await expect(phone.getByTestId("query")).toHaveText("t");
  await phone.getByRole("button", { name: "Erase" }).click();
  await expect(phone.getByTestId("query")).toBeHidden();

  const laptop = await (await browser.newContext()).newPage();
  await laptop.goto(phone.url());
  await phone.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(laptop.locator("[data-item]")).toHaveCount(ANIMALS.length);
  await laptop.keyboard.type("ze");
  await laptop.keyboard.press("Enter");
  await expect(screen.getByTestId("stage")).toHaveText("Zebra");
  await laptop.keyboard.type("lio");
  await laptop.keyboard.press("Enter");
  await expect(screen.getByTestId("stage")).toHaveText("Lion");
});

test("the deck can be edited on the screen itself", async ({ browser }) => {
  const { screen, phone } = await pair(browser);
  await addWords(phone, "Tiger\nLion\nFox");
  await screen.getByRole("button", { name: "Edit deck" }).click();
  await tile(screen, "Lion").click();
  await screen.getByRole("textbox", { name: "Name" }).fill("Big bfcat");
  await screen.getByRole("textbox", { name: "Name" }).press("Enter");
  await expect(tile(phone, "Big bfcat")).toBeVisible();
  await screen.keyboard.press("Escape");
  await expect(screen.getByRole("dialog")).toBeHidden();

  await tile(screen, "Fox").click();
  await screen.getByRole("button", { name: "Remove" }).click();
  await expect(phone.locator("[data-item]")).toHaveCount(2);
  await expect(screen.getByRole("dialog")).toBeHidden();

  await screen.keyboard.type("b");
  await expect(screen.locator("[data-item]")).toHaveCount(1);
  await screen.keyboard.press("Escape");
  await expect(screen.locator("[data-item]")).toHaveCount(2);

  await tile(phone, "Tiger").click();
  await expect(screen.getByRole("button", { name: "Done" })).toBeHidden();
  await expect(screen.getByTestId("stage")).toHaveText("Tiger");
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "0");
  await expect(screen.locator("body")).not.toContainText("bfcat");
});

test("the editor works from the keyboard", async ({ browser }) => {
  const { screen, phone } = await pair(browser);
  await addWords(phone, "Ant\nBear\nCat\nDog\nEagle");
  await screen.getByRole("button", { name: "Edit deck" }).click();
  await expect(screen.locator("[data-item]")).toHaveCount(5);
  const items = phone.locator("[data-item]");
  const selected = screen.locator("[data-selected=true]");

  await screen.keyboard.press("ArrowRight");
  await screen.keyboard.press("ArrowRight");
  await expect(selected).toHaveText(["Bear"]);
  await screen.keyboard.press("Backspace");
  await expect(items).toHaveText(["Ant", "Cat", "Dog", "Eagle"]);
  await expect(selected).toHaveText(["Cat"]);
  await screen.keyboard.press("ControlOrMeta+z");
  await expect(items).toHaveText(["Ant", "Bear", "Cat", "Dog", "Eagle"]);

  await screen.keyboard.press("Shift+ArrowRight");
  await expect(selected).toHaveText(["Cat", "Dog"]);
  await screen.keyboard.press("Delete");
  await expect(items).toHaveText(["Ant", "Bear", "Eagle"]);
  await screen.getByRole("button", { name: "Undo" }).click();
  await expect(items).toHaveCount(5);

  await tile(screen, "Ant").click();
  await screen.keyboard.press("ArrowRight");
  await expect(screen.getByRole("dialog")).toContainText("Bear");
  await screen.keyboard.press("F2");
  await screen.keyboard.type("Panda");
  await screen.keyboard.press("Enter");
  await expect(tile(phone, "Panda")).toBeVisible();
  await screen.keyboard.press("Escape");
  await expect(screen.getByRole("dialog")).toBeHidden();

  await screen.keyboard.type("ea");
  await screen.keyboard.press("Backspace");
  await screen.keyboard.press("Backspace");
  await screen.keyboard.press("Backspace");
  await expect(items).toHaveCount(5);
  await screen.keyboard.press("Escape");
  await expect(screen.getByRole("button", { name: "Done" })).toBeHidden();
});

test("a copied picture can be pasted and named", async ({ browser }) => {
  const { screen, phone } = await pair(browser);
  await pastePicture(screen, "red");
  await screen.getByRole("textbox", { name: "Picture name" }).fill("Tiger");
  await pastePicture(screen, "blue");
  await expect(tile(phone, "Tiger")).toBeVisible();
  await screen.getByRole("textbox", { name: "Picture name" }).fill("Lion");
  await screen.keyboard.press("Enter");
  await expect(tile(phone, "Lion")).toBeVisible();
  await expect(phone.locator("[data-item]")).toHaveCount(2);

  await phone.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await phone.evaluate(async () => {
    const canvas = new OffscreenCanvas(300, 300);
    canvas.getContext("2d")!.fillRect(0, 0, 300, 300);
    await navigator.clipboard.write([
      new ClipboardItem({ "image/png": await canvas.convertToBlob() }),
    ]);
  });
  await phone.getByRole("button", { name: "Add", exact: true }).click();
  await phone.getByRole("button", { name: "Paste" }).click();
  await phone.getByRole("textbox", { name: "Picture name" }).fill("Fox");
  await phone.getByRole("button", { name: "Save" }).click();
  await screen.getByRole("button", { name: "Edit deck" }).click();
  await expect(tile(screen, "Fox")).toBeVisible();
  await pastePicture(screen, "green");
  await screen.getByRole("button", { name: "Save" }).click();
  await expect(tile(phone, "Picture 4")).toBeVisible();
  await expect(phone.locator("[data-item]")).toHaveCount(4);
});

test("the command menu runs the show from a computer", async ({ browser }) => {
  const { screen, phone } = await pair(browser);
  await addWords(phone, ANIMALS.join("\n"));
  const laptop = await (await browser.newContext()).newPage();
  await laptop.goto(phone.url());
  await phone.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(laptop.locator("[data-item]")).toHaveCount(ANIMALS.length);

  await laptop.keyboard.press("ControlOrMeta+k");
  await laptop.keyboard.type("gir");
  await laptop.keyboard.press("Enter");
  await expect(screen.getByTestId("stage")).toHaveText("Giraffe");
  await expect(laptop.getByRole("dialog")).toBeHidden();

  await laptop.keyboard.press("ControlOrMeta+k");
  await laptop.keyboard.type("black");
  await laptop.keyboard.press("Enter");
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "1");

  await laptop.keyboard.press("ControlOrMeta+k");
  await laptop.keyboard.type("new deck");
  await laptop.keyboard.press("Enter");
  await laptop.getByRole("textbox", { name: "Deck name" }).fill("Cities");
  await laptop.keyboard.press("Enter");
  await expect(laptop.getByRole("dialog")).toContainText("Add content");
  await expect(phone.getByRole("button", { name: "Cities" })).toBeVisible();

  await screen.keyboard.press("ControlOrMeta+k");
  await expect(screen.getByRole("dialog")).toBeVisible();
  await expect(screen.locator("body")).not.toContainText("Tiger");
  await screen.keyboard.type("add");
  await screen.keyboard.press("Enter");
  await expect(screen.getByRole("textbox", { name: "Words" })).toBeVisible();
});

test("content added on the screen reaches the phone and back", async ({
  browser,
}) => {
  const { screen, phone } = await pair(browser);
  await screen.getByRole("button", { name: "Add content" }).click();
  await screen.getByRole("textbox", { name: "Words" }).fill("# Pets\nbuffalo");
  await screen.getByRole("textbox", { name: "Words" }).press("End");
  await screen.keyboard.type(" fbi.");
  await screen.keyboard.press("Enter");
  await screen.keyboard.type("Cat");
  await screen.getByRole("button", { name: "Add words" }).click();
  await expect(tile(phone, "buffalo fbi.")).toBeVisible();
  await tile(phone, "Cat").click();
  await expect(screen.getByTestId("stage")).toHaveText("Cat");

  await screen.evaluate(async () => {
    const canvas = new OffscreenCanvas(400, 300);
    canvas.getContext("2d")!.fillRect(0, 0, 400, 300);
    const data = new DataTransfer();
    const blob = await canvas.convertToBlob({ type: "image/png" });
    data.items.add(new File([blob], "secret_dog.png", { type: "image/png" }));
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  });
  await tile(phone, "secret dog").click();
  await expect(
    screen.getByTestId("stage").getByTestId("picture"),
  ).toBeVisible();
  await expect(screen.locator("body")).not.toContainText("secret");

  const editor = await screen.context().newPage();
  await editor.goto(phone.url());
  await expect(editor.locator("[data-item]")).toHaveCount(3);
  await addWords(editor, "Parrot");
  await expect(tile(phone, "Parrot")).toBeVisible();
});

test("a backup brings a deck back in another room", async ({ browser }) => {
  const { phone } = await pair(browser);
  await addWords(phone, "# Pets\nZebra\nAnt");
  await pastePicture(phone, "tomato");
  await phone
    .getByRole("textbox", { name: "Picture name" })
    .fill("AC/DC: live?");
  await phone.getByRole("button", { name: "Save" }).click();
  await expect(phone.locator("[data-item]")).toHaveCount(3);

  const download = phone.waitForEvent("download");
  await phone.getByRole("button", { name: "My deck" }).click();
  await phone.getByRole("menuitem", { name: "Back up this deck" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(
    /^My deck backup \d{4}-\d\d-\d\d\.zip$/,
  );

  const other = await pair(browser);
  await addWords(other.phone, "Keep me");
  const chooser = other.phone.waitForEvent("filechooser");
  await other.phone.getByRole("button", { name: "My deck" }).click();
  await other.phone.getByRole("menuitem", { name: "Restore a backup" }).click();
  await (
    await chooser
  ).setFiles({
    name: file.suggestedFilename(),
    mimeType: "application/zip",
    buffer: await readFile(await file.path()),
  });
  await expect(other.phone.locator("[data-item]")).toHaveCount(3);
  await expect(
    other.phone.getByRole("button", { name: "My deck (restored)" }),
  ).toBeVisible();
  await expect(other.phone.getByRole("button", { name: "Pets" })).toBeVisible();
  await tile(other.phone, "AC/DC: live?").click();
  await expect(
    other.screen.getByTestId("stage").getByTestId("picture"),
  ).toBeVisible();
  await expect(other.screen.locator("body")).not.toContainText("AC/DC");

  await other.phone.getByRole("button", { name: "My deck (restored)" }).click();
  await other.phone.getByRole("menuitem", { name: /^My deck 1$/ }).click();
  await expect(tile(other.phone, "Keep me")).toBeVisible();
});

test("quick taps end on the last picture and leave nothing behind", async ({
  browser,
}) => {
  const { screen, phone } = await pair(browser);
  await addPictures(screen, phone);
  await expect(phone.getByTestId("connection")).toHaveText("Connected", {
    timeout: 30_000,
  });
  const stage = screen.getByTestId("stage");
  await phone.getByRole("button", { name: "Keyboard" }).click();
  await tile(phone, "animal 000").click();
  await expect(stage).toBeVisible();
  await screen.evaluate(() => {
    const seen = { empty: 0 };
    Object.assign(window, { seen });
    const watch = () => {
      if (!document.querySelector("[data-testid=stage]")) seen.empty += 1;
      requestAnimationFrame(watch);
    };
    watch();
  });
  const next = phone.getByRole("button", { name: "Next" });
  for (let count = 0; count < 8; count += 1) await next.click();
  await phone.getByRole("button", { name: "Previous" }).click();
  await expect(phone.getByTestId("delivery")).toHaveText("On screen");
  await expect(phone.locator("[data-item][data-state=live]")).toHaveText(
    "animal 007",
  );
  await expect(screen.locator("[data-layer=shown]")).toHaveCount(1);
  expect(
    await screen.evaluate(
      () => (window as unknown as { seen: { empty: number } }).seen.empty,
    ),
  ).toBe(0);

  await phone.getByRole("button", { name: "Hide from screen" }).click();
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "1");
  const before = await stage.getByTestId("picture").getAttribute("src");
  await screen.evaluate((old) => {
    const leaks: number[] = [];
    Object.assign(window, { leaks });
    const watch = () => {
      const blank = document.querySelector("[data-testid=blank]")!;
      const picture = document.querySelector(
        "[data-testid=stage] [data-testid=picture]",
      );
      const opacity = Number(getComputedStyle(blank).opacity);
      if (opacity < 1 && picture?.getAttribute("src") === old)
        leaks.push(opacity);
      requestAnimationFrame(watch);
    };
    watch();
  }, before);
  await tile(phone, "animal 001").click();
  await phone.getByRole("button", { name: "Show on screen" }).click();
  await expect(screen.getByTestId("blank")).toHaveCSS("opacity", "0");
  expect(
    await screen.evaluate(
      () => (window as unknown as { leaks: number[] }).leaks,
    ),
  ).toEqual([]);
});

test("the app opens without a network after the first visit", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/screen");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    while (!navigator.serviceWorker.controller)
      await new Promise((resolve) => setTimeout(resolve, 20));
  });
  const link = await linkOf(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("[data-link]")).toHaveAttribute("data-link", link);
  await page.goto(link);
  await expect(page.getByTestId("connection")).toBeVisible();
});

async function pastePicture(page: Page, color: string): Promise<void> {
  await page.evaluate(async (fill) => {
    const canvas = new OffscreenCanvas(400, 300);
    const context = canvas.getContext("2d")!;
    context.fillStyle = fill;
    context.fillRect(0, 0, 400, 300);
    const data = new DataTransfer();
    const blob = await canvas.convertToBlob({ type: "image/png" });
    data.items.add(new File([blob], "image.png", { type: "image/png" }));
    (document.activeElement ?? document.body).dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
    );
  }, color);
  await expect(page.getByRole("textbox", { name: "Picture name" })).toHaveValue(
    "",
  );
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return (
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  );
}

async function pair(browser: Browser, prepareScreen = () => {}) {
  const screenContext = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
  });
  const phoneContext = await browser.newContext(PHONE);
  await screenContext.addInitScript(prepareScreen);
  const screen = await screenContext.newPage();
  await screen.goto("/screen");
  const link = await linkOf(screen);
  const phone = await phoneContext.newPage();
  await phone.goto(link);
  await expect(phone.getByTestId("connection")).toHaveText("Connected");
  return { screen, phone, link };
}

async function blockDirectConnections(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.RTCPeerConnection = class extends RTCPeerConnection {
      constructor(config?: RTCConfiguration) {
        super({ ...config, iceTransportPolicy: "relay" });
      }
    };
  });
}

async function linkOf(screen: Page): Promise<string> {
  const link = await screen.locator("[data-link]").getAttribute("data-link");
  return link!;
}

async function addPictures(source: Page, phone: Page): Promise<void> {
  const encoded = await source.evaluate((count) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 1000;
    const context = canvas.getContext("2d")!;
    const pictures: string[] = [];
    for (let index = 0; index < count; index += 1) {
      context.fillStyle = `hsl(${index * 3.6} 70% 50%)`;
      context.fillRect(0, 0, 1600, 1000);
      context.fillStyle = "white";
      context.font = "bold 400px sans-serif";
      context.fillText(String(index), 400, 640);
      pictures.push(canvas.toDataURL("image/jpeg").split(",")[1]!);
    }
    return pictures;
  }, PICTURES);
  const files = Object.fromEntries(
    encoded.map((bytes, index) => [
      `Game/${index % 2 ? "Land" : "Sea"}/animal_${String(index).padStart(3, "0")}.jpg`,
      new Uint8Array(Buffer.from(bytes, "base64")),
    ]),
  );
  await phone.getByRole("button", { name: "Add content" }).click();
  await phone
    .getByLabel("ZIP or files")
    .last()
    .setInputFiles({
      name: "game.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(zipSync(files, { level: 0 })),
    });
  await expect(phone.locator("[data-item]")).toHaveCount(PICTURES, {
    timeout: 30_000,
  });
}

async function addWords(phone: Page, words: string): Promise<void> {
  await phone.getByRole("button", { name: /^Add/ }).first().click();
  await phone.getByRole("textbox", { name: "Words" }).fill(words);
  await phone.getByRole("button", { name: "Add words" }).click();
  await expect(phone.getByRole("dialog")).toBeHidden();
  await expect(phone.locator("[data-item]").first()).toBeVisible();
}

function tile(phone: Page, label: string) {
  return phone.locator("[data-item]", { hasText: label });
}

async function key(phone: Page, letter: string): Promise<void> {
  await phone
    .getByTestId("type-pad")
    .getByRole("button", { name: letter, exact: true })
    .click();
}
