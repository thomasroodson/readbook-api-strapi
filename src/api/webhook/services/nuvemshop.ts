import axios from 'axios';

interface OrderUpdateData {
  note?: string;
  tags?: string;
}

export default ({ strapi }) => ({
  async getOrder(storeId: number, orderId: number) {
    const response = await axios.get(
      `${process.env.NUVEMSHOP_API_BASE}/${storeId}/orders/${orderId}`,
      {
        headers: {
          Authentication: `bearer ${process.env.NUVEMSHOP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );

    return response.data;
  },

  async updateOrder(
    storeId: number,
    orderId: number,
    updateData: OrderUpdateData
  ) {
    await axios.put(
      `${process.env.NUVEMSHOP_API_BASE}/${storeId}/orders/${orderId}`,
      updateData,
      {
        headers: {
          Authentication: `bearer ${process.env.NUVEMSHOP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
      }
    );
  },
});