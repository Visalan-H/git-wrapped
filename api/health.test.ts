import { healthPayload } from './health';

describe('healthPayload', () => {
  it('reports an available service', () => {
    expect(healthPayload).toEqual({ status: 'ok' });
  });
});
