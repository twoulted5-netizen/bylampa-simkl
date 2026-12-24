import { supportsStatus } from '../../providers/contracts.js';

export function createStatusService(provider) {
  return Object.freeze({
    listAvailable(identity) {
      const collection = identity?.provider?.collection;
      return [...(provider.capabilities.statuses?.[collection] || [])];
    },
    assertAllowed(identity, status) {
      const collection = identity?.provider?.collection;
      if (!collection) throw new Error('Provider collection is unresolved');
      if (!supportsStatus(provider, collection, status)) {
        const error = new Error('Status is not supported by the active provider collection');
        error.code = 'UNSUPPORTED_STATUS';
        error.collection = collection;
        error.status = status;
        throw error;
      }
      return true;
    }
  });
}