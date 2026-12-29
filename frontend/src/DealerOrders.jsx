import React from "react";
import formatMoney from "./formatMoney.js";

export default function DealerOrders({ orders }) {
  if (!orders.length) return <p>No recorded orders.</p>;
  return (
    <div className="table-scroll"><table>
      <thead><tr><th>Order</th><th>Date</th><th>Territory</th><th>Order margin</th></tr></thead>
      <tbody>{orders.map((order) => (
        <tr key={JSON.stringify([order.order_number, order.order_date, order.currency, order.territory])}>
          <th scope="row">{order.order_number}</th><td>{order.order_date}</td>
          <td>{order.territory}</td><td>{formatMoney(order.profit_units, order.currency)}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
