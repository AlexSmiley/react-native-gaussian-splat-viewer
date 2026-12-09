import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { detectFormat, SceneFormat } from "./format";

export type SceneFile = { name: string; uri: string; size: number; format: SceneFormat };

/** Imported scenes live in one folder, and only the most recent one is kept, so storage doesn't grow with every import. */
export function scenesDirectory(): Directory {
  const dir = new Directory(Paths.document, "scenes");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

export function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "scene";
}

export function pruneImports(dir: Directory, keepUri?: string): void {
  for (const entry of dir.list()) {
    if (entry instanceof File && entry.uri !== keepUri) {
      try {
        entry.delete();
      } catch {
        /* a file still open elsewhere is removed on the next import */
      }
    }
  }
}

export async function importScene(): Promise<SceneFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const format = detectFormat(asset.name);
  const dir = scenesDirectory();
  const target = new File(dir, `${Date.now()}-${safeFileName(asset.name)}`);
  new File(asset.uri).copy(target);
  pruneImports(dir, target.uri);
  return { name: asset.name, uri: target.uri, size: asset.size ?? target.size, format };
}
