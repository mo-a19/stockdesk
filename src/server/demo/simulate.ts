import type { locations, products, stockLevels, stockMovements, transferItems, transfers } from "@/db/schema";
import { demoUsers } from "@/lib/demo";
import { valueOfChange } from "../services/stock";
import type { DemoDelivery } from "./orders";
import { demoLocations, demoProducts } from "./products";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const DAYS_OF_HISTORY = 90;

type Insert<T extends { $inferInsert: unknown }> = T["$inferInsert"];

/** Fixed ids, so that links to demo pages keep working after a reset. */
export const demoId = (group: number, index: number) =>
  `d3a00000-0000-4000-8000-${String(group).padStart(4, "0")}${String(index + 1).padStart(8, "0")}`;

/** A small random generator that always gives the same numbers for the same seed. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Plays through 90 days in the demo company and returns the rows to save.
 * It follows the same cost rules as the real app, but in memory, so a reset
 * needs only a few database calls.
 */
export function simulateDemo(workspaceId: string, now: Date, deliveries: DemoDelivery[]) {
  const random = createRandom(20260101);
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const [mara, teo, priya] = demoUsers;

  const locationRows = demoLocations.map((location, i) => ({
    id: demoId(1, i),
    workspaceId,
    ...location,
  })) satisfies Insert<typeof locations>[];
  const [warehouse, shop, stall] = locationRows.map((location) => location.id);

  const items = demoProducts.map(
    ([sku, name, category, price, cost, reorderLevel, reorderQuantity, opening, weekly], i) => ({
      row: {
        id: demoId(2, i),
        workspaceId,
        sku,
        name,
        category,
        priceMinor: BigInt(price),
        costMinor: BigInt(cost),
        reorderLevel,
        reorderQuantity,
        imageUrl: `/demo/${sku.toLowerCase()}.svg`,
        totalQuantity: 0,
        stockValueMinor: 0n,
        createdAt: new Date(now.getTime() - (DAYS_OF_HISTORY + 1) * DAY),
      } satisfies Insert<typeof products>,
      opening,
      weekly,
      levels: new Map<string, number>(),
    }),
  );
  type Item = (typeof items)[number];

  const movementRows: (Insert<typeof stockMovements> & { createdAt: Date })[] = [];
  const transferRows: Insert<typeof transfers>[] = [];
  const transferItemRows: Insert<typeof transferItems>[] = [];

  type Change = Pick<Insert<typeof stockMovements>, "type" | "reason" | "note" | "transferId" | "receiptId"> & {
    at: Date;
    user: { id: string; name: string };
    incomingValueMinor?: bigint;
  };

  function change(
    item: Item,
    locationId: string,
    amount: number,
    { at, user, incomingValueMinor, ...details }: Change,
  ) {
    const before = item.levels.get(locationId) ?? 0;
    // Never sell more than there is.
    const difference = Math.max(amount, -before);
    if (difference === 0) return;
    const isTransfer = details.type === "transfer_in" || details.type === "transfer_out";
    const valueChange = isTransfer ? 0n : valueOfChange(item.row, difference, incomingValueMinor);
    item.levels.set(locationId, before + difference);
    if (!isTransfer) {
      item.row.totalQuantity += difference;
      item.row.stockValueMinor += valueChange;
    }
    movementRows.push({
      ...details,
      workspaceId,
      productId: item.row.id,
      locationId,
      userId: user.id,
      userName: user.name,
      quantityBefore: before,
      quantityChange: difference,
      quantityAfter: before + difference,
      valueChangeMinor: valueChange,
      createdAt: at,
    });
  }

  function transfer(to: string, at: Date, note: string, wanted: { item: Item; quantity: number }[]) {
    const id = demoId(3, transferRows.length);
    const moved = wanted
      .map(({ item, quantity }) => ({ item, quantity: Math.min(quantity, item.levels.get(warehouse) ?? 0) }))
      .filter(({ quantity }) => quantity > 0);
    if (moved.length === 0) return;
    transferRows.push({
      id,
      workspaceId,
      fromLocationId: warehouse,
      toLocationId: to,
      note,
      userId: teo.id,
      userName: teo.name,
      requestId: id,
      createdAt: at,
    });
    for (const { item, quantity } of moved) {
      const shared = { at, user: teo, reason: "transfer", note, transferId: id };
      change(item, warehouse, -quantity, { ...shared, type: "transfer_out" });
      change(item, to, quantity, { ...shared, type: "transfer_in" });
      transferItemRows.push({ workspaceId, transferId: id, productId: item.row.id, quantity });
    }
  }

  // Hours are in UTC. Shifted so they look like daytime in most of Europe and America.
  const moment = (daysAgo: number, hour: number) =>
    new Date(Math.min(now.getTime() - 5 * 60_000, now.getTime() - daysAgo * DAY - (now.getTime() % DAY) + (hour + 5) * HOUR + between(0, 59) * 60_000));

  const forSale = items.filter((item) => item.row.category !== "Packaging");
  const packaging = items.filter((item) => item.row.category === "Packaging");

  for (const item of items) {
    change(item, warehouse, item.opening, {
      type: "in",
      reason: "opening",
      note: "Counted when we started using StockDesk",
      at: moment(DAYS_OF_HISTORY, 9),
      user: mara,
    });
  }

  for (let daysAgo = DAYS_OF_HISTORY - 1; daysAgo >= 1; daysAgo--) {
    const day = DAYS_OF_HISTORY - daysAgo;

    for (const delivery of deliveries.filter((row) => row.daysAgo === daysAgo)) {
      const item = items.find((row) => row.row.id === delivery.productId);
      if (!item) throw new Error("Unknown product in a demo delivery");
      change(item, delivery.locationId, delivery.quantity, {
        type: "receipt",
        reason: "receipt",
        note: delivery.note,
        receiptId: delivery.receiptId,
        incomingValueMinor: delivery.valueMinor,
        at: delivery.at,
        user: priya,
      });
    }

    // Every two weeks the shop is filled up, and the market stall in between.
    if (day % 14 === 1) {
      transfer(
        shop,
        moment(daysAgo, 8),
        "Shop refill",
        forSale.map((item) => ({
          item,
          quantity: Math.max(0, Math.ceil(item.weekly * 1.8) - (item.levels.get(shop) ?? 0)),
        })),
      );
    }
    if (day % 14 === 8) {
      transfer(
        stall,
        moment(daysAgo, 8),
        "Weekend market",
        forSale
          .filter((_, i) => i % 3 === 0)
          .map((item) => ({
            item,
            quantity: Math.max(0, Math.ceil(item.weekly * 0.8) - (item.levels.get(stall) ?? 0)),
          })),
      );
    }

    // Sales are recorded once a week per product, on different days.
    for (const [i, item] of forSale.entries()) {
      if (day % 7 !== i % 7) continue;
      const sold = Math.round(item.weekly * (0.6 + random() * 0.8));
      const place = i % 3 === 0 && day % 14 > 8 ? stall : shop;
      change(item, place, -sold, { type: "out", reason: "sold", at: moment(daysAgo, 17), user: priya });
    }
    if (day % 7 === 5) {
      for (const item of packaging) {
        const used = Math.round(item.weekly * (0.7 + random() * 0.6));
        change(item, warehouse, -used, { type: "out", reason: "used", at: moment(daysAgo, 16), user: priya });
      }
    }

    // Now and then something breaks, comes back or was counted wrong.
    if (day % 11 === 4) {
      const item = forSale[between(0, forSale.length - 1)];
      change(item, shop, -between(1, 2), {
        type: "out",
        reason: "damaged",
        note: "Broken on the shelf",
        at: moment(daysAgo, 12),
        user: priya,
      });
    }
    if (day % 13 === 6) {
      const item = forSale[between(0, forSale.length - 1)];
      change(item, shop, 1, {
        type: "in",
        reason: "returned",
        note: "Unused, back on the shelf",
        at: moment(daysAgo, 14),
        user: priya,
      });
    }
    if (day % 30 === 25) {
      for (const item of [items[between(0, 10)], items[between(11, 20)], items[between(21, 30)]]) {
        change(item, warehouse, random() > 0.4 ? -between(1, 3) : between(1, 2), {
          type: "count",
          reason: "count",
          note: "Monthly count",
          at: moment(daysAgo, 10),
          user: teo,
        });
      }
    }
  }

  const levelRows: Insert<typeof stockLevels>[] = items.flatMap((item) =>
    [...item.levels].map(([locationId, quantity]) => ({
      workspaceId,
      productId: item.row.id,
      locationId,
      quantity,
    })),
  );

  return {
    locations: locationRows,
    products: items.map((item) => item.row),
    stockLevels: levelRows,
    transfers: transferRows,
    transferItems: transferItemRows,
    stockMovements: movementRows,
  };
}
