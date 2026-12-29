import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, writeFile, rm, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport, DEFAULT_INHERITED_ENV_VARS } from '@modelcontextprotocol/sdk/client/stdio.js';
import { openDesktopStorage } from '@prompt-optimizer/core/node';

const cli = fileURLToPath(new URL('../bin/prompt-optimizer-product-mcp.cjs', import.meta.url));
const credential = 'SYNTHETIC_BUSINESS_SECRET_NEVER_RETURN';
const evaluation = { score: { overall: 88, dimensions: [{ name: 'Clarity', score: 88 }] }, improvements: ['State the expected output'], summary: 'Clear synthetic test', patchPlan: [] };

test('independent desktop stdio: favorite → optimization → test → evaluation → save → reopen, cancellation and redaction', { timeout: 120000 }, async context => {
  const root = await mkdtemp(join(tmpdir(), 'po-mcp-business-stdio-'));
  const profiles = await openDesktopStorage(root);
  let evaluate = false;
  let hold = false;
  let fail = false;
  const requests = [];
  const endpoint = createServer(async (request, response) => {
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const bytes = Buffer.concat(chunks).toString('utf8');
      const body = bytes ? JSON.parse(bytes) : {};
      requests.push(body);
      assert.equal(request.headers.authorization, `Bearer ${credential}`);
      if (request.url === '/v1/models') {
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ object: 'list', data: [{ id: 'fixture-model', object: 'model' }] })); return;
      }
      if (request.url === '/ark/contents/generations/tasks?page_size=1' && request.method === 'GET') {
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ items: [] })); return;
      }
      if (request.url === '/ark/contents/generations/tasks' && request.method === 'POST') {
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ id: 'vid-task-1' })); return;
      }
      if (request.url === '/ark/contents/generations/tasks/vid-task-1' && request.method === 'GET') {
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
          id: 'vid-task-1', status: 'succeeded',
          content: { video_url: 'https://video.example.invalid/out.mp4' },
          usage: { completion_tokens: 1000, total_tokens: 1000 },
        })); return;
      }
      if (fail) {
        response.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: credential } }));
        return;
      }
      const isVideoUnderstand = Array.isArray(body.messages) && body.messages.some(m =>
        Array.isArray(m.content) && m.content.some(part => part.type === 'video_url'));
      const answer = evaluate ? JSON.stringify(evaluation)
        : isVideoUnderstand ? JSON.stringify({ prompt: 'A cat leaps onto a wooden desk in warm morning light.' })
        : hold ? 'partial retained' : 'Synthetic optimized prompt';
      if (!body.stream) {
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ id: 'fixture', model: body.model,
          choices: [{ index: 0, message: { role: 'assistant', content: answer }, finish_reason: 'stop' }] })); return;
      }
      response.writeHead(200, { 'content-type': 'text/event-stream' });
    if (body.tools?.length) {
      for (const tool_calls of [
        [{ index: 0, id: 'a', type: 'function', function: { name: 'lookup', arguments: '{"id":' } },
          { index: 1, id: 'b', type: 'function', function: { name: 'lookup', arguments: '{"id":2}' } }],
        [{ index: 0, function: { arguments: '1}' } }],
      ]) {
        response.write('data: ' + JSON.stringify({ id: 'fixture', model: body.model, choices: [{ index: 0, delta: { tool_calls } }] }) + '\n\n');
      }
      response.end('data: [DONE]\n\n');
      return;
    }
      response.write('data: ' + JSON.stringify({ id: 'fixture', model: body.model, choices: [{ index: 0, delta: { content: answer } }] }) + '\n\n');
      if (!hold) response.end('data: [DONE]\n\n');
    } catch { response.destroy(); }
  });
  endpoint.listen(0, '127.0.0.1'); await once(endpoint, 'listening');
  const origin = `http://127.0.0.1:${endpoint.address().port}`;
  await profiles.provider.setItem('models', JSON.stringify({ fixture: {
    id: 'fixture', name: 'Isolated model', enabled: true, providerId: 'openai-compatible', modelId: 'fixture-model',
    providerMeta: { id: 'openai-compatible', requiresApiKey: false },
    modelMeta: { id: 'fixture-model', providerId: 'openai-compatible', parameterDefinitions: [], capabilities: { supportsTools: true, supportsReasoning: false } },
    connectionConfig: { apiKey: credential, baseURL: origin + '/v1' }, paramOverrides: {},
  } }));
  await profiles.provider.setItem('unrelated-existing-data', 'must stay exact');
  const modelConfigs = JSON.parse(await profiles.provider.getItem('models'));
  modelConfigs.second = { ...modelConfigs.fixture, id: 'second', name: 'Second isolated model', modelId: 'fixture-second',
    modelMeta: { ...modelConfigs.fixture.modelMeta, id: 'fixture-second' } };
  modelConfigs['chatgpt-subscription:acct-1'] = {
    id: 'chatgpt-subscription:acct-1', name: 'ChatGPT Subscription', enabled: true,
    providerId: 'chatgpt-subscription', modelId: 'gpt-5',
    providerMeta: { id: 'chatgpt-subscription', requiresApiKey: false },
    modelMeta: { id: 'gpt-5', providerId: 'chatgpt-subscription', parameterDefinitions: [], capabilities: { supportsTools: false, supportsReasoning: false } },
    connectionConfig: { subscriptionRef: 'acct-1' }, paramOverrides: {},
  };
  await profiles.provider.setItem('models', JSON.stringify(modelConfigs));
  const guard = join(root, 'loopback.cjs');
  await writeFile(guard, `const original = global.fetch; global.fetch = (input, options) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin !== ${JSON.stringify(origin)}) throw new Error('Only isolated loopback traffic is allowed');
    return original(input, { ...options, redirect: 'error' });
  };`);
  const env = Object.fromEntries(DEFAULT_INHERITED_ENV_VARS.map(key => [key, '']));
  Object.assign(env, { PATH: dirname(process.execPath), SYSTEMROOT: process.env.SYSTEMROOT ?? 'C:\\Windows',
    APPDATA: root, LOCALAPPDATA: root, USERPROFILE: root, HOME: root, TEMP: root, TMP: root, NODE_OPTIONS: '' });
  let client;
  let transport;
  let diagnostics = '';
  const connect = async () => {
    client = new Client({ name: 'Codex desktop business acceptance', version: '1' });
    transport = new StdioClientTransport({ command: process.execPath, args: ['--require', guard, cli, `--desktop-profile=${root}`], env, stderr: 'pipe' });
    transport.stderr?.on('data', bytes => { diagnostics += bytes.toString(); });
    await client.connect(transport);
    assert.equal(client.getServerVersion().name, 'prompt-optimizer');
    return (await call('po_sources_open', { access: 'write' })).connectionId;
  };
  const call = async (name, args = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const payload = result.structuredContent ?? JSON.parse(result.content[0].text);
    assert.equal(JSON.stringify(payload).includes(credential), false, `credential escaped ${name}`);
    return result.isError ? { failed: true, ...payload } : payload;
  };
  context.after(async () => {
    await client?.close(); await transport?.close();
    endpoint.closeAllConnections(); await new Promise(resolve => endpoint.close(resolve));
    await profiles.provider.close();
    const target = await realpath(root);
    assert.equal(dirname(target), await realpath(tmpdir()));
    assert.ok(basename(target).startsWith('po-mcp-business-stdio-'));
    await rm(target, { force: true, recursive: true });
  });
  let connectionId = await connect();
  const tools = (await client.listTools()).tools.map(tool => tool.name);
  assert.ok(tools.includes('po_mutate')); assert.ok(tools.includes('po_runs_start'));
  const query = (domain, operation, args = []) => call('po_query', { connectionId, domain, operation, arguments: args });
  const mutate = async (domain, operation, args, key) => {
    const { revision } = await query('favorites', 'getFavorites');
    const result = await call('po_mutate', { connectionId, domain, operation, arguments: args, expectedRevision: revision, requestKey: key });
    assert.equal(result.failed, undefined, JSON.stringify(result)); return result;
  };
  const created = await mutate('favorites', 'addFavorite', [{ title: 'Codex created favorite', content: 'Summarize the supplied text',
    tags: ['codex'], functionMode: 'basic', optimizationMode: 'system' }], 'create-favorite');
  const found = await query('favorites', 'searchFavorites', ['Codex created']);
  assert.equal(found.result[0].id, created.result);
  const assets = await query('assets', 'listAssets');
  const asset = assets.result.items.find(item => item.favoriteId === created.result);
  assert.ok(asset);
  const source = { favoriteId: asset.favoriteId, assetId: asset.assetId, versionId: asset.currentVersionId, expectedRevision: asset.revision };
  const templates = await query('templates', 'listTemplatesByType', ['optimize']);
  const models = await query('models', 'getModel', ['fixture']);
  assert.equal(models.result.connectionConfig, '[REDACTED]');
  const start = async (input, requestKey) => {
    const { revision } = await query('favorites', 'getFavorites');
    const run = await call('po_runs_start', { connectionId, input, requestKey, expectedRevision: revision });
    assert.equal(run.failed, undefined, JSON.stringify(run)); return run;
  };
  const finish = async id => {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const run = await call('po_runs_get', { connectionId, runId: id });
      if (run.status !== 'running') return run;
      await delay(30);
    }
    throw new Error('Synthetic run did not terminate');
  };
  const optimized = await start({ kind: 'optimize', source, request: {
    optimizationMode: 'system', modelKey: 'fixture', templateId: templates.result[0].id,
  } }, 'optimize-once');
  assert.equal(optimized.runId, optimized.id);
  const optimizedResult = await finish(optimized.runId);
  assert.equal(optimizedResult.runId, optimized.id);
  assert.equal(optimizedResult.status, 'succeeded', JSON.stringify(optimizedResult));
  assert.equal(optimizedResult.output, 'Synthetic optimized prompt');
  assert.equal('toolCalls' in optimizedResult, false);
  const savedHistory = await call('po_runs_save', { connectionId, runId: optimized.id, target: 'history' });
  assert.ok(savedHistory.historyChainId);
  assert.equal((await call('po_runs_save', { connectionId, runId: optimized.id, target: 'history' })).historyChainId, savedHistory.historyChainId);
  assert.equal((await query('history', 'getChain', [savedHistory.historyChainId])).result.currentRecord.optimizedPrompt, optimizedResult.output);
  assert.ok(JSON.stringify(requests[0]).includes('Summarize the supplied text'));
  const tested = await start({ kind: 'test', inputRunId: optimized.id, request: { modelKey: 'fixture', userPrompt: 'A short test input' } }, 'test-once');
  assert.equal((await finish(tested.id)).status, 'succeeded');
  assert.ok(JSON.stringify(requests.at(-1)).includes(optimizedResult.output));
  evaluate = true;
  const evaluated = await start({ kind: 'evaluate', inputRunId: tested.id, request: {
    type: 'result', evaluationModelKey: 'fixture', mode: { functionMode: 'basic', subMode: 'system' },
  } }, 'evaluate-once');
  const evaluatedResult = await finish(evaluated.id);
  assert.equal(evaluatedResult.status, 'succeeded', JSON.stringify(evaluatedResult));
  assert.equal(evaluatedResult.output.score.overall, 88);
  assert.equal(evaluatedResult.input.request.snapshot.promptText, optimizedResult.output);
  assert.equal(evaluatedResult.input.request.testCase.input.content, 'A short test input');
  evaluate = false;

  for (const [name, systemPrompt, target] of [
    ['omitted', undefined],
    ['whitespace', ' \t '],
    ['explicit-target', '', { workspacePrompt: 'Edited after the test' }],
  ]) {
    await context.test(`evaluate a user-only test: ${name}`, async () => {
      const userTest = await finish((await start({ kind: 'test', request: {
        modelKey: 'fixture', systemPrompt, userPrompt: 'Summarize for {{audience}}', variables: { audience: 'readers' },
      } }, `test-user-${name}`)).id);
      assert.equal(userTest.status, 'succeeded', JSON.stringify(userTest));
      const prompt = 'Summarize for readers';
      assert.deepEqual(requests.at(-1).messages, [{ role: 'user', content: prompt }]);

      evaluate = true;
      const assessment = await finish((await start({ kind: 'evaluate', inputRunId: userTest.id, request: {
        type: 'result', evaluationModelKey: 'second', mode: { functionMode: 'basic', subMode: 'user' }, target,
      } }, `evaluate-user-${name}`)).id);
      evaluate = false;
      assert.equal(assessment.status, 'succeeded', JSON.stringify(assessment));
      assert.equal(assessment.output.score.overall, 88);
      const { snapshot, target: resolvedTarget } = assessment.input.request;
      assert.equal(resolvedTarget.workspacePrompt, target?.workspacePrompt ?? prompt);
      assert.equal(snapshot.promptText, prompt);
      assert.equal(snapshot.output, userTest.output);
      assert.equal(snapshot.modelKey, 'fixture');
      assert.equal(requests.at(-1).model, 'fixture-second');
      const evidence = requests.at(-1).messages.at(-1).content;
      assert.ok(evidence.includes(`"promptText": ${JSON.stringify(prompt)}`));
      assert.ok(evidence.includes(`"output": ${JSON.stringify(userTest.output)}`));
    });
  }

  const batch = await start({ kind: 'test-batch', request: { candidates: [
    { systemPrompt: 'Version one', userPrompt: 'Same input', modelKey: 'fixture' },
    { systemPrompt: 'Version two', userPrompt: 'Same input', modelKey: 'fixture' },
  ] } }, 'batch-once');
  const batchResult = await finish(batch.id);
  assert.equal(batchResult.status, 'succeeded'); assert.equal(batchResult.output.length, 2);
  assert.ok(batchResult.output.every(candidate => candidate.status === 'succeeded' && candidate.output === optimizedResult.output));
  const versionRequestsStart = requests.length;
  await mutate('favorites', 'updateFavorite', [created.result, { content: 'Updated prompt for {{audience}}' }], 'favorite-second-version');
  const updatedAsset = (await query('assets', 'listAssets')).result.items.find(item => item.favoriteId === created.result);
  const versions = await query('assets', 'listAssetVersions', [{ favoriteId: updatedAsset.favoriteId, assetId: updatedAsset.assetId }]);
  assert.ok(versions.result.items.length >= 2);
  const historical = { favoriteId: updatedAsset.favoriteId, assetId: updatedAsset.assetId, versionId: source.versionId, expectedRevision: updatedAsset.revision };
  const current = { ...historical, versionId: updatedAsset.currentVersionId };
  const versionBatch = await start({ kind: 'test-batch', request: { candidates: [
    { source: historical, userPrompt: 'Same synthetic input', modelKey: 'fixture', variables: { audience: 'reader' } },
    { source: current, userPrompt: 'Same synthetic input', modelKey: 'second', variables: { audience: 'reader' } },
  ] } }, 'versions-models-once');
  const versionResult = await finish(versionBatch.id);
  assert.equal(versionResult.status, 'succeeded', JSON.stringify(versionResult));
  assert.ok(versionResult.output.every(candidate => candidate.status === 'succeeded'));
  assert.equal(versionResult.input.executionModels.length, 2);
  const sent = requests.slice(versionRequestsStart);
  assert.ok(sent.some(request => request.model === 'fixture-model' && JSON.stringify(request.messages).includes('Summarize the supplied text')));
  assert.ok(sent.some(request => request.model === 'fixture-second' && JSON.stringify(request.messages).includes('Updated prompt for reader')));
  const connected = await finish((await start({ kind: 'model-test', request: { modelKey: 'fixture' } }, 'model-test-once')).id);
  assert.equal(connected.status, 'succeeded'); assert.equal(connected.output.connected, true);
  const discovered = await finish((await start({ kind: 'model-list', request: { modelKey: 'fixture' } }, 'model-list-once')).id);
  assert.equal(discovered.status, 'succeeded', JSON.stringify(discovered));

  // ChatGPT subscription connection fails fast with an explicit diagnostic code.
  const subDenied = await call('po_runs_start', {
    connectionId,
    expectedRevision: (await query('favorites', 'getFavorites')).revision,
    requestKey: 'chatgpt-sub-denied',
    input: { kind: 'test', request: { modelKey: 'chatgpt-subscription:acct-1', userPrompt: 'hi' } },
  });
  assert.equal(subDenied.failed, true);
  assert.equal(subDenied.error.code, 'SUBSCRIPTION_AUTH_UNAVAILABLE');
  assert.match(subDenied.error.message, /API-key/i);

  // Video model management, test, video-understand -> video optimize (history type) -> iterate -> prompt-only evaluate -> video generation.
  await mutate('videoModels', 'addConfig', [{
    id: 'ark-loopback', providerId: 'ark', name: 'Loopback Ark', modelId: 'doubao-seedance-2-0-fast-260128',
    baseURL: origin + '/ark', apiKey: credential, enabled: true,
  }], 'add-video-model');
  const videoConn = await finish((await start({ kind: 'video-model-test', request: { configId: 'ark-loopback' } }, 'video-model-test-once')).runId);
  assert.equal(videoConn.status, 'succeeded', JSON.stringify(videoConn));
  assert.equal(videoConn.output.connected, true);

  const inlineBytes = 'GkXfow==';
  const replicated = await finish((await start({
    kind: 'video-understand',
    request: { modelKey: 'fixture', video: { kind: 'inline', mimeType: 'video/webm', data: inlineBytes } },
  }, 'video-understand-once')).runId);
  assert.equal(replicated.status, 'succeeded', JSON.stringify(replicated));
  assert.equal(replicated.output, 'A cat leaps onto a wooden desk in warm morning light.');
  assert.equal(JSON.stringify(replicated.input).includes(inlineBytes), false);

  const initialVideoOptTemplates = await query('templates', 'listTemplatesByType', ['videoOptimize']);
  assert.ok(initialVideoOptTemplates.result.length > 0);
  await mutate('templates', 'changeBuiltinTemplateLanguage', ['en-US'], 'switch-template-lang-en');
  const videoOptTemplates = await query('templates', 'listTemplatesByType', ['videoOptimize']);
  assert.ok(videoOptTemplates.result.length > 0);
  const videoIterateTemplates = await query('templates', 'listTemplatesByType', ['videoIterate']);
  assert.ok(videoIterateTemplates.result.length > 0);

  const videoOpt = await finish((await start({
    kind: 'optimize',
    inputRunId: replicated.runId,
    request: { optimizationMode: 'user', modelKey: 'fixture', templateId: videoOptTemplates.result[0].id },
  }, 'video-opt-once')).runId);
  assert.equal(videoOpt.status, 'succeeded', JSON.stringify(videoOpt));
  const savedVideoHistory = await call('po_runs_save', { connectionId, runId: videoOpt.runId, target: 'history' });
  const savedVideoChain = (await query('history', 'getChain', [savedVideoHistory.historyChainId])).result;
  assert.equal(savedVideoChain.rootRecord.type, 'videoOptimize');

  const chainedIterate = await finish((await start({
    kind: 'iterate',
    inputRunId: videoOpt.runId,
    request: { iterateInput: 'Make camera pan slower', modelKey: 'fixture', templateId: videoIterateTemplates.result[0].id },
  }, 'video-iterate-once')).runId);
  assert.equal(chainedIterate.status, 'succeeded', JSON.stringify(chainedIterate));

  evaluate = true;
  const videoEval = await finish((await start({
    kind: 'evaluate',
    inputRunId: videoOpt.runId,
    request: { type: 'prompt-only', evaluationModelKey: 'fixture', mode: { functionMode: 'video', subMode: 'create' } },
  }, 'video-eval-once')).runId);
  assert.equal(videoEval.status, 'succeeded', JSON.stringify(videoEval));
  assert.equal(videoEval.output.score.overall, 88);
  evaluate = false;

  const videoGen = await finish((await start({
    kind: 'video',
    inputRunId: videoOpt.runId,
    request: { configId: 'ark-loopback', params: { duration: 4, resolution: '480p', ratio: '16:9' } },
  }, 'video-gen-once')).runId);
  assert.equal(videoGen.status, 'succeeded', JSON.stringify(videoGen));
  assert.equal(videoGen.output.taskId, 'vid-task-1');
  assert.equal(videoGen.output.videoUrl, 'https://video.example.invalid/out.mp4');

  const conversation = await start({ kind: 'test-conversation', request: {
    modelKey: 'fixture', messages: [{ role: 'user', content: 'Look up both records' }], variables: {},
    tools: [{ type: 'function', function: { name: 'lookup', parameters: { type: 'object', properties: { id: { type: 'number' } } } } }],
  } }, 'conversation-tools');
  const result = await finish(conversation.id);
  const calls = [
    { id: 'a', type: 'function', function: { name: 'lookup', arguments: '{"id":1}' } },
    { id: 'b', type: 'function', function: { name: 'lookup', arguments: '{"id":2}' } },
  ];
  assert.equal(result.status, 'succeeded', JSON.stringify(result));
  assert.equal(result.output, '');
  assert.deepEqual(result.toolCalls, calls);

  const messageTemplates = await query('templates', 'listTemplatesByType', ['conversationMessageOptimize']);
  const selectedText = 'Summarize the meeting in three bullets';
  const messageRun = await finish((await start({ kind: 'optimize-message', request: {
    modelKey: 'fixture', templateId: messageTemplates.result[0].id, selectedMessageId: 'chosen',
    messages: [
      { id: 'first', role: 'system', content: 'Be concise' },
      { id: 'chosen', role: 'user', content: selectedText, originalContent: 'Earlier draft' },
      { id: 'last', role: 'assistant', content: 'Previous answer' },
    ],
  } }, 'optimize-selected')).runId);
  assert.equal(messageRun.status, 'succeeded', JSON.stringify(messageRun));
  const saveMessage = () => call('po_runs_save', { connectionId, runId: messageRun.id, target: 'history' });
  const savedMessage = await saveMessage();
  assert.ok(savedMessage.historyChainId, JSON.stringify(savedMessage));

  for (const runId of [optimized.id, tested.id, evaluated.id, conversation.id]) assert.equal((await call('po_runs_save', { connectionId, runId })).saved, true);
  await client.close(); await transport.close(); connectionId = await connect();
  const savedRuns = (await call('po_runs_list', { connectionId, savedOnly: true })).runs;
  assert.equal(savedRuns.length, 6);
  assert.deepEqual((await call('po_runs_get', { connectionId, runId: conversation.id })).toolCalls, calls);
  assert.ok(savedRuns.every(run => run.runId === run.id));
  assert.equal((await call('po_runs_get', { connectionId, runId: evaluated.id })).output.score.overall, 88);

  assert.equal((await saveMessage()).historyChainId, savedMessage.historyChainId);
  const messageRecord = (await query('history', 'getChain', [savedMessage.historyChainId])).result.rootRecord;
  assert.equal(messageRecord.type, 'conversationMessageOptimize');
  assert.equal(messageRecord.originalPrompt, selectedText);
  assert.equal(messageRecord.optimizedPrompt, messageRun.output);

  const iteration = await finish((await start({ kind: 'iterate', inputRunId: messageRun.id, request: {
    iterateInput: 'Use short sentences', modelKey: 'second', templateId: 'context-iterate',
  } }, 'iterate-selected')).runId);
  assert.equal(iteration.status, 'succeeded', JSON.stringify(iteration));
  assert.equal(iteration.input.request.originalPrompt, selectedText);
  assert.equal(iteration.input.request.lastOptimizedPrompt, messageRun.output);

  evaluate = true;
  const assessment = await finish((await start({ kind: 'evaluate', inputRunId: messageRun.id, request: {
    type: 'prompt-only', evaluationModelKey: 'second', mode: { functionMode: 'pro', subMode: 'multi' },
  } }, 'evaluate-selected')).runId);
  evaluate = false;
  assert.equal(assessment.status, 'succeeded', JSON.stringify(assessment));
  assert.equal(assessment.input.request.target.referencePrompt, selectedText);
  assert.equal(assessment.input.request.target.workspacePrompt, messageRun.output);

  hold = true;
  const cancelled = await start({ kind: 'test', request: { systemPrompt: 'Hold', userPrompt: 'Partial', modelKey: 'fixture' } }, 'cancel-once');
  const partialDeadline = Date.now() + 10000;
  while (!(await call('po_runs_get', { connectionId, runId: cancelled.id })).partial && Date.now() < partialDeadline) await delay(30);
  await call('po_runs_cancel', { connectionId, runId: cancelled.id });
  const cancelledResult = await finish(cancelled.id);
  assert.equal(cancelledResult.status, 'cancelled'); assert.equal(cancelledResult.partial, 'partial retained');
  hold = false; fail = true;
  const failed = await start({ kind: 'test', request: { systemPrompt: 'Fail', userPrompt: 'No secret error', modelKey: 'fixture' } }, 'fail-once');
  assert.equal((await finish(failed.id)).status, 'failed');
  assert.equal(diagnostics.includes(credential), false);
  assert.equal(await profiles.provider.getItem('unrelated-existing-data'), 'must stay exact');
});
