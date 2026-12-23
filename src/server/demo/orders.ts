import type {
  OrderStatus,
  receiptItems,
  receipts,
  purchaseOrderEvents,
  purchaseOrderItems,
  purchaseOrders,
  supplierContacts,
  supplierProducts,
  suppliers,
} from "@/db/schema";
import { demoUsers } from "@/lib/demo";
import { landedCosts } from "@/lib/landed-cost";
import { dayFromNow, orderName } from "@/lib/orders";
import { demoProducts } from "./products";

type Insert<T extends { $inferInsert: unknown }> = T["$inferInsert"];

type DemoSupplier = {
  name: string;
  email: string;
  phone: string;
  address: string;
  leadTimeDays: number;
  notes?: string;
  contacts: [name: string, jobTitle: string, email: string, phone: string][];
  /** Starts the supplier's own product codes. */
  code: string;
  products: string[];
  /** Products they also sell, but at a higher price than the usual supplier. */
  alsoSells?: string[];
};

const demoSuppliers: DemoSupplier[] = [
  {
    name: "Kiln & Hearth Ceramics",
    email: "orders@kilnandhearth.example",
    phone: "+1 555 0101",
    address: "3 Furnace Yard\nStokely 4120",
    leadTimeDays: 21,
    notes: "Mugs are packed in boxes of 12.",
    contacts: [
      ["Odile Marchetti", "Sales", "odile@kilnandhearth.example", "+1 555 0102"],
      ["Bram Oyelaran", "Shipping", "bram@kilnandhearth.example", ""],
    ],
    code: "KH",
    products: ["KIT-101", "KIT-102", "KIT-110", "KIT-124", "KIT-140", "KIT-141", "GAR-210", "GAR-211", "GAR-212"],
  },
  {
    name: "Thornbury Garden Tools",
    email: "trade@thornbury.example",
    phone: "+1 555 0111",
    address: "Mill Lane 8\nThornbury 2205",
    leadTimeDays: 10,
    contacts: [["Isolde Kamara", "Trade accounts", "isolde@thornbury.example", "+1 555 0112"]],
    code: "TGT",
    products: ["GAR-201", "GAR-202", "GAR-205", "GAR-220", "GAR-224", "GAR-230", "GAR-241"],
  },
  {
    name: "Northlight Candle Works",
    email: "hello@northlight.example",
    phone: "+1 555 0121",
    address: "Harbour Road 41\nNorthlight 7003",
    leadTimeDays: 14,
    contacts: [["Runa Castellano", "Owner", "runa@northlight.example", "+1 555 0121"]],
    code: "NL",
    products: ["HOM-301", "HOM-302", "HOM-303", "HOM-342"],
  },
  {
    name: "Marsh & Weaver Textiles",
    email: "wholesale@marshweaver.example",
    phone: "+1 555 0131",
    address: "The Loom House\nWeaver Street 12\nMarshfield 5510",
    leadTimeDays: 28,
    notes: "Closed for two weeks in August.",
    contacts: [
      ["Tobiah Lindgren", "Wholesale", "tobiah@marshweaver.example", "+1 555 0132"],
      ["Saoirse Bello", "Accounts", "accounts@marshweaver.example", ""],
    ],
    code: "MW",
    products: ["KIT-120", "HOM-310", "HOM-311", "HOM-320", "HOM-321", "HOM-335"],
  },
  {
    name: "Olive Grove Homeware",
    email: "orders@olivegrove.example",
    phone: "+1 555 0141",
    address: "Quarry Park, Unit 9\nOlivedale 3300",
    leadTimeDays: 18,
    contacts: [["Mateus Halvorsen", "Sales", "mateus@olivegrove.example", "+1 555 0142"]],
    code: "OG",
    products: ["KIT-115", "KIT-116", "KIT-131", "KIT-132", "HOM-330"],
    alsoSells: ["KIT-110", "KIT-124"],
  },
  {
    name: "Paperlane Supply",
    email: "sales@paperlane.example",
    phone: "+1 555 0151",
    address: "Pulp Street 77\nLanesborough 1804",
    leadTimeDays: 7,
    contacts: [["Yusra Penhaligon", "Customer service", "yusra@paperlane.example", "+1 555 0152"]],
    code: "PL",
    products: [
      "STA-401", "STA-402", "STA-410", "STA-415", "STA-422", "STA-423",
      "PAC-501", "PAC-502", "PAC-510",
    ],
    alsoSells: ["GAR-220"],
  },
];

