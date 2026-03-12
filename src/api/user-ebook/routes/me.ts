export default {
    routes: [
      {
        method: 'GET',
        path: '/user-ebooks/me',
        handler: 'user-ebook.me',
        config: {
          policies: [],
          middlewares: [],
        },
      },
    ],
  };