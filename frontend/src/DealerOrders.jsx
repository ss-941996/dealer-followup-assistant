import React from "react";

export default function DealerOrders({ orders }) {
  if (!orders.length) return <p>No recorded orders.</p>;
  return (
    <div className="table-scroll"><table>
      <thead><tr><th>Order</th><th>Date</th><th>Territory</th><th>Gross profit</th></tr></thead>
      <tbody>{orders.map((order) => (
        <tr key={JSON.stringify([order.order_number, order.order_date, order.currency, order.territory])}>
          <th scope="row">{order.order_number}</th><td>{order.order_date}</td>
          <td>{order.territory}</td><td>{order.currency} {(order.profit_units / 10000).toFixed(4)}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}
