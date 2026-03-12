export default ({ strapi }) => ({

    async sendTemplate(
      templateName: string,
      to: string,
      variables: Record<string, any> = {}
    ) {
  
      const template = await strapi.db
        .query('api::email-template.email-template')
        .findOne({
          where: { name: templateName },
        });
  
      if (!template) {
        strapi.log.warn(`Email template não encontrado: ${templateName}`);
        return;
      }
  
      let html = template.html || '';
      let text = template.text || '';
  
      Object.entries(variables).forEach(([key, value]) => {
  
        const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
  
        if (Array.isArray(value)) {
          html = html.replace(regex, value.join(''));
          text = text.replace(regex, value.join('\n'));
        } else {
          html = html.replace(regex, String(value));
          text = text.replace(regex, String(value));
        }
  
      });
  
      html = html.replace(/{{\s*[\w.]+\s*}}/g, '');
      text = text.replace(/{{\s*[\w.]+\s*}}/g, '');
  
      await strapi
        .plugin('email')
        .service('email')
        .send({
          to,
          subject: template.subject,
          text,
          html,
        });
  
      strapi.log.info(`Email enviado usando template: ${templateName}`);
  
    }
  
  });