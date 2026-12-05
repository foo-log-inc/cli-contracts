import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Writes what a generator returns (file path → content) under `dir`, creating the folders of paths such as `bc/cli-program.ts`. */
export function writeGenerated(dir: string, output: Record<string, string>): void {
  for (const [file, content] of Object.entries(output)) {
    const path = join(dir, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, "utf-8");
  }
}
