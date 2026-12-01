export function hasSkillWorkspaceAccess(permissions: readonly string[]): boolean {
  return permissions.some((permission) => [
    "performpro.skill.view-own",
    "performpro.skill.view-team",
    "performpro.skill.view-company",
    "performpro.skill.claim-own",
    "performpro.skill.verify",
    "performpro.skill.taxonomy-manage",
  ].includes(permission));
}
