export default {
    routes: [
        {
            method: 'POST',
            path: '/webhooks/nuvemshop',
            handler: 'webhook.nuvemshop',
            config: {
                auth: false,
            },
        },
    ],
};