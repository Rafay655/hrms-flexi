export function hasLearningWorkspaceAccess(permissions: readonly string[]): boolean {
  return permissions.some((permission) => [
    "performpro.learning.view-own", "performpro.learning.view-team", "performpro.learning.view-company",
    "performpro.learning.enroll-own", "performpro.learning.approve", "performpro.learning.assign", "performpro.learning.catalog-manage",
  ].includes(permission));
}
