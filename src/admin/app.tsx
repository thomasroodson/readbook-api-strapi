import { Book } from '@strapi/icons';

const config = {
  locales: ['pt-BR'],
  translations: {
    'pt-BR': {
      'app.components.LeftMenu.navbrand.title': 'Painel Admin',
      'widget.ebooks.title': 'Ebooks publicados',
      'widget.ebooks.link': 'Ver todos',
    },
  },
  theme: {
    light: {
      colors: {
        primary100: '#ffe5e5',
        primary200: '#ffcccc',
        primary500: '#ff0000',
        primary600: '#e60000',
        primary700: '#cc0000',
        neutral0: '#ffffff',
        neutral100: '#f9fafb',
        buttonPrimary500: '#ff0000',
        buttonPrimary600: '#cc0000',
        buttonNeutral0: '#ffffff',
      },
    },
    dark: {
      colors: {
        primary100: '#4d1a1a',
        primary200: '#661f1f',
        primary500: '#ff3333',
        primary600: '#ff4d4d',
        primary700: '#ff6666',
        buttonPrimary500: '#ff3333',
        buttonPrimary600: '#ff4d4d',
        buttonNeutral0: '#ffffff',
      },
    },
  },
  notifications: {
    releases: false,
  },
};

const admin = {
  config,
  register(app: {
    addRBACMiddleware: (m: (ctx: unknown) => (next: (p: unknown[]) => unknown) => (permissions: unknown[]) => unknown) => void;
    widgets: { register: (widget: unknown) => void };
  }) {
    app.addRBACMiddleware((_ctx) => (next) => (permissions) => {
      const filtered = (permissions as { action?: string }[]).filter(
        (p) => p.action !== 'admin::marketplace.read'
      );
      return next(filtered);
    });

    if ('widgets' in app && typeof app.widgets?.register === 'function') {
      app.widgets.register({
        id: 'ebooks-published',
        title: {
          id: 'widget.ebooks.title',
          defaultMessage: 'Ebooks publicados',
        },
        icon: Book,
        component: async () => {
          const { default: EbooksWidget } = await import('./extensions/EbooksWidget');
          return EbooksWidget;
        },
        link: {
          label: { id: 'widget.ebooks.link', defaultMessage: 'Ver todos' },
          href: '/content-manager/collection-types/api::ebook.ebook',
        },
      });
    }
  },
  bootstrap() {},
};

export default admin;
