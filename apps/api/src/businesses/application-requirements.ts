export const documentLabels: Record<string, string> = {
  registration: 'Business registration or licence',
  address_proof: 'Proof of branch address',
  owner_identity: 'Owner identity document',
  owner_authority: 'Proof of authority to manage the business',
  hospital_evidence: 'Facility or practitioner registration',
  salon_evidence: 'Salon trade licence or supporting business document',
  gym_evidence: 'Fitness facility or trainer documentation',
  tax_registration: 'Tax registration',
};

export const requiredOwnershipDocuments = ['registration', 'owner_identity', 'owner_authority'];

export function validDocumentTypes(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 6 &&
    new Set(value).size === value.length &&
    value.every((type) => typeof type === 'string' && Object.hasOwn(documentLabels, type)) &&
    requiredOwnershipDocuments.every((type) => value.includes(type));
}
