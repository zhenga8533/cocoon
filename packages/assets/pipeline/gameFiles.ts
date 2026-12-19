import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";

export const ASSET_BASE_URL = "https://game-assets.clashofclans.com";

/**
 * Newer game versions pack most files into `base-attachments/<hash>.scattachment`. Each one is a
 * header naming the file it holds, then the file itself:
 *
 *   u32 version (1) · u32 header size · u32 path length · path ("source_assets:/sc/ui.sc") · padding
 */
const ATTACHMENT_DIR = "base-attachments/";
const SOURCE_PREFIX = "source_assets:/";
/** Enough of an attachment to hold its header. */
const HEADER_READ = 1024;
/** Attachment headers read at once while indexing. */
const CONCURRENCY = 32;

export class GameFileError extends Error {
  override name = "GameFileError";
}

/** The game path an attachment holds and where its contents start. */
export function parseAttachmentHeader(bytes: Uint8Array): { path: string; dataOffset: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 12 || view.getUint32(0, true) !== 1) {
    throw new GameFileError("not a version 1 attachment");
  }
  const dataOffset = view.getUint32(4, true);
  const pathLength = view.getUint32(8, true);
  if (12 + pathLength > Math.min(dataOffset, bytes.byteLength)) {
    throw new GameFileError("attachment header is cut short");
  }
  const source = new TextDecoder().decode(bytes.subarray(12, 12 + pathLength));
  if (!source.startsWith(SOURCE_PREFIX)) {
    throw new GameFileError(`unexpected attachment source "${source}"`);
  }
  return { path: source.slice(SOURCE_PREFIX.length), dataOffset };
}

const Manifest = z.looseObject({ files: z.array(z.looseObject({ file: z.string() })) });
const AttachmentIndex = z.record(z.string(), z.string());

type Fetch = (url: string, init?: { headers?: Record<string, string> }) => Promise<Response>;

/**
 * The files of one game version, by game path (`sc/ui.sc`), downloaded once into `cacheDir`.
 * A file the version lists is downloaded as is. Otherwise it is looked up among the version's
 * attachments, whose headers are indexed on first need (about 5,000 small range requests).
 */
export class GameFiles {
  private listed?: Promise<Set<string>>;
  private attachments?: Promise<Map<string, string>>;

  readonly fingerprint: string;
  private readonly cacheDir: string;
  private readonly fetchImpl: Fetch;
  private readonly log: (message: string) => void;

  constructor(
    fingerprint: string,
    cacheDir: string,
    fetchImpl: Fetch = fetch,
    log: (message: string) => void = console.log,
  ) {
    this.fingerprint = fingerprint;
    this.cacheDir = cacheDir;
    this.fetchImpl = fetchImpl;
    this.log = log;
  }

  private url(path: string) {
    return `${ASSET_BASE_URL}/${this.fingerprint}/${path}`;
  }

  private async download(path: string, range?: string): Promise<Uint8Array> {
    const response = await this.fetchImpl(
      this.url(path),
      range ? { headers: { range: `bytes=${range}` } } : undefined,
    );
    if (!response.ok) throw new GameFileError(`GET ${this.url(path)}: HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }

  /** The cached copy of `name`, or `make()` saved as it. */
  private async cached(name: string, make: () => Promise<Uint8Array>): Promise<Uint8Array> {
    const file = join(this.cacheDir, name);
    try {
      return new Uint8Array(await readFile(file));
    } catch {
      const bytes = await make();
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, bytes);
      return bytes;
    }
  }

  private listedFiles(): Promise<Set<string>> {
    this.listed ??= this.cached("fingerprint.json", () => this.download("fingerprint.json")).then(
      (bytes) => {
        const manifest = Manifest.parse(JSON.parse(new TextDecoder().decode(bytes)));
        return new Set(manifest.files.map((f) => f.file));
      },
    );
    return this.listed;
  }

  private attachmentIndex(): Promise<Map<string, string>> {
    this.attachments ??= this.cached("attachments.json", async () => {
      const files = [...(await this.listedFiles())].filter((f) => f.startsWith(ATTACHMENT_DIR));
      this.log(`Indexing ${files.length} attachments of ${this.fingerprint}`);
      const index: Record<string, string> = {};
      let next = 0;
      const worker = async () => {
        while (next < files.length) {
          const file = files[next++] as string;
          const header = await this.download(file, `0-${HEADER_READ - 1}`);
          index[parseAttachmentHeader(header).path] = file;
        }
      };
      await Promise.all(Array.from({ length: CONCURRENCY }, worker));
      return new TextEncoder().encode(JSON.stringify(index));
    }).then(
      (bytes) =>
        new Map(Object.entries(AttachmentIndex.parse(JSON.parse(new TextDecoder().decode(bytes))))),
    );
    return this.attachments;
  }

  /** The file at game path `path`, such as `sc/ui.sc`. */
  async get(path: string): Promise<Uint8Array> {
    return this.cached(path, async () => {
      if ((await this.listedFiles()).has(path)) {
        this.log(`Downloading ${this.url(path)}`);
        return this.download(path);
      }
      const attachment = (await this.attachmentIndex()).get(path);
      if (!attachment)
        throw new GameFileError(`${path} is not in game version ${this.fingerprint}`);
      this.log(`Downloading ${path} from ${this.url(attachment)}`);
      const bytes = await this.download(attachment);
      const header = parseAttachmentHeader(bytes);
      if (header.path !== path) throw new GameFileError(`${attachment} holds ${header.path}`);
      return bytes.slice(header.dataOffset);
    });
  }
}
