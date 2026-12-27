import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { openDesktopStorage } from '@prompt-optimizer/core/node';
import { createDesktopBusinessServer } from '../src/desktop-business';
import { BusinessStage, businessOperations, createProductBusiness } from '@prompt-optimizer/core/bridge-protocol';
import { createDesktopRunRepository, DesktopRunRepositoryError } from '@prompt-optimizer/core';

describe('desktop business services against isolated real SQLite', () => {
  let directory: string;
  let host: ReturnType<typeof createDesktopBusinessServer>;
  let sourceId: string;
  let peer: Awaited<ReturnType<typeof openDesktopStorage>>;
  beforeEach(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    directory = await mkdtemp(join(tmpdir(), 'po-mcp-business-'));
    peer = await openDesktopStorage(directory);
    await peer.provider.setItem('sentinel', 'preserve-this-exact-value');
    host = createDesktopBusinessServer([{ label: 'Synthetic only', userDataPath: directory }]);
    sourceId = ((await host.call('po_sources_list', {}) as { sources: Array<{ sourceId: string }> }).sources[0]).sourceId;
  });
  afterEach(async () => {
    await host?.close(); await peer?.provider.close(); vi.restoreAllMocks();
    expect(dirname(resolve(directory))).toBe(resolve(tmpdir()));
    expect(basename(directory).startsWith('po-mcp-business-')).toBe(true);
    await rm(directory, { recursive: true, force: true });
  });
  const favorite = () => ({ title: 'MCP favorite', content: 'Summarize this text', tags: [], functionMode: 'basic', optimizationMode: 'system' });
  const query = (domain: string, operation: string, parameters: unknown[] = []) =>
    host.call('po_desktop_query', { sourceId, domain, operation, arguments: parameters }) as Promise<{ revision: string; result: unknown }>;
  const mutate = async (domain: string, operation: string, parameters: unknown[]) => host.call('po_desktop_mutate', {
    sourceId, domain, operation, arguments: parameters, expectedRevision: (await query('favorites', 'getFavorites')).revision,
    requestKey: crypto.randomUUID(),
  });

  it('every advertised operation resolves to a real product service method', async () => {
    const stage = new BusinessStage(new Map());
    for (const operation of businessOperations) expect(typeof (await stage.service(operation.domain))[operation.operation],
      `${operation.domain}.${operation.operation}`).toBe('function');
    const catalog = await host.call('po_desktop_catalog', {}) as { runKinds: string[]; runContracts: Record<string, { modelKeyField: string; required: string[]; optional: string[] }> };
    for (const kind of catalog.runKinds) {
      expect(catalog.runContracts[kind], `missing runContract for ${kind}`).toMatchObject({
        modelKeyField: expect.any(String),
        required: expect.any(Array),
        optional: expect.any(Array),
      });
    }
  });
  it('manages videoProviders and videoModels with redaction, cost estimation, and secret-preserving updates', async () => {
    const providers = (await query('videoProviders', 'getAllProviders')).result as Array<{ id: string }>;
    expect(providers.map(item => item.id)).toEqual(expect.arrayContaining(['ark', 'byteplus', 'minimax', 'minimax-intl']));
    const arkModels = (await query('videoProviders', 'getStaticModels', ['ark'])).result as Array<{ id: string; capabilities: unknown; params: unknown[] }>;
    expect(arkModels.length).toBeGreaterThan(0);
    expect(() => JSON.stringify(arkModels)).not.toThrow();
    expect(JSON.stringify(arkModels)).not.toContain('function');

    await mutate('videoModels', 'addConfig', [{
      id: 'ark-test',
      providerId: 'ark',
      name: 'Ark Test',
      modelId: 'doubao-seedance-2-0-fast-260128',
      baseURL: 'https://ark.cn-beijing.volces.com/api/v3',
      apiKey: 'synthetic-video-secret',
      enabled: true,
    }]);
    const list = (await query('videoModels', 'getEnabledConfigs')).result as Array<{ id: string; configured: boolean; baseURL: string }>;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'ark-test', configured: true });
    expect(JSON.stringify(list)).not.toContain('synthetic-video-secret');

    const redacted = (await query('videoModels', 'getConfig', ['ark-test'])).result as { apiKey: string; baseURL: string };
    expect(redacted.apiKey).toBe('[REDACTED]');
    expect(redacted.baseURL).toContain('[REDACTED]');

    const estimate = (await query('videoModels', 'estimateCost', ['ark-test', {
      params: { duration: 4, resolution: '480p', ratio: '16:9' },
      references: [],
    }])).result as { compatible: boolean; estimate: { amount: number; currency: string } | null };
    expect(estimate.compatible).toBe(true);
    expect(estimate.estimate?.currency).toBe('CNY');
    expect(estimate.estimate?.amount).toBeGreaterThan(0);

    await mutate('videoModels', 'updateConfig', ['ark-test', { name: 'Ark Renamed' }]);
    const storedAfterUpdate = JSON.parse((await peer.provider.getItem('pref:video-model/seedance'))!) as Array<{ id: string; name: string; apiKey: string }>;
    expect(storedAfterUpdate[0]).toMatchObject({ id: 'ark-test', name: 'Ark Renamed', apiKey: 'synthetic-video-secret' });

    await mutate('videoModels', 'setEnabled', ['ark-test', false]);
    expect((await query('videoModels', 'getEnabledConfigs')).result).toHaveLength(0);
    await mutate('videoModels', 'deleteConfig', ['ark-test']);
    expect((await query('videoModels', 'getAllConfigs')).result).toHaveLength(0);
  });
  it('cancels a provider video task whose id arrives after po_runs_cancel', async () => {
    const baseURL = 'https://ark.example.invalid/api/v3';
    await mutate('videoModels', 'addConfig', [{
      id: 'ark-late', providerId: 'ark', name: 'Late task', modelId: 'doubao-seedance-2-0-fast-260128',
      baseURL, apiKey: 'synthetic-video-secret', enabled: true,
    }]);
    let reply!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => { reply = resolve; });
    const send = vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(pending)
      .mockResolvedValue(new Response(null, { status: 204 }));
    const { runId } = await host.call('po_runs_start', {
      sourceId, requestKey: 'late-video', expectedRevision: (await query('favorites', 'getFavorites')).revision,
      input: { kind: 'video', request: { configId: 'ark-late', prompt: 'A slow pan' } },
    }) as { runId: string };
    const tasks = baseURL + '/contents/generations/tasks';
    await vi.waitFor(() => expect(send).toHaveBeenCalledWith(tasks, expect.objectContaining({ method: 'POST' })));
    await host.call('po_runs_cancel', { sourceId, runId });
    const terminal = { status: 'cancelled', error: { code: 'RUN_CANCELLED' } };
    await vi.waitFor(async () => expect(await host.call('po_runs_get', { sourceId, runId })).toMatchObject(terminal));
    reply(Response.json({ id: 'late-id' }));
    await vi.waitFor(() => expect(send.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      [tasks, 'POST'], [tasks + '/late-id', 'DELETE'],
    ]));
    expect(await host.call('po_runs_get', { sourceId, runId })).toMatchObject(terminal);
  });
  it.each(['success', 'failure', 'write conflict'])('honors a peer cancellation before the next owner poll (%s)', async outcome => {
    await mutate('videoModels', 'addConfig', [{
      id: 'peer-check', providerId: 'ark', name: 'Peer test', modelId: 'doubao-seedance-2-0-fast-260128',
      baseURL: 'https://ark.example.invalid/api/v3', apiKey: 'synthetic-video-secret', enabled: true,
    }]);
    const owner = createProductBusiness(peer.provider, sourceId, { owner: { id: process.pid + ':owner', isGone: () => false } });
    const repository = createDesktopRunRepository(peer.provider);
    let reply!: (response: Response) => void;
    const pending = new Promise<Response>(resolve => { reply = resolve; });
    const send = vi.spyOn(globalThis, 'fetch').mockReturnValue(pending);
    // Leave the owner's interval idle while both clients use real SQLite.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const request = { sourceId, requestKey: 'peer-check', expectedRevision: (await query('favorites', 'getFavorites')).revision,
        input: { kind: 'video-model-test', request: { configId: 'peer-check' } } };
      const { runId } = await owner.call('po_runs_start', request) as { runId: string };
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
      const cancel = () => host.call('po_runs_cancel', { sourceId, runId });
      let duringWrite: unknown;
      if (outcome === 'write conflict') {
        // The peer wins between the owner's read and its first attempt to commit.
        const write = peer.provider.compareAndSetItem.bind(peer.provider);
        vi.spyOn(peer.provider, 'compareAndSetItem').mockImplementationOnce(async (...args) => {
          duringWrite = await owner.call('po_runs_get', { runId });
          await cancel();
          return write(...args);
        });
      } else {
        await cancel();
        expect(await repository.get(runId)).toMatchObject({ status: 'running', cancelRequested: true });
      }
      reply(Response.json({ items: [] }, { status: outcome === 'failure' ? 400 : 200 }));
      await vi.waitFor(async () => expect((await repository.get(runId)).status).not.toBe('running'));
      const terminal = { status: 'cancelled', error: { code: 'RUN_CANCELLED' } };
      const stored = await repository.get(runId);
      expect(stored).toMatchObject(terminal);
      expect(stored.output).toBeUndefined();
      if (outcome === 'write conflict') expect(duringWrite).toMatchObject({ status: 'running' });
      expect(await host.call('po_runs_get', { sourceId, runId })).toMatchObject(terminal);
      expect(await owner.call('po_runs_start', request)).toMatchObject({ ...terminal, runId });
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      await owner.close();
    }
  });
  it.each(['result', 'peer cancellation', 'no room for error'])(
    'releases the persisted run when the store fills before completion (%s)', async scenario => {
      await mutate('videoModels', 'addConfig', [{
        id: 'full', providerId: 'ark', name: 'Full store', modelId: 'doubao-seedance-2-0-fast-260128',
        baseURL: 'https://ark.example.invalid/api/v3', apiKey: 'synthetic-video-secret', enabled: true,
      }]);
      const owner = createProductBusiness(peer.provider, sourceId, { owner: { id: process.pid + ':owner', isGone: () => false } });
      const repository = createDesktopRunRepository(peer.provider);
      const request = { sourceId, requestKey: 'full', expectedRevision: (await query('favorites', 'getFavorites')).revision,
        input: { kind: 'video-model-test', request: { configId: 'full' } } };
      const send = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
        // Fail the terminal write without allocating a 32 MiB SQLite fixture.
        const full = new DesktopRunRepositoryError('RUN_STORE_FULL');
        const write = vi.spyOn(peer.provider, 'compareAndSetItem').mockImplementationOnce(async () => {
          if (scenario === 'peer cancellation') {
            const [run] = await repository.list();
            await host.call('po_runs_cancel', { sourceId, runId: run.id });
          }
          throw full;
        });
        if (scenario === 'no room for error') write.mockRejectedValueOnce(full);
        return Response.json({ items: [] });
      });
      try {
        const { runId } = await owner.call('po_runs_start', request) as { runId: string };
        await vi.waitFor(async () => expect((await owner.call('po_runs_get', { runId }) as { status: string }).status).not.toBe('running'));
        const terminal = scenario === 'peer cancellation'
          ? { status: 'cancelled', error: { code: 'RUN_CANCELLED' } }
          : scenario === 'result' ? { status: 'failed', error: { code: 'RUN_STORE_FULL' } } : { status: 'failed' };
        const stored = await repository.get(runId);
        expect(stored).toMatchObject({ ...terminal, input: { request: { configId: 'full' } } });
        expect(stored.output).toBeUndefined();
        expect(await host.call('po_runs_get', { sourceId, runId })).toMatchObject(terminal);
        expect(await owner.call('po_runs_start', request)).toMatchObject({ ...terminal, runId });
        expect(send).toHaveBeenCalledTimes(1);
        await host.call('po_runs_delete', { sourceId, runId, expectedUpdatedAt: stored.updatedAt });
        await expect(repository.get(runId)).rejects.toMatchObject({ code: 'RUN_NOT_FOUND' });
      } finally { await owner.close(); }
    },
  );
  it('leaves the terminal revision intact if a peer cancellation loses the write race', async () => {
    const repository = createDesktopRunRepository(peer.provider);
    const run = await repository.create({ id: crypto.randomUUID(), requestKey: 'finished-first', requestHash: 'hash',
      ownerId: process.pid + ':owner', kind: 'test', status: 'running', createdAt: 10, updatedAt: 10, saved: false, input: {} });
    const other = createProductBusiness(peer.provider, sourceId, { owner: { id: 'peer', isGone: () => false } });
    try {
      const write = peer.provider.compareAndSetItem.bind(peer.provider);
      let finished = run;
      vi.spyOn(peer.provider, 'compareAndSetItem').mockImplementationOnce(async (...args) => {
        finished = await repository.update(run.id, { status: 'succeeded', output: 'done' });
        return write(...args);
      });
      const result = await other.call('po_runs_cancel', { runId: run.id });
      expect(result).toMatchObject({ status: 'succeeded', output: 'done' });
      expect(await repository.get(run.id)).toEqual(finished);
      await expect(other.call('po_runs_delete', { runId: run.id, expectedUpdatedAt: finished.updatedAt })).resolves.toEqual({ deleted: true });
    } finally {
      await other.close();
    }
  });
  it('skips outbound calls when video-understand is cancelled during template lookup', async () => {
    await mutate('models', 'addModel', ['vu-test', {
      id: 'vu-test', name: 'VU Test', enabled: true, providerId: 'openai-compatible', modelId: 'gpt-4o',
      providerMeta: { id: 'openai-compatible', requiresApiKey: false },
      modelMeta: { id: 'gpt-4o', providerId: 'openai-compatible', parameterDefinitions: [], capabilities: { supportsTools: false, supportsReasoning: false } },
      connectionConfig: { apiKey: 'synthetic-secret', baseURL: 'https://vu.example.invalid/v1' },
      paramOverrides: {},
    }]);
    let releaseTemplate!: () => void;
    const templateGate = new Promise<void>(resolve => { releaseTemplate = resolve; });
    const origService = BusinessStage.prototype.service;
    let templateRequested = false;
    vi.spyOn(BusinessStage.prototype, 'service').mockImplementation(async function (this: BusinessStage, domain: string) {
      if (domain === 'templates') {
        templateRequested = true;
        await templateGate;
      }
      return origService.call(this, domain);
    });
    const send = vi.spyOn(globalThis, 'fetch');
    const { runId } = await host.call('po_runs_start', {
      sourceId, requestKey: 'cancel-vu', expectedRevision: (await query('favorites', 'getFavorites')).revision,
      input: {
        kind: 'video-understand',
        request: { modelKey: 'vu-test', video: { kind: 'url', url: 'https://cdn.example.invalid/clip.mp4' } },
      },
    }) as { runId: string };
    await vi.waitFor(() => expect(templateRequested).toBe(true));
    await host.call('po_runs_cancel', { sourceId, runId });
    const terminal = { status: 'cancelled', error: { code: 'RUN_CANCELLED' } };
    await vi.waitFor(async () => expect(await host.call('po_runs_get', { sourceId, runId })).toMatchObject(terminal));
    releaseTemplate();
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(send).not.toHaveBeenCalled();
    expect(await host.call('po_runs_get', { sourceId, runId })).toMatchObject(terminal);
  });
  it('creates, finds and edits a favorite, replays a write without duplication, and rejects key reuse', async () => {
    const { revision } = await query('favorites', 'getFavorites');
    const request = { sourceId, domain: 'favorites', operation: 'addFavorite', arguments: [favorite()], expectedRevision: revision, requestKey: 'add-1' };
    const created = await host.call('po_desktop_mutate', request) as { result: string };
    expect(await host.call('po_desktop_mutate', request)).toEqual(created);
    expect((await query('favorites', 'getFavorites')).result).toHaveLength(1);
    expect((await query('favorites', 'getFavorite', [created.result])).result).toMatchObject(favorite());
    await expect(host.call('po_desktop_mutate', { ...request, arguments: [{ ...favorite(), title: 'changed' }] })).rejects.toMatchObject({ code: 'REQUEST_KEY_REUSED' });
    expect(await peer.provider.getItem('sentinel')).toBe('preserve-this-exact-value');
  });
  it('does not overwrite peer desktop edits after a stale revision or an in-flight conflict', async () => {
    const { revision } = await query('favorites', 'getFavorites');
    await peer.provider.setItem('favorites', '[]');
    await expect(host.call('po_desktop_mutate', { sourceId, domain: 'favorites', operation: 'addFavorite', arguments: [favorite()],
      expectedRevision: revision, requestKey: 'conflict' })).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    const stage = new BusinessStage(new Map(await peer.provider.getAllEntries()));
    await stage.invoke('favorites', 'addFavorite', [favorite()], 'write');
    await peer.provider.setItem('favorites', '[{"id":"desktop-won"}]');
    await expect(stage.commit(peer.provider)).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    expect(await peer.provider.getItem('favorites')).toBe('[{"id":"desktop-won"}]');
  });
  it('does not write when reading and does not create missing profiles', async () => {
    const before = await peer.provider.getAllEntries();
    await query('models', 'getAllModels'); await query('templates', 'listTemplates'); await query('contexts', 'list');
    expect(await peer.provider.getAllEntries()).toEqual(before);
    const missing = join(directory, 'missing');
    const other = createDesktopBusinessServer([{ label: 'Missing', userDataPath: missing }]);
    const listing = await other.call('po_sources_list', {}) as { sources: Array<{ sourceId: string }> };
    await expect(other.call('po_desktop_query', { sourceId: listing.sources[0].sourceId, domain: 'models', operation: 'getAllModels' }))
      .rejects.toMatchObject({ code: 'SOURCE_NOT_READY' });
    await mkdir(missing);
    await other.close();
  });
  it('rejects corrupt data without repairing or replacing it', async () => {
    await peer.provider.setItem('models', 'broken-secret-model-json');
    await expect(query('models', 'getAllModels')).rejects.toMatchObject({ code: 'SOURCE_DATA_INVALID' });
    expect(await peer.provider.getItem('models')).toBe('broken-secret-model-json');
  });
  it('lists external settings and keeps string settings readable', async () => {
    await peer.provider.setItem('pref:custom.value', JSON.stringify('some text'));
    expect((await query('settings', 'get', ['custom.value', null])).result).toBe('some text');
    expect((await query('settings', 'keys')).result).toContain('custom.value');
  });
  it('redacts scalar and JSON-encoded credentials in all configuration reads', async () => {
    await peer.provider.setItem('pref:custom.apiKey', JSON.stringify('synthetic-credential'));
    await peer.provider.setItem('pref:remote.config', JSON.stringify({ secretAccessKey: 'synthetic-credential', nested: { token: 'synthetic-credential' } }));
    expect(JSON.stringify((await query('settings', 'getAll')).result)).not.toContain('synthetic-credential');
    expect((await query('settings', 'get', ['custom.apiKey', null])).result).toBe('[REDACTED]');
  });
  it('refuses uncoordinated state replacement while a desktop renderer is active', async () => {
    await peer.provider.setItem('mcp:renderer:resources', JSON.stringify({ pid: process.pid, instanceId: crypto.randomUUID() }));
    await expect(mutate('variables', 'set', ['audience', 'must not replace live state'])).rejects.toMatchObject({ code: 'DESKTOP_STATE_IN_USE' });
    expect(await peer.provider.getItem('pref:variableManager.storage')).toBe(null);
    await expect(host.call('po_resources', { sourceId, operation: 'images.list', requestKey: 'list' }))
      .rejects.toMatchObject({ code: 'DESKTOP_RENDERER_REQUIRED' });
  });
  it('persists typed global variables and validated multi-message workspace snapshots', async () => {
    await mutate('variables', 'set', ['audience', 'A synthetic reader']);
    expect((await query('variables', 'get', ['audience'])).result).toBe('A synthetic reader');
    await expect(mutate('variables', 'set', ['1invalid', 'bad'])).rejects.toMatchObject({ code: 'INVALID_VARIABLE_NAME' });
    const data = { version: 1, sessions: { 'pro-multi': { optimizedPrompt: 'Edited prompt', conversationMessagesSnapshot: [{ id: 'message-1', role: 'user', content: 'Hello {{audience}}' }] } } };
    await mutate('workspaces', 'importData', [data]);
    expect((await query('workspaces', 'exportData')).result).toMatchObject(data);
    await mutate('variables', 'delete', ['audience']);
    expect((await query('variables', 'get', ['audience'])).result).toBe(null);
  });
  it('recovers runs from an exited process and preserves runs from a live PID', async () => {
    const repository = createDesktopRunRepository(peer.provider);
    const child = spawnSync(process.execPath, ['-e', ''], { windowsHide: true });
    expect(child.status).toBe(0);
    const run = { id: crypto.randomUUID(), requestKey: 'alive', requestHash: 'hash', ownerId: process.pid + ':peer',
      kind: 'test', status: 'running' as const, createdAt: 10, updatedAt: 10, saved: false, input: {} };
    const gone = { ...run, id: crypto.randomUUID(), requestKey: 'gone', ownerId: child.pid + ':old' };
    await repository.create(run);
    await repository.create(gone);
    await host.call('po_runs_list', { sourceId });
    expect(await repository.get(run.id)).toEqual(run);
    expect(await repository.get(gone.id)).toMatchObject({ status: 'interrupted', error: { code: 'RUN_INTERRUPTED' } });
  });
  it.each(['before snapshot', 'after snapshot', 'unrelated write'])('keeps concurrent history saves idempotent (%s)', async timing => {
    const repository = createDesktopRunRepository(peer.provider);
    const run = await repository.create({
      id: crypto.randomUUID(), requestKey: 'optimize', requestHash: 'hash', ownerId: 'finished',
      kind: 'optimize', status: 'succeeded', createdAt: 10, updatedAt: 10, saved: false,
      input: { request: { originalPrompt: 'Original', modelKey: 'test' } }, output: 'Improved',
    });
    const client = createProductBusiness(peer.provider, sourceId, { owner: { id: 'peer', isGone: () => false } });
    const request = { sourceId, runId: run.id, target: 'history' };
    const read = peer.provider.getAllEntries.bind(peer.provider);
    let winner: unknown;
    vi.spyOn(peer.provider, 'getAllEntries').mockImplementationOnce(async () => {
      const snapshot = timing === 'before snapshot' ? undefined : await read();
      if (timing === 'unrelated write') {
        await repository.create({ ...run, id: crypto.randomUUID(), requestKey: 'unrelated' });
      } else {
        winner = await host.call('po_runs_save', request);
      }
      return snapshot ?? read();
    });
    try {
      const save = client.call('po_runs_save', request);
      if (timing === 'unrelated write') {
        await expect(save).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
        expect(await repository.get(run.id)).toEqual(run);
        expect((await query('history', 'getRecords')).result).toEqual([]);
      } else {
        const saved = await save;
        expect(saved).toEqual(winner);
        expect(await host.call('po_runs_save', request)).toEqual(winner);
        expect((await query('history', 'getRecords')).result).toEqual([
          expect.objectContaining({ optimizedPrompt: 'Improved', metadata: expect.objectContaining({ desktopRunId: run.id }) }),
        ]);
      }
    } finally { await client.close(); }
  });
  it('archives survive export/import, refuses stale deletion and never revives a tombstone', async () => {
    const repository = createDesktopRunRepository(peer.provider);
    const run = { id: crypto.randomUUID(), requestKey: 'repo-fixture', requestHash: 'hash', ownerId: '0:fixture',
      kind: 'test', status: 'succeeded' as const, createdAt: 1700000000000, updatedAt: 1700000000000, saved: true, input: {}, output: 'Complete' };
    await repository.create(run);
    const backup = await repository.exportData();
    expect(await repository.validateData(backup)).toBe(true);
    await repository.importData(backup);
    expect((await repository.list()).length).toBe(1);
    const data = JSON.parse((await query('data', 'exportAllData')).result as string);
    expect(data.data.desktopRuns).toBeUndefined();
    expect(data.data.savedComparisons).toBeUndefined();
    await expect(repository.delete(run.id, 0)).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
    await repository.delete(run.id, run.updatedAt);
    expect(await repository.validateData(backup)).toBe(false);
    await expect(repository.create(run)).rejects.toMatchObject({ code: 'RUN_DELETED' });
    expect((await repository.exportData()).runs[0]).toMatchObject({ deleted: true, input: null });
  });
  it('cancels a running run even when writing cancelRequested hits RUN_STORE_FULL', async () => {
    const repository = createDesktopRunRepository(peer.provider);
    const run = await repository.create({
      id: crypto.randomUUID(), requestKey: 'cancel-full', requestHash: 'hash', ownerId: process.pid + ':owner',
      kind: 'test', status: 'running', createdAt: 10, updatedAt: 10, saved: false, input: {}, partial: '', reasoning: '',
    });
    const client = createProductBusiness(peer.provider, sourceId, { owner: { id: 'peer', isGone: () => false } });
    const full = new DesktopRunRepositoryError('RUN_STORE_FULL');
    vi.spyOn(peer.provider, 'compareAndSetItem').mockRejectedValueOnce(full);
    try {
      const cancelled = await client.call('po_runs_cancel', { sourceId, runId: run.id }) as { cancelRequested?: boolean; partial?: string; reasoning?: string };
      expect(cancelled.cancelRequested).toBe(true);
      expect(cancelled.partial).toBeUndefined();
      expect(cancelled.reasoning).toBeUndefined();
    } finally { await client.close(); }
  });
  it.each(['archive', 'history'] as const)('keeps concurrent archive saves idempotent against %s wins without bumping updatedAt', async winnerTarget => {
    const repository = createDesktopRunRepository(peer.provider);
    const run = await repository.create({
      id: crypto.randomUUID(), requestKey: 'save-race-' + winnerTarget, requestHash: 'hash', ownerId: 'finished',
      kind: 'optimize', status: 'succeeded', createdAt: 10, updatedAt: 10, saved: false,
      input: { request: { originalPrompt: 'Original', modelKey: 'test' } }, output: 'Improved',
    });
    const client = createProductBusiness(peer.provider, sourceId, { owner: { id: 'peer', isGone: () => false } });
    let winner!: { updatedAt: number; historyChainId?: string };
    const origCas = peer.provider.compareAndSetItem.bind(peer.provider);
    vi.spyOn(peer.provider, 'compareAndSetItem').mockImplementationOnce(async (...args) => {
      winner = await host.call('po_runs_save', { sourceId, runId: run.id, target: winnerTarget }) as { updatedAt: number; historyChainId?: string };
      return origCas(...args);
    });
    try {
      const saved = await client.call('po_runs_save', { sourceId, runId: run.id, target: 'archive' }) as { updatedAt: number; historyChainId?: string };
      expect(saved.updatedAt).toBe(winner.updatedAt);
      if (winnerTarget === 'history') expect(saved.historyChainId).toBe(winner.historyChainId);
      await expect(host.call('po_runs_delete', { sourceId, runId: run.id, expectedUpdatedAt: winner.updatedAt })).resolves.toEqual({ deleted: true });
    } finally { await client.close(); }
  });
  it.each(['same payload', 'reused key', 'unrelated write'] as const)('handles concurrent po_desktop_mutate commits (%s)', async scenario => {
    const { revision } = await query('favorites', 'getFavorites');
    const requestKey = 'concurrent-mutate-' + scenario;
    const baseRequest = {
      sourceId, domain: 'favorites', operation: 'addFavorite',
      arguments: [favorite()], expectedRevision: revision, requestKey,
    };
    const peerClient = createProductBusiness(peer.provider, sourceId, { owner: { id: 'peer', isGone: () => false } });
    let winner: unknown;
    const origCommit = BusinessStage.prototype.commit;
    vi.spyOn(BusinessStage.prototype, 'commit').mockImplementationOnce(async function (this: BusinessStage, ...args) {
      if (scenario === 'unrelated write') {
        await host.call('po_desktop_mutate', { ...baseRequest, requestKey: 'other-key-' + crypto.randomUUID() });
      } else {
        winner = await host.call('po_desktop_mutate', baseRequest);
      }
      return origCommit.apply(this, args);
    });
    try {
      const secondCall = peerClient.call('po_desktop_mutate', scenario === 'reused key'
        ? { ...baseRequest, arguments: [{ ...favorite(), title: 'Different title' }] }
        : baseRequest);
      if (scenario === 'same payload') {
        expect(await secondCall).toEqual(winner);
        expect((await query('favorites', 'getFavorites')).result).toHaveLength(1);
      } else if (scenario === 'reused key') {
        await expect(secondCall).rejects.toMatchObject({ code: 'REQUEST_KEY_REUSED' });
        expect((await query('favorites', 'getFavorites')).result).toHaveLength(1);
      } else {
        await expect(secondCall).rejects.toMatchObject({ code: 'REVISION_CONFLICT' });
        expect((await query('favorites', 'getFavorites')).result).toHaveLength(1);
      }
    } finally { await peerClient.close(); }
  });
});