type Step = "created" | "approved" | "sent" | "cancelled";

type DemoOrder = {
  supplier: number;
  location: number;
  status: OrderStatus;
  /** Days before now for each step. */
  steps: [Step, number][];
  /** Days after today. Negative means the delivery is late. */
  expectedIn?: number;
  notes?: string;
  items: [sku: string, quantity: number][];
  /** What arrived, in the order of `items`. Shipping and duty are in cents. */
  deliveries?: { daysAgo: number; shipping: number; duty: number; note?: string; quantities: number[] }[];
};

const received = (
  supplier: number,
  created: number,
  daysAgo: number,
  [shipping, duty]: [number, number],
  items: [string, number][],
): DemoOrder => ({
  supplier,
  location: 0,
  status: "received",
  steps: [["created", created], ["approved", created], ["sent", created - 1]],
  expectedIn: -daysAgo,
  items,
  deliveries: [{ daysAgo, shipping, duty, quantities: items.map(([, quantity]) => quantity) }],
});

/** Numbered by the day they were created. New ones go at the end, so links to the others keep working. */
const demoOrders: DemoOrder[] = [
  {
    supplier: 4,
    location: 0,
    status: "cancelled",
    steps: [["created", 34], ["approved", 33], ["cancelled", 31]],
    items: [["KIT-110", 24], ["KIT-124", 30]],
  },
  {
    supplier: 1,
    location: 0,
    status: "sent",
    steps: [["created", 14], ["approved", 13], ["sent", 13]],
    expectedIn: -3,
    items: [["GAR-230", 20], ["GAR-202", 24], ["GAR-205", 24]],
  },
  {
    supplier: 3,
    location: 0,
    status: "sent",
    steps: [["created", 9], ["approved", 8], ["sent", 7]],
    expectedIn: 21,
    notes: "Please deliver on a weekday between 8:00 and 16:00.",
    items: [["HOM-310", 16], ["HOM-320", 28], ["KIT-120", 100]],
  },
  {
    supplier: 0,
    location: 0,
    status: "approved",
    steps: [["created", 3], ["approved", 2]],
    items: [["KIT-140", 24], ["GAR-210", 150], ["KIT-101", 72]],
  },
  {
    supplier: 5,
    location: 1,
    status: "draft",
    steps: [["created", 1]],
    items: [["STA-422", 200], ["PAC-502", 400], ["STA-402", 40]],
  },
  {
    supplier: 4,
    location: 0,
    status: "partly_received",
    steps: [["created", 25], ["approved", 24], ["sent", 23]],
    expectedIn: -5,
    items: [["KIT-116", 20], ["KIT-132", 48], ["HOM-330", 60]],
    deliveries: [{ daysAgo: 4, shipping: 4275, duty: 0, note: "Hooks follow next week", quantities: [12, 48, 0] }],
  },
  {
    supplier: 3,
    location: 0,
    status: "received",
    steps: [["created", 58], ["approved", 57], ["sent", 56]],
    expectedIn: -28,
    items: [["KIT-120", 100], ["HOM-320", 28]],
    deliveries: [
      { daysAgo: 30, shipping: 3850, duty: 2115, quantities: [60, 28] },
      { daysAgo: 26, shipping: 1290, duty: 860, note: "Rest of the tea towels", quantities: [40, 0] },
    ],
  },
  received(5, 79, 71, [2400, 0], [["PAC-501", 500], ["STA-401", 80], ["STA-422", 200]]),
  received(0, 85, 63, [6890, 4125], [["KIT-101", 72], ["KIT-102", 72], ["GAR-210", 150]]),
  received(1, 60, 49, [2750, 0], [["GAR-201", 48], ["GAR-241", 200]]),
  received(2, 55, 40, [3175, 1540], [["HOM-301", 60], ["HOM-302", 60]]),
  received(4, 38, 20, [2980, 0], [["KIT-131", 60], ["KIT-115", 30]]),
  received(5, 18, 11, [1450, 0], [["STA-401", 80], ["STA-415", 60]]),
  received(0, 72, 50, [7240, 4460], [["KIT-110", 24], ["KIT-141", 120], ["GAR-211", 100], ["GAR-212", 32]]),
  received(0, 32, 12, [4180, 2725], [["KIT-101", 72], ["KIT-102", 72]]),
  received(1, 46, 35, [2960, 0], [["GAR-202", 48], ["GAR-205", 24], ["GAR-220", 120]]),
  received(2, 76, 62, [3340, 1680], [["HOM-301", 60], ["HOM-302", 60], ["HOM-342", 40]]),
  received(3, 84, 55, [4890, 3920], [["HOM-311", 16], ["HOM-321", 20], ["HOM-320", 28]]),
  received(4, 66, 48, [3875, 0], [["KIT-115", 30], ["KIT-131", 60], ["KIT-132", 48], ["HOM-330", 60]]),
  received(5, 44, 36, [2650, 0], [["STA-401", 80], ["STA-402", 40], ["STA-410", 50], ["STA-422", 200], ["PAC-501", 500]]),
  received(4, 24, 6, [3120, 0], [["KIT-115", 60], ["KIT-131", 60]]),
  received(2, 22, 8, [3410, 1590], [["HOM-301", 60], ["HOM-302", 60], ["HOM-342", 40]]),
];

