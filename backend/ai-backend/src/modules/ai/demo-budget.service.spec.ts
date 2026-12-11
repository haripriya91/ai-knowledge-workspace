import { DemoBudgetService } from './demo-budget.service';
function setup() {
  const tx = {
    $queryRaw: jest.fn(),
    demoAiUsage: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { reservedMicroUsd: 0 } }),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockResolvedValue({ id: 'usage' }),
    },
  };
  const db = {
    $transaction: jest.fn((fn) => fn(tx)),
    demoAiUsage: { update: jest.fn() },
  };
  return { tx, db, budget: new DemoBudgetService(db as any) };
}
describe('Persistent demo spending controls', () => {
  afterEach(() => {
    for (const key of [
      'CLAUDE_MODEL',
      'AI_GENERATION_ENABLED',
      'AI_MONTHLY_BUDGET_MICRO_USD',
      'AI_USER_DAILY_LIMIT',
      'AI_MAX_INPUT_TOKENS',
    ])
      delete process.env[key];
  });
  it('locks before reserving full estimated cost and records usage', async () => {
    const { budget, tx } = setup();
    await budget.reserve('u', 500, 2000);
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.demoAiUsage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ actorId: 'u', reservedMicroUsd: 19024 }),
    });
  });
  it('rejects exhausted monthly budget before creating reservation', async () => {
    const { budget, tx } = setup();
    tx.demoAiUsage.aggregate.mockResolvedValue({
      _sum: { reservedMicroUsd: 999999 },
    });
    await expect(budget.reserve('u', 500, 2000)).rejects.toThrow(
      'Demo AI limit',
    );
    expect(tx.demoAiUsage.create).not.toHaveBeenCalled();
  });
  it('rejects daily quota and concurrent generation', async () => {
    const { budget, tx } = setup();
    tx.demoAiUsage.count.mockResolvedValueOnce(3);
    await expect(budget.reserve('u', 500, 2000)).rejects.toThrow('daily');
    tx.demoAiUsage.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    await expect(budget.reserve('u', 500, 2000)).rejects.toThrow('busy');
  });
  it('rejects invalid limits, disabled generation, non-Haiku and oversized input', async () => {
    const { budget } = setup();
    process.env.AI_MONTHLY_BUDGET_MICRO_USD = 'NaN';
    await expect(budget.reserve('u', 1, 1)).rejects.toThrow(
      'Invalid AI_MONTHLY',
    );
    delete process.env.AI_MONTHLY_BUDGET_MICRO_USD;
    await expect(budget.reserve('u', 8001, 2000)).rejects.toThrow(
      'input-token',
    );
    process.env.AI_GENERATION_ENABLED = 'false';
    await expect(budget.reserve('u', 1, 1)).rejects.toThrow('disabled');
    process.env.CLAUDE_MODEL = 'claude-sonnet-4-5';
    expect(() => budget.model()).toThrow('Haiku');
  });
  it('finishes without reducing reserved cost', async () => {
    const { budget, db } = setup();
    await budget.finish('usage', 'failed');
    const data = db.demoAiUsage.update.mock.calls[0][0].data;
    expect(data.status).toBe('failed');
    expect(data.reservedMicroUsd).toBeUndefined();
  });
});
