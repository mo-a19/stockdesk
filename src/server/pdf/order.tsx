import path from "node:path";
import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Workspace } from "@/db/schema";
import { formatMoney } from "@/lib/money";
import { formatDay, orderName, orderStatusLabels } from "@/lib/orders";
import { formatQuantity } from "@/lib/stock";
import type { OrderDetails } from "../services/orders";

// Each font file covers one group of letters. The PDF tries them in this order.
const alphabets = ["latin", "latin-ext", "greek", "cyrillic"] as const;
const fontFiles = path.join(process.cwd(), "node_modules", "@fontsource", "noto-sans", "files");
for (const alphabet of alphabets) {
  Font.register({
    family: `Noto ${alphabet}`,
    fonts: ([400, 600] as const).map((fontWeight) => ({
      src: path.join(fontFiles, `noto-sans-${alphabet}-${fontWeight}-normal.woff`),
      fontWeight,
    })),
  });
}
// Never split words with a hyphen: product codes would become unreadable.
Font.registerHyphenationCallback((word) => [word]);

const ink = "#17231e";
const soft = "#5a6862";
const line = "#d5dcd8";
const green = "#17573f";

const styles = StyleSheet.create({
  page: {
    fontFamily: alphabets.map((alphabet) => `Noto ${alphabet}`),
    fontSize: 9.5,
    lineHeight: 1.45,
    color: ink,
    paddingTop: 44,
    paddingBottom: 60,
    paddingHorizontal: 44,
  },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 24 },
  company: { fontSize: 13, fontWeight: 600, lineHeight: 1.3, marginBottom: 4 },
  title: { fontSize: 20, fontWeight: 600, color: green, lineHeight: 1.2 },
  heading: { alignItems: "flex-end" },
  notice: { marginTop: 14, padding: 8, borderWidth: 1, borderColor: line, color: soft },
  blocks: { flexDirection: "row", gap: 24, marginTop: 24, marginBottom: 24 },
  block: { flex: 1 },
  label: { fontSize: 8.5, color: soft, marginBottom: 2 },
  strong: { fontWeight: 600 },
  head: { flexDirection: "row", borderBottomWidth: 1.5, borderBottomColor: green, paddingBottom: 5, color: soft },
  row: { flexDirection: "row", borderBottomWidth: 0.75, borderBottomColor: line, paddingVertical: 6 },
  product: { flex: 1, paddingRight: 12 },
  code: { width: 90, paddingRight: 8 },
  quantity: { width: 52, textAlign: "right" },
  cost: { width: 78, textAlign: "right" },
  total: { width: 88, textAlign: "right" },
  sum: { flexDirection: "row", justifyContent: "flex-end", alignItems: "baseline", gap: 24, marginTop: 12 },
  sumValue: { fontSize: 13, fontWeight: 600 },
  notes: { marginTop: 24 },
  footer: {
    position: "absolute",
    top: 800,
    left: 44,
    right: 44,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8.5,
    lineHeight: 1.2,
    color: soft,
  },
});

type Company = Pick<Workspace, "name" | "email" | "phone" | "address" | "taxNumber" | "currency">;
type Props = OrderDetails & { company: Company };

function OrderDocument({ order, supplier, location, items, totalMinor, company }: Props) {
  const { currency } = company;
  const name = orderName(order.number);
  const notice =
    order.status === "draft"
      ? "This is a draft. It is not an order yet."
      : order.status === "cancelled"
        ? "This order was cancelled. Please don't deliver it."
        : null;
  const orderedOn = (order.sentAt ?? order.createdAt).toISOString().slice(0, 10);
  return (
    <Document title={`${name} ${company.name}`} author={company.name} creator="StockDesk" producer="StockDesk" language="en">
      <Page size="A4" style={styles.page}>
        <View style={styles.footer} fixed>
          <Text>{`${name}, ${orderStatusLabels[order.status].toLowerCase()}`}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
        <View style={styles.top}>
          <View style={{ flex: 1 }}>
            <Text style={styles.company}>{company.name}</Text>
            {[company.address, company.email, company.phone, company.taxNumber && `Tax number ${company.taxNumber}`]
              .filter(Boolean)
              .map((detail) => (
                <Text key={detail} style={{ color: soft }}>
                  {detail}
                </Text>
              ))}
          </View>
          <View style={styles.heading}>
            <Text style={styles.title}>Purchase order</Text>
            <Text style={styles.strong}>{name}</Text>
          </View>
        </View>
        {notice && <Text style={styles.notice}>{notice}</Text>}

        <View style={styles.blocks}>
          <View style={styles.block}>
            <Text style={styles.label}>Supplier</Text>
            <Text style={styles.strong}>{supplier.name}</Text>
            {supplier.address !== "" && <Text>{supplier.address}</Text>}
            {supplier.email !== "" && <Text>{supplier.email}</Text>}
          </View>
          <View style={styles.block}>
            <Text style={styles.label}>Deliver to</Text>
            <Text style={styles.strong}>{company.name}</Text>
            <Text>{location.name}</Text>
            {location.address !== "" && <Text>{location.address}</Text>}
          </View>
          <View style={styles.block}>
            <Text style={styles.label}>{order.sentAt ? "Order date" : "Created"}</Text>
            <Text style={{ marginBottom: 6 }}>{formatDay(orderedOn)}</Text>
            {order.expectedOn && (
              <>
                <Text style={styles.label}>Expected delivery</Text>
                <Text>{formatDay(order.expectedOn)}</Text>
              </>
            )}
          </View>
        </View>

        <View style={styles.head} fixed>
          <Text style={styles.product}>Product</Text>
          <Text style={styles.code}>Your code</Text>
          <Text style={styles.quantity}>Quantity</Text>
          <Text style={styles.cost}>Unit cost</Text>
          <Text style={styles.total}>Total</Text>
        </View>
        {items.map((item) => (
          <View key={item.id} style={styles.row} wrap={false}>
            <View style={styles.product}>
              <Text style={styles.strong}>{item.name}</Text>
              <Text style={{ color: soft, fontSize: 8.5 }}>Our code {item.sku}</Text>
            </View>
            <Text style={styles.code}>{item.supplierSku}</Text>
            <Text style={styles.quantity}>{formatQuantity(item.quantity)}</Text>
            <Text style={styles.cost}>{formatMoney(item.unitCostMinor, currency)}</Text>
            <Text style={styles.total}>{formatMoney(item.unitCostMinor * BigInt(item.quantity), currency)}</Text>
          </View>
        ))}
        <View style={styles.sum} wrap={false}>
          <Text>Order total ({currency})</Text>
          <Text style={styles.sumValue}>{formatMoney(totalMinor, currency)}</Text>
        </View>

        {order.notes !== "" && (
          <View style={styles.notes}>
            <Text style={styles.label}>Notes</Text>
            <Text>{order.notes}</Text>
          </View>
        )}
      </Page>
    </Document>
  );
}

export const renderOrderPdf = (props: Props): Promise<Buffer> => renderToBuffer(<OrderDocument {...props} />);
