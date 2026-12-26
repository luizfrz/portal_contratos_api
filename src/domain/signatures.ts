import type { Contract, DocumentSignature } from './types.ts'

type SignableContract = Pick<Contract, 'document' | 'signatures'>

export const isSignatureCurrent = ({ document }: Pick<Contract, 'document'>, { documentSha256 }: Pick<DocumentSignature, 'documentSha256'>) =>
  document?.sha256 === documentSha256

export const hasSignedDocument = (contract: SignableContract, userId: number) =>
  contract.signatures.some((signature) => signature.authorId === userId && isSignatureCurrent(contract, signature))
