import type { Core } from '@strapi/strapi';

const config = ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Plugin => ({
  i18n: {
    enabled: true,
    config: {
      locales: ['pt-BR'],
      defaultLocale: 'pt-BR',
    },
  },
  cloud: {
    enabled: false,
  },
  graphql: {
    config: {
      depthLimit: 4,
      amountLimit: 50
    }
  }
});

export default config;
