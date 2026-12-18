import type { NFT } from './api';

export function collectionKey(n: Pick<NFT, 'id' | 'batchId' | 'batchName' | 'masterNftId' | 'editionNumber'>) {
  if (n.batchId) return 'batch:' + n.batchId;
  if (n.masterNftId || n.editionNumber === 0) return 'master:' + (n.masterNftId || n.id);
  return n.batchName ? 'legacy:' + n.batchName : 'single:' + n.id;
}

export const serial = (n: NFT) => n.editionNumber ?? (n.batchIndex == null ? undefined : n.batchIndex + 1);

export function editionLabel(n: NFT) {
  const number = serial(n);
  if (number === 0) return 'Майстер-примірник';
  if (!number) return '';
  const total = n.editionCount || (n.batchSize && n.batchSize - (n.masterNftId ? 1 : 0));
  return total ? `№ ${number} з ${total}` : `№ ${number}`;
}
