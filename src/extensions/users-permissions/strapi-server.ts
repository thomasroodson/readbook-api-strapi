/* Extensão do plugin users-permissions
 * Garante que:
 * - O role NUNCA vem do cliente
 * - Todo novo usuário recebe sempre o role padrão configurado (ex.: Authenticated)
 */

export default (plugin: any) => {
  const originalCreate = plugin.controllers.user.create;

  plugin.controllers.user.create = async (ctx: any) => {
    // Garante que sempre existe um body
    ctx.request.body = ctx.request.body || {};

    // Ignora qualquer role vindo do cliente e força o role padrão
    // Isso também evita o erro de validação "role is a required field"
    const advanced = (await strapi
      .store({
        type: 'plugin',
        name: 'users-permissions',
        key: 'advanced',
      })
      .get()) as { default_role?: string };

    const defaultRole = await strapi.db
      .query('plugin::users-permissions.role')
      .findOne(
        advanced?.default_role
          ? { where: { type: advanced.default_role } }
          : undefined
      );

    if (!defaultRole) {
      throw new Error(
        'Role padrão de usuários não encontrada. Verifique as configurações do plugin users-permissions.'
      );
    }

    // Força o ID da role padrão no payload antes da validação do controller original
    ctx.request.body.role = defaultRole.id;

    return originalCreate(ctx);
  };

  return plugin;
};

