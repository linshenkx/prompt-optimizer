import { describe, expect, it, vi } from 'vitest'
import { MemoryStorageProvider } from '../../../src/services/storage/memoryStorageProvider'
import {
  createDesktopRunRepository,
  DESKTOP_RUNS_KEY,
  DesktopRunRepositoryError,
  type DesktopRun,
} from '../../../src/services/desktop-runs/repository'

const makeRun = (overrides: Partial<DesktopRun> = {}): DesktopRun => ({
  id: overrides.id ?? crypto.randomUUID(),
  requestKey: overrides.requestKey ?? crypto.randomUUID(),
  requestHash: 'hash',
  ownerId: '100:owner',
  kind: 'test',
  status: 'running',
  createdAt: 10,
  updatedAt: 10,
  saved: false,
  input: {},
  partial: '',
  reasoning: '',
  ...overrides,
})

describe('createDesktopRunRepository', () => {
  it('skips compareAndSetItem for no-op updates, replays, and missing deletes', async () => {
    const storage = new MemoryStorageProvider()
    const repo = createDesktopRunRepository(storage)
    const run = makeRun({ status: 'succeeded' })
    await repo.create(run)

    const cas = vi.spyOn(storage, 'compareAndSetItem')

    const updated = await repo.update(run.id, () => null)
    expect(updated.updatedAt).toBe(run.updatedAt)

    const replayed = await repo.create(run)
    expect(replayed.id).toBe(run.id)

    await repo.delete('non-existent-id', 0)

    expect(cas).not.toHaveBeenCalled()
  })

  it('interrupts a crashed owner and deletes a minimal run even at the 32 MiB store limit', async () => {
    const storage = new MemoryStorageProvider()
    const repo = createDesktopRunRepository(storage)

    const filler = makeRun({
      id: 'filler',
      requestKey: 'filler',
      status: 'succeeded',
      saved: true,
      output: '',
    })
    const crashed = makeRun({
      id: 'crashed',
      requestKey: 'crashed',
      status: 'running',
      ownerId: '999:dead',
    })
    const minimal = makeRun({
      id: 'minimal',
      requestKey: 'minimal',
      status: 'failed',
      partial: undefined,
      reasoning: undefined,
    })

    // Fill the store to the exact 32 MiB ceiling.
    const baseLength = JSON.stringify([filler, crashed, minimal]).length
    filler.output = 'x'.repeat(32 * 1024 * 1024 - baseLength)
    const exactRaw = JSON.stringify([filler, crashed, minimal])
    expect(exactRaw.length).toBe(32 * 1024 * 1024)
    await storage.setItem(DESKTOP_RUNS_KEY, exactRaw)

    const recovered = await repo.interrupt(crashed.id, crashed.ownerId, {
      code: 'RUN_INTERRUPTED',
      message: 'Owner exited',
    })
    expect(recovered.status).toBe('interrupted')
    expect(recovered.partial).toBeUndefined()
    expect(recovered.reasoning).toBeUndefined()

    // Deleting a minimal run (whose tombstone is ~17 bytes larger) must still succeed.
    await expect(repo.delete(minimal.id, minimal.updatedAt)).resolves.toBeUndefined()
    await expect(repo.get(minimal.id)).rejects.toMatchObject({ code: 'RUN_NOT_FOUND' })
  })

  it('falls back to status-only interrupt when RUN_STORE_FULL is thrown on the full patch', async () => {
    const storage = new MemoryStorageProvider()
    const repo = createDesktopRunRepository(storage)
    const crashed = makeRun({ id: 'dead-run', requestKey: 'dead-run', ownerId: '999:dead' })
    await repo.create(crashed)

    vi.spyOn(storage, 'compareAndSetItem').mockRejectedValueOnce(new DesktopRunRepositoryError('RUN_STORE_FULL'))

    const recovered = await repo.interrupt(crashed.id, crashed.ownerId, {
      code: 'RUN_INTERRUPTED',
      message: 'Owner exited',
    })
    expect(recovered).toMatchObject({ id: crashed.id, status: 'interrupted' })
    expect(recovered.error).toBeUndefined()
    expect(recovered.partial).toBeUndefined()
    expect(recovered.reasoning).toBeUndefined()
  })
})
