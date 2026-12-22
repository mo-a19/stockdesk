/**
 * Products of the made-up demo company.
 * [SKU, name, category, price, usual cost, reorder level, reorder quantity, opening stock, sold per week]
 * Prices are in cents. Sales per week decide which products run low.
 */
export type DemoProduct = readonly [string, string, string, number, number, number, number, number, number];

export const demoProducts: DemoProduct[] = [
  ["KIT-101", "Stoneware mug, moss", "Kitchen", 1600, 540, 36, 72, 180, 11],
  ["KIT-102", "Stoneware mug, oat", "Kitchen", 1600, 540, 36, 72, 170, 10],
  ["KIT-110", "Serving bowl, 28 cm", "Kitchen", 4200, 1680, 12, 24, 48, 2],
  ["KIT-115", "Olive wood board, medium", "Kitchen", 3800, 1450, 15, 30, 70, 4],
  ["KIT-116", "Olive wood board, large", "Kitchen", 5400, 2180, 10, 20, 34, 2],
  ["KIT-120", "Linen tea towel, stripe", "Kitchen", 1400, 430, 40, 100, 190, 14],
  ["KIT-124", "Enamel pie dish", "Kitchen", 2200, 860, 15, 30, 52, 2],
  ["KIT-131", "Glass storage jar, 1 L", "Kitchen", 1250, 410, 30, 60, 140, 8],
  ["KIT-132", "Glass storage jar, 2 L", "Kitchen", 1650, 590, 24, 48, 96, 5],
  ["KIT-140", "Coffee dripper, white", "Kitchen", 2400, 920, 12, 24, 50, 4],
  ["KIT-141", "Paper filters, pack of 100", "Kitchen", 750, 210, 50, 120, 260, 17],
  ["GAR-201", "Hand trowel, ash handle", "Garden", 1900, 720, 24, 48, 110, 6],
  ["GAR-202", "Hand fork, ash handle", "Garden", 1900, 720, 24, 48, 90, 4],
  ["GAR-205", "Bypass pruners", "Garden", 3400, 1390, 12, 24, 58, 3],
  ["GAR-210", "Terracotta pot, 14 cm", "Garden", 650, 190, 60, 150, 380, 24],
  ["GAR-211", "Terracotta pot, 20 cm", "Garden", 1100, 340, 40, 100, 220, 13],
  ["GAR-212", "Terracotta pot, 30 cm", "Garden", 2400, 880, 16, 32, 66, 3],
  ["GAR-220", "Jute twine, 120 m", "Garden", 550, 150, 50, 120, 240, 12],
  ["GAR-224", "Copper plant labels, 10 pack", "Garden", 1200, 380, 20, 60, 68, 5],
  ["GAR-230", "Galvanised watering can, 5 L", "Garden", 3200, 1280, 10, 20, 34, 3],
  ["GAR-241", "Wildflower seed mix, 50 g", "Garden", 480, 120, 80, 200, 360, 19],
  ["HOM-301", "Soy candle, fig", "Home", 2200, 760, 30, 60, 134, 10],
  ["HOM-302", "Soy candle, cedar", "Home", 2200, 760, 30, 60, 140, 8],
  ["HOM-303", "Soy candle, unscented", "Home", 2000, 700, 18, 36, 44, 1],
  ["HOM-310", "Wool throw, charcoal", "Home", 8900, 3950, 8, 16, 27, 2],
  ["HOM-311", "Wool throw, rust", "Home", 8900, 3950, 8, 16, 30, 1],
  ["HOM-320", "Seagrass basket, small", "Home", 2600, 980, 14, 28, 62, 3],
  ["HOM-321", "Seagrass basket, large", "Home", 4400, 1760, 10, 20, 38, 2],
  ["HOM-330", "Brass wall hook", "Home", 1300, 420, 30, 60, 128, 6],
  ["HOM-335", "Cotton doormat", "Home", 2900, 1120, 12, 24, 25, 2],
  ["HOM-342", "Beeswax polish, 200 ml", "Home", 1500, 520, 20, 40, 88, 4],
  ["STA-401", "Lined notebook, A5", "Stationery", 1200, 390, 40, 80, 190, 12],
  ["STA-402", "Plain sketchbook, A4", "Stationery", 1800, 640, 20, 40, 82, 4],
  ["STA-410", "Brass pencil sharpener", "Stationery", 900, 280, 25, 50, 90, 3],
  ["STA-415", "Pencil set, 12 pack", "Stationery", 1400, 460, 30, 60, 98, 7],
  ["STA-422", "Letterpress card, thank you", "Stationery", 450, 110, 80, 200, 340, 22],
  ["STA-423", "Letterpress card, birthday", "Stationery", 450, 110, 80, 200, 330, 25],
  ["PAC-501", "Kraft mailing box, small", "Packaging", 0, 45, 200, 500, 1400, 85],
  ["PAC-502", "Kraft mailing box, medium", "Packaging", 0, 68, 150, 400, 760, 52],
  ["PAC-510", "Paper tape, 50 m", "Packaging", 0, 310, 20, 48, 58, 4],
];

export const demoLocations = [
  { name: "Riverside warehouse", address: "Unit 4, 18 Quayside Road" },
  { name: "High Street shop", address: "52 High Street" },
  { name: "Market stall store", address: "Bay 7, Old Corn Hall" },
] as const;
