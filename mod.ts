import { Path } from "@david/path";
import * as fs from "node:fs";
import * as fsPromises from "node:fs/promises";
import * as os from "node:os";
import * as nodePath from "node:path";

/** Options for creating a temporary directory or file. */
export interface MakeTempOptions {
  /** Directory in which to create the temporary entry. Defaults to the
   * operating system's default directory for temporary files. */
  dir?: string;
  /** String that should precede the random portion of the entry's name. */
  prefix?: string;
  /** String that should follow the random portion of the entry's name. */
  suffix?: string;
}

/** Creates a temporary directory asynchronously. */
export async function createTempDir(
  options?: MakeTempOptions,
): Promise<TempDir> {
  const { pathPrefix, suffix } = parseOptions(options);
  for (let i = 0;; i++) {
    const path = buildTempPath(pathPrefix, suffix);
    try {
      await fsPromises.mkdir(path, { mode: 0o700 });
      return new (TempDir as any)(path);
    } catch (err) {
      if (!isAlreadyExistsError(err) || i + 1 >= MAX_ATTEMPTS) throw err;
    }
  }
}

/** Creates a temporary directory synchronously. */
export function createTempDirSync(options?: MakeTempOptions): TempDir {
  const { pathPrefix, suffix } = parseOptions(options);
  for (let i = 0;; i++) {
    const path = buildTempPath(pathPrefix, suffix);
    try {
      fs.mkdirSync(path, { mode: 0o700 });
      return new (TempDir as any)(path);
    } catch (err) {
      if (!isAlreadyExistsError(err) || i + 1 >= MAX_ATTEMPTS) throw err;
    }
  }
}

/** Creates a temporary file asynchronously. */
export async function createTempFile(
  options?: MakeTempOptions,
): Promise<TempFile> {
  const { pathPrefix, suffix } = parseOptions(options);
  for (let i = 0;; i++) {
    const path = buildTempPath(pathPrefix, suffix);
    try {
      const fd = await fsPromises.open(path, "wx", 0o600);
      await fd.close();
      return new (TempFile as any)(path);
    } catch (err) {
      if (!isAlreadyExistsError(err) || i + 1 >= MAX_ATTEMPTS) throw err;
    }
  }
}

/** Creates a temporary file synchronously. */
export function createTempFileSync(options?: MakeTempOptions): TempFile {
  const { pathPrefix, suffix } = parseOptions(options);
  for (let i = 0;; i++) {
    const path = buildTempPath(pathPrefix, suffix);
    try {
      const fd = fs.openSync(path, "wx", 0o600);
      fs.closeSync(fd);
      return new (TempFile as any)(path);
    } catch (err) {
      if (!isAlreadyExistsError(err) || i + 1 >= MAX_ATTEMPTS) throw err;
    }
  }
}

/** A reference to a temporary directory.
 *
 * This should be cleaned up by calling `[Symbol.dispose]()` or
 * `[Symbol.asyncDispose]()` when done (ex. via `using` or `await using`).
 */
export class TempDir {
  #path: Path;

  /** @internal */
  private constructor(path: string) {
    this.#path = new Path(path);
  }

  /** @internal */
  [Symbol.for("Deno.customInspect")](): string {
    return `TempDir("${this.#path}")`;
  }

  /** @internal */
  [Symbol.for("nodejs.util.inspect.custom")](): string {
    return `TempDir("${this.#path}")`;
  }

  /** Gets the underlying path to the temporary directory. */
  get path(): Path {
    return this.#path;
  }

  /** Gets the path as a string representation. */
  toString(): string {
    return this.#path.toString();
  }

  /** Gets a reference to a path relative to the temporary directory. */
  join(...paths: string[]): Path {
    return this.#path.join(...paths);
  }

  /** Converts the temp directory path to a file URL. */
  toFileUrl(): URL {
    return this.#path.toFileUrl();
  }

  /** Deletes the temporary directory. */
  [Symbol.dispose]() {
    try {
      fs.rmSync(this.toString(), { recursive: true, force: true });
    } catch {
      // ignore
    }
  }

  /** Deletes the temporary directory asynchronously. */
  async [Symbol.asyncDispose]() {
    try {
      await fsPromises.rm(this.toString(), { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

/** A reference to a temporary file.
 *
 * This should be cleaned up by calling `[Symbol.dispose]()` or
 * `[Symbol.asyncDispose]()` when done (ex. via `using` or `await using`).
 */
export class TempFile extends Path {
  /** @internal */
  private constructor(path: string) {
    super(path);
  }

  /** @internal */
  static override [Symbol.hasInstance](instance: unknown): boolean {
    // avoid inheriting Path's Symbol.hasInstance, which matches any Path
    return Function.prototype[Symbol.hasInstance].call(this, instance);
  }

  /** @internal */
  [Symbol.for("Deno.customInspect")](): string {
    return `TempFile("${this.toString()}")`;
  }

  /** @internal */
  [Symbol.for("nodejs.util.inspect.custom")](): string {
    return `TempFile("${this.toString()}")`;
  }

  /** Deletes the temporary file. */
  [Symbol.dispose]() {
    try {
      fs.unlinkSync(this.toString());
    } catch {
      // ignore
    }
  }

  /** Deletes the temporary file asynchronously. */
  async [Symbol.asyncDispose]() {
    try {
      await fsPromises.unlink(this.toString());
    } catch {
      // ignore
    }
  }
}

const MAX_ATTEMPTS = 100;
const RANDOM_BYTES = 6;
const RANDOM_POOL_SIZE = RANDOM_BYTES * 256;
const isWindows = nodePath.sep === "\\";
let randomPool: Uint8Array | undefined;
let randomPoolOffset = RANDOM_POOL_SIZE;

function parseOptions(options: MakeTempOptions | undefined) {
  const prefix = options?.prefix ?? "";
  const suffix = options?.suffix ?? "";
  if (prefix.length > 0) {
    validateAffix(prefix, "prefix");
  }
  if (suffix.length > 0) {
    validateAffix(suffix, "suffix");
  }
  const dir = nodePath.resolve(options?.dir ?? os.tmpdir());
  const dirWithSep = dir.endsWith(nodePath.sep) ? dir : `${dir}${nodePath.sep}`;
  return {
    pathPrefix: `${dirWithSep}${prefix}`,
    suffix,
  };
}

function validateAffix(value: string, name: "prefix" | "suffix") {
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "/" || ch === "\\" || ch === "\0" || (isWindows && ch === ":")) {
      throw new Error(`Invalid character in ${name}: ${JSON.stringify(ch)}`);
    }
  }
}

function buildTempPath(pathPrefix: string, suffix: string): string {
  return `${pathPrefix}${randomHex()}${suffix}`;
}

function randomHex(): string {
  let pool = randomPool;
  if (
    pool === undefined || randomPoolOffset + RANDOM_BYTES > RANDOM_POOL_SIZE
  ) {
    pool ??= randomPool = new Uint8Array(RANDOM_POOL_SIZE);
    crypto.getRandomValues(pool);
    randomPoolOffset = 0;
  }
  const i = randomPoolOffset;
  randomPoolOffset += RANDOM_BYTES;
  const hi = (pool[i] << 16) | (pool[i + 1] << 8) | pool[i + 2];
  const lo = (pool[i + 3] << 16) | (pool[i + 4] << 8) | pool[i + 5];
  return hi.toString(16).padStart(6, "0") + lo.toString(16).padStart(6, "0");
}

function isAlreadyExistsError(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === "EEXIST";
}
