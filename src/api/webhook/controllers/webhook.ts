import crypto from 'crypto';

export default {
  async nuvemshop(ctx) {
    const start = Date.now();
    const provider = 'nuvemshop';
    const secret = process.env.NUVEMSHOP_WEBHOOK_SECRET as string;

    let webhookOrderId: number | undefined;

    try {
      const signature = ctx.request.headers['x-linkedstore-hmac-sha256'];

      if (!signature) {
        strapi.log.warn(
          JSON.stringify({
            type: 'webhook',
            provider,
            status: 'rejected',
            reason: 'missing_hmac',
          })
        );
        return ctx.unauthorized('Missing HMAC');
      }

      const rawBody = ctx.request.body[Symbol.for('unparsedBody')] as string;

      const generated = crypto
        .createHmac('sha256', secret)
        .update(rawBody)
        .digest('base64');

      if (generated !== signature) {
        strapi.log.warn(
          JSON.stringify({
            type: 'webhook',
            provider,
            status: 'rejected',
            reason: 'invalid_hmac',
          })
        );
        return ctx.unauthorized('Invalid HMAC');
      }

      // =============================
      // Validação de payload
      // =============================
      const body = ctx.request.body;

      if (
        !body ||
        typeof body.event !== 'string' ||
        typeof body.id !== 'number'
      ) {
        strapi.log.warn(
          JSON.stringify({
            type: 'webhook',
            provider,
            status: 'rejected',
            reason: 'invalid_payload',
            payload: body,
          })
        );

        return ctx.badRequest('Invalid webhook payload');
      }

      // Dados do payload básico
      const { event, id } = body;

      webhookOrderId = id;

      // =============================
      // Validação de evento
      // =============================
      if (event !== 'order/paid') {
        return ctx.send({ ignored: true });
      }

      await strapi
        .service('api::webhook.webhook')
        .processNuvemshopOrder({ id: webhookOrderId, event });

      strapi.log.info(
        JSON.stringify({
          type: 'webhook',
          provider,
          event,
          order_id: webhookOrderId,
          status: 'success',
          duration_ms: Date.now() - start,
        })
      );

      return ctx.send({ success: true });
    } catch (err: any) {
      strapi.log.error(
        JSON.stringify({
          type: 'webhook',
          provider,
          event: ctx.request.body?.event,
          order_id: webhookOrderId,
          status: 'error',
          message: err.message,
          duration_ms: Date.now() - start,
        })
      );

      return ctx.internalServerError('Webhook processing failed');
    }
  },
};