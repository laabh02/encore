import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const expected = "61a6f7f9a51fca39ccfcf6cbae22f79cf936a25d65159ea2b68512e4fdb5e104";
const output = new URL("../public/audio/encore-lofi.wav", import.meta.url);
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
if (existsSync(output)) {
  if (digest(readFileSync(output)) !== expected) {
    throw new Error("Existing Encore WAV failed its SHA-256 check; remove it before restoring.");
  }
} else {
  const bytes = Buffer.concat(Array.from({ length: 6 }, (_, i) =>
    readFileSync(new URL(`../assets/encore-lofi/part-${String(i).padStart(2, "0")}.bin`, import.meta.url))
  ));
  if (digest(bytes) !== expected) throw new Error("Encore WAV parts failed SHA-256 verification.");
  mkdirSync(fileURLToPath(new URL("../public/audio/", import.meta.url)), { recursive: true });
  writeFileSync(output, bytes, { flag: "wx" });
  console.log("Restored original Encore WAV.");
}
