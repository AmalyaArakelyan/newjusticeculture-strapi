'use strict';

// Gives the Editor and Author admin roles create/read/update access to every
// api:: content type, with the same fields and locales as Super Admin.
// Delete, publish, plugin and settings permissions are left as they are.
// Run after `npm run build`, with the Strapi server stopped.

const { createStrapi } = require('@strapi/strapi');

const ROLE_CODES = ['strapi-editor', 'strapi-author'];
const ACTIONS = ['create', 'read', 'update'].map(
  (name) => `plugin::content-manager.explorer.${name}`
);

const isContentPermission = (p) => ACTIONS.includes(p.action) && p.subject?.startsWith('api::');
const pick = ({ action, subject, properties, conditions }) => ({
  action,
  subject,
  properties: properties ?? {},
  conditions: conditions ?? [],
});

async function main() {
  const app = await createStrapi({ distDir: './dist' }).load();
  const roleService = app.service('admin::role');
  const permissionService = app.service('admin::permission');

  const findRole = (code) => app.db.query('admin::role').findOne({ where: { code } });
  const findPermissions = (role) =>
    permissionService.findMany({ where: { role: { id: role.id } } });

  const superAdmin = await findRole('strapi-super-admin');
  const full = (await findPermissions(superAdmin))
    .filter(isContentPermission)
    // No conditions: Authors can edit entries created by other users.
    .map((p) => ({ ...pick(p), conditions: [] }));

  for (const code of ROLE_CODES) {
    const role = await findRole(code);
    if (!role) continue;

    const kept = (await findPermissions(role)).filter((p) => !isContentPermission(p)).map(pick);
    await roleService.assignPermissions(role.id, [...kept, ...full]);
    console.log(`${role.name}: ${full.length} content permissions granted, ${kept.length} others kept`);
  }

  await app.destroy();
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
