/**
 * Standard 1: whether a 3D asset is allowed to read as a catalogue vehicle.
 *
 * The badge in the studio is driven by the licence record, not by a hardcoded
 * string: an asset clears it only when its approvalStatus says, in those words,
 * that it is approved for production. "spike only, NOT approved for production
 * use", an empty status, or a missing status all keep the badge on, so a new
 * asset cannot lose the warning by being added without one.
 */
export function isApprovedForProduction(approvalStatus: string | undefined): boolean {
  return /^\s*approved for production\s*$/i.test(approvalStatus ?? '');
}
