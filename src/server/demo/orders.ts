import type {
  OrderStatus,
  purchaseOrderEvents,
  purchaseOrderItems,
  purchaseOrders,
  supplierContacts,
  supplierProducts,
  suppliers,
} from "@/db/schema";
import { demoUsers } from "@/lib/demo";
import { dayFromNow } from "@/lib/orders";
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
};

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
    items: [["GAR-230", 20], ["GAR-224", 60], ["GAR-205", 24]],
  },
  {
    supplier: 3,
    location: 0,
    status: "sent",
    steps: [["created", 9], ["approved", 8], ["sent", 7]],
    expectedIn: 21,
    notes: "Please deliver on a weekday between 8:00 and 16:00.",
    items: [["HOM-310", 16], ["HOM-335", 24], ["KIT-120", 100]],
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
    items: [["STA-423", 200], ["PAC-502", 400], ["PAC-510", 48]],
  },
];

const FIRST_NUMBER = 1001;

/** Suppliers and orders of the demo company. Must be saved after its products and locations. */
export function demoPurchasing(
  workspaceId: string,
  now: Date,
  demoId: (group: number, index: number) => string,
) {
  const [, teo] = demoUsers;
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
  for (const [o, order] of demoOrders.entries()) {
    const id = demoId(5, o);
    const supplierId = demoId(4, order.supplier);
    const sent = order.steps.find(([step]) => step === "sent");
    orderRows.push({
      id,
      workspaceId,
      number: FIRST_NUMBER + o,
      supplierId,
      locationId: demoId(1, order.location),
      status: order.status,
      expectedOn: order.expectedIn === undefined ? null : dayFromNow(order.expectedIn, now),
      notes: order.notes ?? "",
      version: order.steps.length,
      requestId: id,
      sentAt: sent ? daysAgo(sent[1], 25) : null,
      createdAt: daysAgo(order.steps[0][1]),
    });
    for (const [position, [sku, quantity]] of order.items.entries()) {
      const product = productIndex(sku);
      const link = links.find((row) => row.supplierId === supplierId && row.productId === demoId(2, product));
      if (!link) throw new Error(`${demoSuppliers[order.supplier].name} doesn't sell ${sku}`);
      itemRows.push({
        workspaceId,
        orderId: id,
        productId: link.productId,
        position,
        sku,
        name: demoProducts[product][1],
        supplierSku: link.supplierSku,
        quantity,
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
        createdAt: i === 0 ? daysAgo(days) : daysAgo(days, 25),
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
    nextOrderNumber: FIRST_NUMBER + demoOrders.length,
  };
}
