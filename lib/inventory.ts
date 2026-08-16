import getDb from "./db";

// Shared (non-action) helper: adjusts warehouse stock and logs the transaction.
// Used both by the warehouse "receive stock" action and by daily-report saves,
// which issue products against inventory automatically.
export function adjustInventory(
  productId: number,
  type: "Receipt" | "Issue" | "Adjustment" | "Return",
  qty: number,
  date: string,
  wellId: number | null = null,
  remarks: string | null = null
) {
  const db = getDb();
  const delta = type === "Issue" ? -Math.abs(qty) : Math.abs(qty);

  const existing = db.prepare("SELECT product_id FROM inventory WHERE product_id = ?").get(productId);
  if (existing) {
    db.prepare("UPDATE inventory SET qty_on_hand = qty_on_hand + ? WHERE product_id = ?").run(
      delta,
      productId
    );
  } else {
    db.prepare(
      "INSERT INTO inventory (product_id, qty_on_hand, reorder_point, warehouse_location) VALUES (?, ?, 0, NULL)"
    ).run(productId, delta);
  }

  db.prepare(
    "INSERT INTO inventory_transactions (product_id, well_id, type, qty, txn_date, remarks) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(productId, wellId, type, qty, date, remarks);
}
