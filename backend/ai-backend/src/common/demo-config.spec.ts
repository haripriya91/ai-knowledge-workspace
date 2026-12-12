import { flagSetting, integerSetting } from './demo-config';
describe('Demo safety configuration', () => {
  afterEach(() => {
    delete process.env.TEST_DEMO_SETTING;
  });
  it('rejects invalid numbers instead of bypassing a cap', () => {
    for (const value of ['-1', '1e3', '1.5', 'NaN', '999999999999999999']) {
      process.env.TEST_DEMO_SETTING = value;
      expect(() => integerSetting('TEST_DEMO_SETTING', 3)).toThrow('Invalid');
    }
  });
  it('accepts explicit zero to deny budget and rejects misspelled switches', () => {
    process.env.TEST_DEMO_SETTING = '0';
    expect(integerSetting('TEST_DEMO_SETTING', 3)).toBe(0);
    process.env.TEST_DEMO_SETTING = 'flase';
    expect(() => flagSetting('TEST_DEMO_SETTING')).toThrow('Invalid');
    process.env.TEST_DEMO_SETTING = 'false';
    expect(flagSetting('TEST_DEMO_SETTING')).toBe(false);
  });
});