const FIRST_NUMBER = 1001;

/** One product of a delivery, for the stock simulation. */
export type DemoDelivery = {
  daysAgo: number;
  at: Date;
  receiptId: string;
  productId: string;
  locationId: string;
  quantity: number;
  valueMinor: bigint;
  note: string;
};

/** Suppliers and orders of the demo company. Must be saved after its products and locations. */
export function demoPurchasing(
  workspaceId: string,
  now: Date,
  demoId: (group: number, index: number) => string,
) {
  const [, teo, priya] = demoUsers;
  const daysAgo = (days: number, minutes = 0) => new Date(now.getTime() - days * 86_400_000 + minutes * 60_000);
  const productIndex = (sku: string) => {
    const index = demoProducts.findIndex((product) => product[0] === sku);
    if (index < 0) throw new Error(`Unknown demo product ${sku}`);
    return index;
  };

  const links = demoSuppliers.flatMap((supplier, s) =>
    [...supplier.products, ...(supplier.alsoSells ?? [])].map((sku, i) => {
      const preferred = i < supplier.products.length;
      const usual = BigInt(demoProducts[productIndex(sku)][4]);
      return {
        workspaceId,
        supplierId: demoId(4, s),
        productId: demoId(2, productIndex(sku)),
        supplierSku: `${supplier.code}-${2010 + i * 15}`,
        costMinor: preferred ? usual : (usual * 108n) / 100n,
        preferred,
      };
    }),
  ) satisfies Insert<typeof supplierProducts>[];

  const orderRows: Insert<typeof purchaseOrders>[] = [];
  const itemRows: Insert<typeof purchaseOrderItems>[] = [];
  const eventRows: Insert<typeof purchaseOrderEvents>[] = [];
  const receiptRows: Insert<typeof receipts>[] = [];
  const receiptItemRows: Insert<typeof receiptItems>[] = [];
  const deliveries: DemoDelivery[] = [];
  const byAge = [...demoOrders].sort((a, b) => b.steps[0][1] - a.steps[0][1]);
  for (const [o, order] of demoOrders.entries()) {
    const id = demoId(5, o);
    const supplierId = demoId(4, order.supplier);
    const sent = order.steps.find(([step]) => step === "sent");
    const number = FIRST_NUMBER + byAge.indexOf(order);
    orderRows.push({
      id,
      workspaceId,
      number,
      supplierId,
      locationId: demoId(1, order.location),
      status: order.status,
      expectedOn: order.expectedIn === undefined ? null : dayFromNow(order.expectedIn, now),
      notes: order.notes ?? "",
      version: order.steps.length + (order.deliveries?.length ?? 0),
      requestId: id,
      sentAt: sent ? daysAgo(sent[1], 25) : null,
      createdAt: daysAgo(order.steps[0][1]),
    });
    for (const [position, [sku, quantity]] of order.items.entries()) {
      const product = productIndex(sku);
      const link = links.find((row) => row.supplierId === supplierId && row.productId === demoId(2, product));
      if (!link) throw new Error(`${demoSuppliers[order.supplier].name} doesn't sell ${sku}`);
      itemRows.push({
        id: demoId(6, o * 100 + position),
        workspaceId,
        orderId: id,
        productId: link.productId,
        position,
        sku,
        name: demoProducts[product][1],
        supplierSku: link.supplierSku,
        quantity,
        receivedQuantity: (order.deliveries ?? []).reduce((sum, delivery) => sum + delivery.quantities[position], 0),
        unitCostMinor: link.costMinor,
      });
    }
    for (const [i, [action, days]] of order.steps.entries()) {
      eventRows.push({
        workspaceId,
        orderId: id,
        action,
        userId: teo.id,
        userName: teo.name,
        createdAt: i === 0 ? daysAgo(days) : daysAgo(days, 25 * i),
      });
    }
    for (const [d, delivery] of (order.deliveries ?? []).entries()) {
      const receiptId = demoId(7, receiptRows.length);
      // Before the shop is filled up in the morning, see simulate.ts.
      const at = new Date(now.getTime() - delivery.daysAgo * 86_400_000 - (now.getTime() % 86_400_000) + 12 * 3_600_000);
      const lines = itemRows
        .filter((item) => item.orderId === id)
        .flatMap((item, i) => (delivery.quantities[i] ? [{ ...item, quantity: delivery.quantities[i] }] : []));
      const costs = landedCosts(lines, BigInt(delivery.shipping), BigInt(delivery.duty));
      receiptRows.push({
        id: receiptId,
        workspaceId,
        orderId: id,
        locationId: demoId(1, order.location),
        shippingMinor: BigInt(delivery.shipping),
        dutyMinor: BigInt(delivery.duty),
        note: delivery.note ?? "",
        userId: priya.id,
        userName: priya.name,
        requestId: receiptId,
        createdAt: at,
      });
      for (const [i, line] of lines.entries()) {
        const { goodsMinor, shippingMinor, dutyMinor, totalMinor } = costs[i];
        const { productId, quantity } = line;
        receiptItemRows.push({
          workspaceId,
          receiptId,
          orderItemId: line.id ?? "",
          productId,
          quantity,
          goodsMinor,
          shippingMinor,
          dutyMinor,
        });
        deliveries.push({
          daysAgo: delivery.daysAgo,
          at,
          receiptId,
          productId,
          locationId: demoId(1, order.location),
          quantity,
          valueMinor: totalMinor,
          note: orderName(number),
        });
      }
      const last = d === (order.deliveries?.length ?? 0) - 1 && order.status === "received";
      eventRows.push({
        workspaceId,
        orderId: id,
        action: last ? "received_all" : "received_part",
        userId: priya.id,
        userName: priya.name,
        createdAt: at,
      });
    }
  }

  return {
    suppliers: demoSuppliers.map(({ name, email, phone, address, leadTimeDays, notes }, s) => ({
      id: demoId(4, s),
      workspaceId,
      name,
      email,
      phone,
      address,
      leadTimeDays,
      notes: notes ?? "",
    })) satisfies Insert<typeof suppliers>[],
    contacts: demoSuppliers.flatMap((supplier, s) =>
      supplier.contacts.map(([name, jobTitle, email, phone], i) => ({
        workspaceId,
        supplierId: demoId(4, s),
        name,
        jobTitle,
        email,
        phone,
        createdAt: daysAgo(91, i),
      })),
    ) satisfies Insert<typeof supplierContacts>[],
    links,
    orders: orderRows,
    items: itemRows,
    events: eventRows,
    receipts: receiptRows,
    receiptItems: receiptItemRows,
    deliveries,
    nextOrderNumber: FIRST_NUMBER + demoOrders.length,
  };
}
