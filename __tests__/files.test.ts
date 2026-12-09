const store: Record<string, { deleted: boolean }> = {};
jest.mock("expo-file-system", () => {
  class File {
    uri: string;
    size = 42;
    constructor(...parts: any[]) {
      this.uri = parts.map((p) => (typeof p === "string" ? p : p.uri)).join("/");
    }
    copy(target: File) {
      store[target.uri] = { deleted: false };
    }
    delete() {
      store[this.uri].deleted = true;
    }
  }
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: any[]) {
      this.uri = parts.map((p) => (typeof p === "string" ? p : p.uri)).join("/");
    }
    create() {}
    list() {
      return Object.keys(store)
        .filter((u) => u.startsWith(this.uri + "/") && !store[u].deleted)
        .map((u) => new File(u));
    }
  }
  return { File, Directory, Paths: { document: { uri: "doc" } } };
});
const picks: any[] = [];
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn(async () => picks.shift()) }));

import { importScene, safeFileName } from "../src/files";

const pick = (name: string) =>
  picks.push({ canceled: false, assets: [{ name, uri: "cache/" + name, size: 7 }] });
const live = () => Object.keys(store).filter((u) => !store[u].deleted);

test("sanitizes file names", () => {
  expect(safeFileName("my scene (1).ply")).toBe("my_scene__1_.ply");
  expect(safeFileName("")).toBe("scene");
  expect(safeFileName("a".repeat(300) + ".ply").length).toBe(120);
});

test("keeps only the latest import", async () => {
  pick("first.ply");
  const a = await importScene();
  pick("second.splat");
  const b = await importScene();
  expect(a?.format).toBe("ply");
  expect(b).toMatchObject({ name: "second.splat", format: "splat", size: 7 });
  expect(live()).toEqual([b!.uri]);
  expect(b!.uri.startsWith("doc/scenes/")).toBe(true);
});

test("cancelled picks return null", async () => {
  picks.push({ canceled: true, assets: [] });
  expect(await importScene()).toBeNull();
});

test("unsupported files are rejected before copying", async () => {
  const before = live().length;
  pick("model.obj");
  await expect(importScene()).rejects.toThrow(".ply or .splat");
  expect(live().length).toBe(before);
});
