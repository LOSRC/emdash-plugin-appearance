/**
 * Test support, exported as `@losrc/emdash-plugin-appearance/core/testing`: a sample declaration and an
 * in-memory plugin context whose Google Fonts answers the test controls. None of it touches the network.
 */
import type { PluginContextLike } from './context';
import { OVERRIDES_ID, STORAGE_COLLECTION, type StoredAppearance } from './storage-keys';

export { sampleOptions } from './sample';

/** What a test says Google Fonts answers for a URL. */
export type FontsAnswer = { status: number } | Error | 'hang';

export interface MemoryContextOptions {
  /** Answers the font check. Without it the context has no network access (no `ctx.http`). */
  fonts?: (url: string) => FontsAnswer | Promise<FontsAnswer>;
}

export interface MemoryContext {
  ctx: PluginContextLike;
  /** The stored document, or null before the first save. */
  state(): StoredAppearance | null;
  /** Put a document in storage, as an earlier save would have. */
  seed(state: StoredAppearance): void;
  /** Every `info`, `warn` and `error` message logged, as `level: message`. */
  readonly logged: readonly string[];
  /** Every URL the plugin asked Google Fonts for. */
  readonly requests: readonly string[];
}

/** A plugin context held in memory: the plugin's storage, a log, and optionally an `http` that answers as the test says. */
export function createMemoryContext(options: MemoryContextOptions = {}): MemoryContext {
  const docs = new Map<string, unknown>();
  const logged: string[] = [];
  const requests: string[] = [];
  const record = (level: string) => (message: string, data?: unknown) => {
    logged.push(`${level}: ${message}${data === undefined ? '' : ` ${data instanceof Error ? data.message : JSON.stringify(data)}`}`);
  };
  const ctx: PluginContextLike = {
    storage: {
      [STORAGE_COLLECTION]: {
        async get(id) {
          return structuredClone(docs.get(id) ?? null);
        },
        async put(id, data) {
          docs.set(id, structuredClone(data));
        },
      },
    },
    log: { info: record('info'), warn: record('warn'), error: record('error') },
  };
  const answer = options.fonts;
  if (answer) {
    ctx.http = {
      async fetch(url, init) {
        requests.push(url);
        const result = await answer(url);
        if (result === 'hang') {
          // Never settles unless the caller aborts.
          return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)));
        }
        if (result instanceof Error) throw result;
        return new Response('', { status: result.status });
      },
    };
  }
  return {
    ctx,
    state: () => (docs.get(OVERRIDES_ID) as StoredAppearance | undefined) ?? null,
    seed: (state) => void docs.set(OVERRIDES_ID, structuredClone(state)),
    logged,
    requests,
  };
}
