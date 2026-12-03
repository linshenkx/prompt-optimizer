import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { version } from '../package.json';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema, type Tool } from '@modelcontextprotocol/sdk/types.js';
import {
  assertJson, BrowserBridgeError, BUSINESS_ERROR_HINTS, productBusinessCatalog, publicBrowserError, type BrowserAccess,
} from '@prompt-optimizer/core/bridge-protocol';
import { createBrowserTransport } from './browser-transport.js';
import { browserSourceId, createBrowserRegistry } from './browser-source-registry.js';
import { createDesktopBusinessServer, desktopBusinessTools } from './desktop-business.js';
import type { DesktopProfile } from './desktop-router.js';
import { transferResourceFile, writeCredentialExport } from './desktop-business-resources.js';

type Access = 'read' | 'write';
type Connection = { sourceId: string; kind: 'desktop' | 'browser'; access: Access };
type BrowserSource = ReturnType<ReturnType<typeof createBrowserTransport>['listSources']>['sources'][number];
const text = { type: 'string', minLength: 1 };
const access = { type: 'string', enum: ['read', 'write'] };
const businessNames: Record<string, string> = {
  po_query: 'po_desktop_query', po_mutate: 'po_desktop_mutate',
};
const readTools = new Set(['po_query', 'po_runs_get', 'po_runs_list']);

export function defaultDesktopProfile(): DesktopProfile {
  const home = homedir();
  const appData = process.platform === 'win32' ? process.env.APPDATA || join(home, 'AppData', 'Roaming')
    : process.platform === 'darwin' ? join(home, 'Library', 'Application Support')
    : process.env.XDG_CONFIG_HOME || join(home, '.config');
  return { label: 'Desktop', userDataPath: join(appData, '@prompt-optimizer', 'desktop') };
}

function tool(name: string, description: string, properties: Record<string, object>, required: string[] = []): Tool {
  return { name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false } };
}

const PRODUCT_SERVER_INSTRUCTIONS = [
  'Prompt Optimizer MCP connects to the user\'s existing desktop or authorized browser workspace so you can reuse saved models, favorites, templates, variables, history, and multimodal tools.',
  'Workflow: (1) Call po_sources_list if choosing among sources, or call po_sources_open directly (omit sourceId for the default desktop source; pass access: "write" for mutations and model runs, or "read" for inspection). If a browser source is new or offline, call po_sources_authorize and ask the user to approve the link in that browser profile. (2) Call po_catalog (without connectionId) to inspect domains, positional arguments, and runContracts.',
  'Models & assets: Query models.getEnabledModels to get saved config IDs for modelKey. To target a different model under the same provider config (discovered via a model-list run), format modelKey as "text-selection:v1:" + encodeURIComponent(JSON.stringify([configId, modelId])). Query assets.listAssets / listAssetVersions / getAssetVersion to reference exact favorite versions.',
  'Concurrency & async runs: Pass the latest top-level revision as expectedRevision and a unique requestKey to po_mutate and po_runs_start. Poll po_runs_get(connectionId, runId) until a terminal status (succeeded, failed, cancelled, interrupted). For test-batch (2-4 candidates), check each candidate\'s status and preserve raw outputs. Persist results explicitly via po_runs_save (use target: "history" for optimize/iterate) or po_mutate into favorites. Close the session with po_sources_close when finished.',
  'Safety: Config reads mask secrets; never write back masked placeholders.',
].join('\n');

const PRODUCT_ERROR_HINTS: Readonly<Record<string, string>> = {
  ...BUSINESS_ERROR_HINTS,
  BUSINESS_ACCESS_REQUIRED: 'Write access is required. Open a write connection with po_sources_open({ access: "write" }) (for browser sources, authorize with access: "write" first).',
  ACCESS_MISMATCH: 'Source is already open with a different access mode. Call po_sources_close on the existing connection first, then call po_sources_open with the desired access ("read" or "write").',
  SOURCE_NOT_FOUND: 'Unknown sourceId. Call po_sources_list to inspect available sources, or omit sourceId in po_sources_open to use defaultSourceId.',
  SOURCE_OFFLINE: 'Browser source is offline. Call po_sources_authorize with its sourceId and approve the link in that browser profile.',
  SOURCE_CLOSING: 'The MCP session is closing; active runs are cancelled when the MCP stdio client disconnects. Keep the client connected while polling po_runs_get until a terminal status.',
  CONNECTION_CLOSED: 'Invalid or closed connectionId. Call po_sources_open to obtain an active connectionId.',
};

