import crypto from 'crypto';
import { NuvemshopWebhookPayload } from '../../../types/nuvemshop';

export default ({ strapi }) => ({

  async processNuvemshopOrder(payload: NuvemshopWebhookPayload) {

    const provider = 'nuvemshop';
    const { store_id, event, id } = payload;
    const externalId = String(id);

    let webhookEvent;

    try {

      webhookEvent = await strapi.entityService.create(
        'api::webhook-event.webhook-event',
        {
          data: {
            provider,
            event,
            external_id: externalId,
            processed: false,
            payload,
          },
        }
      );

    } catch (err: any) {

      if (
        err?.details?.code === 'SQLITE_CONSTRAINT' ||
        err?.code === '23505' ||
        err?.errno === 1062
      ) {
        return;
      }

      throw err;
    }

    try {

      const order = await strapi
        .service('api::webhook.nuvemshop')
        .getOrder(store_id, id);

      const result = await this.handleOrderBusinessLogic(order);

      await strapi
        .service('api::webhook.nuvemshop')
        .updateOrder(store_id, id, {
          note: 'Ebook liberado automaticamente',
          tags: 'ebook-liberado',
        });

      await strapi.entityService.update(
        'api::webhook-event.webhook-event',
        webhookEvent.id,
        {
          data: {
            processed: true,
            processed_at: new Date(),
          },
        }
      );

      await this.sendEmails(result);

    } catch (err) {

      strapi.log.error('Erro ao processar pedido:', err);
      throw err;

    }
  },


  async handleOrderBusinessLogic(order: any) {

    const email = order?.customer?.email;

    if (!email) {
      throw new Error('Pedido sem email');
    }

    const products = order?.products || [];

    let user = await strapi.db
      .query('plugin::users-permissions.user')
      .findOne({
        where: { email },
      });

    let isNewUser = false;

    if (!user) {

      user = await strapi
        .plugin('users-permissions')
        .service('user')
        .add({
          username: email,
          email,
          password: crypto.randomUUID(),
          confirmed: true,
        });

      isNewUser = true;
    }

    const releasedEbooks = [];

    for (const product of products) {

      const externalProductId = String(product.product_id);

      const ebook = await strapi.db
        .query('api::ebook.ebook')
        .findOne({
          where: { external_id: externalProductId },
        });

      if (!ebook) continue;

      const exists = await strapi.db
        .query('api::user-ebook.user-ebook')
        .findOne({
          where: {
            user: user.id,
            ebook: ebook.id,
          },
        });

      if (!exists) {

        await strapi.entityService.create(
          'api::user-ebook.user-ebook',
          {
            data: {
              user: user.id,
              ebook: ebook.id,
            },
          }
        );

        releasedEbooks.push(ebook);
      }
    }

    return {
      user,
      email,
      isNewUser,
      ebooks: releasedEbooks,
    };
  },


  async sendEmails(data: any) {

    const { user, email, isNewUser, ebooks } = data;

    /**
     * EMAIL PADRÃO DO SISTEMA
     * (criação de senha)
     */

    if (isNewUser) {

      const resetToken = crypto.randomBytes(32).toString('hex');

      await strapi.db
        .query('plugin::users-permissions.user')
        .update({
          where: { id: user.id },
          data: {
            resetPasswordToken: resetToken,
          },
        });

      const resetLink = `${process.env.FRONTEND_URL}/criar-senha?token=${resetToken}`;

      await strapi
        .service('api::email.email-service')
        .sendTemplate(
          'create_password',
          email,
          {
            reset_link: resetLink
          }
        );
    }


    /**
     * EMAIL PERSONALIZADO
     * (ebook liberado)
     */

    if (ebooks.length > 0) {

      const ebookList = ebooks
        .map((ebook) => `<li>${ebook.title}</li>`)
        .join('');

      await strapi
        .service('api::email.email-service')
        .sendTemplate(
          'ebook_released',
          email,
          {
            ebook_list: `<ul>${ebookList}</ul>`
          }
        );
    }
  },

});