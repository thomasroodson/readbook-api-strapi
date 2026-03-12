export const webhookLogger = {
    info(data: any) {
      strapi.log.info(JSON.stringify(data));
    },
  
    error(data: any) {
      strapi.log.error(JSON.stringify(data));
    },
  };