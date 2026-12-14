/** The part of the plugin context the plugin uses. The host's `PluginContext` satisfies it, and so does the in-memory one in `core/testing`. */
export interface PluginContextLike {
  storage: Record<string, { get(id: string): Promise<unknown>; put(id: string, data: unknown): Promise<void> }>;
  /** Only with the `network:request` capability. */
  http?: { fetch(url: string, init?: RequestInit): Promise<Response> };
  log: {
    info(message: string, data?: unknown): void;
    warn(message: string, data?: unknown): void;
    error(message: string, data?: unknown): void;
  };
}
