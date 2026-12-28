import { assert, assertEquals } from "@std/assert";
import {
  createTempDir,
  createTempDirSync,
  createTempFile,
  createTempFileSync,
} from "./mod.ts";
import { Path } from "@david/path";
import process from "node:process";

Deno.test("readme example", async () => {
  async function tempFileExample() {
    await using tempFile = await createTempFile(); // also has a sync api

    await tempFile.writeText("some data");

    // automatically cleaned up here due to async using
  }

  function tempDirExampleSync() {
    using tempDir = createTempDirSync(); // also has an async api

    tempDir.join("data.txt").writeTextSync("some data");

    // automatically cleaned up here due to using
  }

  await tempFileExample();
  tempDirExampleSync();
});

Deno.test("dir dispose should remove dir recursive", async () => {
  let dir = "";
  {
    await using tempDir = await createTempDir();
    dir = tempDir.toString();
    tempDir.join("data.txt").writeTextSync("text");
  }
  assert(!new Path(dir).existsSync());
  {
    using tempDir = createTempDirSync();
    dir = tempDir.toString();
    tempDir.join("data.txt").writeTextSync("text");
  }
  assert(!new Path(dir).existsSync());
});

Deno.test("temp entries use restrictive permissions on unix", async () => {
  if (process.platform === "win32") {
    return;
  }

  {
    await using tempDir = await createTempDir();
    assertEquals(tempDir.path.statSync()!.mode & 0o777, 0o700);
  }
  {
    using tempDir = createTempDirSync();
    assertEquals(tempDir.path.statSync()!.mode & 0o777, 0o700);
  }
  {
    await using tempFile = await createTempFile();
    assertEquals(tempFile.statSync()!.mode & 0o777, 0o600);
  }
  {
    using tempFile = createTempFileSync();
    assertEquals(tempFile.statSync()!.mode & 0o777, 0o600);
  }
});
