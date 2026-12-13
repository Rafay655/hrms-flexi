import { useAppSelector } from '@/store/hooks';

/**
 * What the signed-in user may do in AMS, from the same permissions the backend policies check. The backend stays the real gate
 * (it applies the same rules and a super_admin bypass); this only stops the screens offering buttons that would always be refused.
 */
export function canWith(permissions: readonly string[] | undefined, roles: readonly string[] | undefined) {
  const superAdmin = (roles ?? []).includes('super_admin');
  const has = (p: string) => superAdmin || (permissions ?? []).includes(p);
  return {
    /** Register, edit, import and upload for assets; also what applying a bundle needs. */
    manageAssets: has('ams.asset.manage'),
    manageAssignments: has('ams.assignment.manage'),
    manageMaintenance: has('ams.maintenance.manage'),
    initiateDisposal: has('ams.disposal.initiate'),
    approveDisposal: has('ams.disposal.approve'),
    manageCategories: has('ams.category.manage'),
    manageBundles: has('ams.bundle.manage'),
    manageLicenses: has('ams.license.manage'),
    signHandover: has('ams.handovernote.sign'),
    has,
  };
}

export function useAmsCan() {
  const permissions = useAppSelector((s) => s.auth.permissions);
  const roles = useAppSelector((s) => s.auth.roles);
  return canWith(permissions, roles);
}
