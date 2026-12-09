import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";

const dir = join(__dirname, "..", "viewer-web", "public", "resources");

test("bundled model manifest matches the files on disk", () => {
  const manifest: { name: string; size: number }[] = JSON.parse(
    readFileSync(join(dir, "manifest.json"), "utf8"),
  );
  const files = readdirSync(dir)
    .filter((n) => /\.(ply|splat)$/i.test(n))
    .sort();
  expect(manifest.map((e) => e.name)).toEqual(files);
  for (const entry of manifest) expect(entry.size).toBe(statSync(join(dir, entry.name)).size);
});
