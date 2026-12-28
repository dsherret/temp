import { assert, assertEquals, assertRejects, assertThrows } from "@std/assert";
import {
  createTempDir,
  createTempDirSync,
  createTempFile,
  createTempFileSync,
  TempFile,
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

Deno.test("options dir, prefix, and suffix", async () => {
  await using parentDir = await createTempDir();
  const opts = { dir: parentDir.toString(), prefix: "pre-", suffix: ".tmp" };

  {
    await using tempDir = await createTempDir(opts);
    assertEquals(tempDir.path.dirname(), parentDir.toString());
    assert(tempDir.path.basename().startsWith("pre-"));
    assert(tempDir.path.basename().endsWith(".tmp"));
  }
  {
    using tempDir = createTempDirSync(opts);
    assertEquals(tempDir.path.dirname(), parentDir.toString());
    assert(tempDir.path.basename().startsWith("pre-"));
    assert(tempDir.path.basename().endsWith(".tmp"));
  }
  {
    await using tempFile = await createTempFile(opts);
    assertEquals(tempFile.dirname(), parentDir.toString());
    assert(tempFile.basename().startsWith("pre-"));
    assert(tempFile.basename().endsWith(".tmp"));
  }
  {
    using tempFile = createTempFileSync(opts);
    assertEquals(tempFile.dirname(), parentDir.toString());
    assert(tempFile.basename().startsWith("pre-"));
    assert(tempFile.basename().endsWith(".tmp"));
  }
});

Deno.test("rejects invalid characters in prefix and suffix", async () => {
  const invalidValues = ["a/b", "../escape", "/..", "a\\b", "\\..", "a\0b"];
  if (process.platform === "win32") {
    invalidValues.push("C:", ":stream", "a:b");
  }

  for (const value of invalidValues) {
    for (const key of ["prefix", "suffix"] as const) {
      const opts = { [key]: value };
      const msg = `Invalid character in ${key}`;
      await assertRejects(() => createTempDir(opts), Error, msg);
      assertThrows(() => createTempDirSync(opts), Error, msg);
      await assertRejects(() => createTempFile(opts), Error, msg);
      assertThrows(() => createTempFileSync(opts), Error, msg);
    }
  }
});

Deno.test("propagates non-EEXIST errors such as nonexistent dir", async () => {
  await using parentDir = await createTempDir();
  const missingDir = parentDir.join("does-not-exist").toString();

  const errs = [
    await assertRejects(() => createTempDir({ dir: missingDir })),
    assertThrows(() => createTempDirSync({ dir: missingDir })),
    await assertRejects(() => createTempFile({ dir: missingDir })),
    assertThrows(() => createTempFileSync({ dir: missingDir })),
  ];
  for (const err of errs) {
    assertEquals((err as { code?: string }).code, "ENOENT");
  }
});

Deno.test("instanceof TempFile only matches TempFile instances", () => {
  using tempFile = createTempFileSync();
  assert(tempFile instanceof TempFile);
  assert(tempFile instanceof Path);
  assert(!(new Path(tempFile.toString()) instanceof TempFile));
  assert(!((null as unknown) instanceof TempFile));
  assert(!(({} as unknown) instanceof TempFile));
});