export function createProductServer(
  profiles: DesktopProfile[] = [defaultDesktopProfile()],
  productUrl?: string,
) {
  const registry = createBrowserRegistry(join(dirname(defaultDesktopProfile().userDataPath), 'mcp-browser-sources-v1'));
  const browser = createBrowserTransport({ rememberSource: registry.remember });
  const desktop = createDesktopBusinessServer(profiles);
  const connections = new Map<string, Connection>();
  const businessTools = desktopBusinessTools.filter(spec => 'sourceId' in (spec.inputSchema.properties ?? {}));
  const tools = [
    tool('po_sources_list', 'List configured desktop sources and previously authorized browser sources, including offline ones. Returned desktop and remembered browser sourceIds are stable across restarts; defaultSourceId can also be opened directly by omitting sourceId in po_sources_open. For a new browser source, ask for the product URL and use po_sources_authorize.', {}),
    tool('po_sources_authorize', 'Create a one-use link. Use sourceId to reconnect a remembered browser profile, or productUrl to add a profile. With neither, use the configured web default. If several profiles match, select one by sourceId. Open the link in that profile and approve.', { sourceId: text, productUrl: text, access }),
    tool('po_sources_open', 'Open the selected sourceId, or omit sourceId to open defaultSourceId. Pass access: "write" for mutations and model runs (po_mutate, po_runs_start/save/cancel/delete, po_resources, po_data_export_file), or "read" for read-only inspection. Returns connectionId used by all product tools. A requested permission never exceeds page authorization.', { sourceId: text, access }),
    tool('po_sources_close', 'Close the connection. The source can be reopened while it remains available.', { connectionId: text }, ['connectionId']),
    tool('po_catalog', 'Discover the shared product operations and kinds of model runs for desktop and browser sources.', { domain: text }),
    ...businessTools.map(spec => {
      const fields = { ...spec.inputSchema.properties };
      delete fields.sourceId;
      const name = Object.keys(businessNames).find(alias => businessNames[alias] === spec.name) ?? spec.name;
      const description = spec.description?.replaceAll('desktop', 'product').replaceAll('Desktop', 'Product')
        .replace('Windows product must be running this version. ', '')
        .replace('network requests use the local Node runtime, not Electron proxy settings.', 'network requests use the connected source.');
      return { ...spec, name, description, inputSchema: { ...spec.inputSchema, properties: { ...fields, connectionId: text },
        required: [...(spec.inputSchema.required ?? []).filter(key => key !== 'sourceId'), 'connectionId'] } };
    }),
  ];
  const byName = new Map(tools.map(spec => [spec.name, spec]));

  async function listSources() {
    const [configured, remembered] = await Promise.all([
      desktop.call('po_sources_list', {}) as Promise<{ sources: Array<{ sourceId: string; label: string }> }>,
      registry.list(),
    ]);
    const desktopSources = configured.sources.map(source => ({ ...source, kind: 'desktop' as const, authorizedAccess: 'write' as const }));
    const browserSources = new Map<string, BrowserSource>();
    for (const source of browser.listSources().sources) {
      const key = browserSourceId(source);
      const previous = browserSources.get(key);
      if (!previous || (previous.authorizedAccess !== 'business' && source.authorizedAccess === 'business')) browserSources.set(key, source);
    }
    const online = [...browserSources.entries()].map(([sourceId, source]) => ({
      ...source, sourceId, authorizedAccess: source.authorizedAccess === 'business' ? 'write' as const : 'read' as const,
    }));
    const offline = remembered.sources.map(source => ({
      ...source, sourceId: browserSourceId(source), kind: 'browser' as const, availability: 'offline' as const,
      readiness: 'authorization-required' as const,
    })).filter(source => !browserSources.has(source.sourceId));
    const webSources = [...online, ...offline];
    const matches = productUrl ? webSources.filter(source => source.origin === new URL(productUrl).origin) : [];
    const defaultSourceId = productUrl ? (matches.length === 1 ? matches[0].sourceId : undefined) : desktopSources[0]?.sourceId;
    return { browserSources, result: {
      sources: [...desktopSources, ...webSources], defaultSourceId, defaultProductUrl: productUrl,
      browserRegistryAvailable: remembered.browserRegistryAvailable,
      ...(productUrl && matches.length > 1 ? { defaultSourceReason: 'SOURCE_AMBIGUOUS' } : {}),
    } };
  }

  function connection(connectionId: unknown) {
    if (typeof connectionId !== 'string') throw new BrowserBridgeError('INVALID_INPUT');
    const selected = connections.get(connectionId);
    if (!selected || (selected.kind === 'browser' && !browser.hasConnection(connectionId))) {
      connections.delete(connectionId);
      throw new BrowserBridgeError('CONNECTION_CLOSED');
    }
    return selected;
  }

  async function call(name: string, input: Record<string, unknown> = {}): Promise<unknown> {
    assertJson(input);
    const spec = byName.get(name);
    if (!spec) throw new BrowserBridgeError('UNKNOWN_TOOL');
    const { properties = {}, required = [] } = spec.inputSchema;
    if (Object.keys(input).some(key => !Object.hasOwn(properties, key)) || required.some(key => !Object.hasOwn(input, key))) {
      throw new BrowserBridgeError('INVALID_INPUT');
    }
    const { connectionId, ...fields } = input;
    if ((input.access !== undefined && input.access !== 'read' && input.access !== 'write') ||
      ['sourceId', 'productUrl', 'connectionId', 'domain', 'operation', 'requestKey', 'expectedRevision', 'runId'].some(key =>
        input[key] !== undefined && (typeof input[key] !== 'string' || !(input[key] as string).trim())) ||
      (input.savedOnly !== undefined && typeof input.savedOnly !== 'boolean') ||
      (input.arguments !== undefined && !Array.isArray(input.arguments))) throw new BrowserBridgeError('INVALID_INPUT');
    switch (name) {
      case 'po_sources_list': return (await listSources()).result;
      case 'po_sources_authorize': {
        const permission = input.access === 'read' ? 'read' : 'business';
        if (input.sourceId && input.productUrl) throw new BrowserBridgeError('INVALID_INPUT');
        if (typeof input.productUrl === 'string') return browser.authorize(input.productUrl, permission);
        if (!input.sourceId && !productUrl) throw new BrowserBridgeError('PRODUCT_URL_REQUIRED');
        const { result } = await listSources();
        if (!input.sourceId && result.defaultSourceReason) throw new BrowserBridgeError('SOURCE_AMBIGUOUS');
        const selected = input.sourceId ?? result.defaultSourceId;
        if (!selected && productUrl) return browser.authorize(productUrl, permission);
        const source = result.sources.find(item => item.sourceId === selected);
        if (source?.kind !== 'browser') throw new BrowserBridgeError('SOURCE_NOT_FOUND');
        return { ...await browser.authorize(source.productUrl, permission, source),
          sourceId: source.sourceId, browser: source.browser, label: source.label };
      }
      case 'po_catalog': return productBusinessCatalog(input.domain);
      case 'po_sources_open': {
        const { browserSources, result: listed } = await listSources();
        const sourceId = input.sourceId ?? listed.defaultSourceId;
        if (!sourceId) throw new BrowserBridgeError(listed.defaultSourceReason ?? 'SOURCE_NOT_READY');
        const source = listed.sources.find(item => item.sourceId === sourceId);
        if (!source) throw new BrowserBridgeError('SOURCE_NOT_FOUND');
        if (source.kind === 'browser' && source.availability === 'offline') throw new BrowserBridgeError('SOURCE_OFFLINE');
        const permission = (input.access ?? source.authorizedAccess) as Access;
        if (permission === 'write' && source.authorizedAccess !== 'write') throw new BrowserBridgeError('BUSINESS_ACCESS_REQUIRED');
        let opened: { connectionId: string };
        if (source.kind === 'desktop') {
          opened = await desktop.openSource(source.sourceId, permission);
        } else {
          const access = (permission === 'write' ? 'business' : 'read') satisfies BrowserAccess;
          opened = await browser.open(browserSources.get(source.sourceId)!.sourceId, access) as { connectionId: string };
        }
        const current = connections.get(opened.connectionId);
        if (current && current.access !== permission) throw new BrowserBridgeError('ACCESS_MISMATCH');
        connections.set(opened.connectionId, { sourceId: source.sourceId, kind: source.kind, access: permission });
        return { source, connectionId: opened.connectionId, access: permission };
      }
      case 'po_sources_close': {
        const selected = connection(connectionId);
        connections.delete(connectionId as string);
        if (selected.kind === 'browser') await browser.close(connectionId as string);
        else await desktop.closeSource(connectionId as string);
        return { closed: true };
      }
    }
    const selected = connection(connectionId);
    if (selected.access === 'read' && !readTools.has(name)) throw new BrowserBridgeError('BUSINESS_ACCESS_REQUIRED');
    const method = businessNames[name] ?? name;
    if (selected.kind === 'desktop') {
      return desktop.call(method, { ...fields, sourceId: selected.sourceId }, selected.access === 'read' ? connectionId as string : undefined);
    }
    const request = (args: Record<string, unknown>) => browser.call(connectionId as string, 'product', { name: method, args });
    if (method === 'po_resources') return transferResourceFile(fields, (operation, args) =>
      request({ operation, ...args, includeCredentials: fields.includeCredentials, requestKey: fields.requestKey }) as Promise<Record<string, unknown>>);
    if (method === 'po_data_export_file') return writeCredentialExport(fields, () => request({ includeCredentials: true }));
    return request(fields);
  }

  const server = new Server(
    { name: 'prompt-optimizer', version },
    { capabilities: { tools: {} }, instructions: PRODUCT_SERVER_INSTRUCTIONS },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  server.setRequestHandler(CallToolRequestSchema, async request => {
    try {
      const payload = await call(request.params.name, request.params.arguments ?? {}) as Record<string, unknown>;
      return { structuredContent: payload, content: [{ type: 'text', text: JSON.stringify(payload) }] };
    } catch (error) {
      const code = publicBrowserError(error);
      const message = PRODUCT_ERROR_HINTS[code];
      const payload = { error: { code, ...(message ? { message } : {}) } };
      return { isError: true, structuredContent: payload, content: [{ type: 'text', text: JSON.stringify(payload) }] };
    }
  });
  return { server, call, close: async () => {
    connections.clear();
    await Promise.all([desktop.close(), browser.dispose()]);
  } };
}

export async function startProductStdio(profiles: DesktopProfile[], productUrl?: string) {
  const instance = createProductServer(profiles.length ? profiles : undefined, productUrl);
  let closing: Promise<void> | undefined;
  const close = () => closing ??= (async () => {
    process.stdin.off('end', onClose);
    process.stdin.off('close', onClose);
    process.off('SIGINT', onClose);
    process.off('SIGTERM', onClose);
    try { await instance.close(); }
    finally { await instance.server.close(); process.stdin.destroy(); }
  })();
  const onClose = () => { void close().catch(() => { process.exitCode = 1; }); };
  process.stdin.once('end', onClose);
  process.stdin.once('close', onClose);
  process.once('SIGINT', onClose);
  process.once('SIGTERM', onClose);
  instance.server.onclose = onClose;
  try { await instance.server.connect(new StdioServerTransport()); }
  catch (error) { await close(); throw error; }
  return { ...instance, close };
}
