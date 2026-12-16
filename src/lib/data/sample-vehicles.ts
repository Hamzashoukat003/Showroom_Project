import { slugify } from "./filters";
import { PANELS, type Check, type Inspection, type PanelCondition, type PanelKey, type Vehicle } from "@/lib/types";

/* Sample stock, used only while no live showroom is configured. */

type Report = {
  on: string;
  overall: string;
  remarks: string;
  tread: [number, number, number, number, number];
  panels?: Partial<Record<PanelKey, PanelCondition>>;
  issues?: Record<string, [Check["result"], string]>;
  pending?: string[];
  na?: string[];
};

const MECHANICAL = ["Engine condition", "Engine noise", "Engine leakage", "Transmission", "Clutch", "Suspension", "Steering", "Brakes", "Cooling system", "Battery", "Exhaust", "Electrical system"];
const INTERIOR = ["Dashboard", "Seats", "Upholstery", "Roof lining", "Floor carpets", "Air conditioning", "Infotainment", "Power windows", "Central locking", "Steering controls", "Instrument cluster"];
const DOCUMENTS = ["Registration book or smart card", "Original file", "Engine number", "Chassis number", "Token tax", "Excise record", "Ownership", "Auction sheet"];

function report(r: Report): Inspection {
  const check = (item: string): Check => {
    if (r.na?.includes(item)) return { item, result: "Not applicable" };
    const issue = r.issues?.[item];
    return issue ? { item, result: issue[0], note: issue[1] } : { item, result: "Good" };
  };
  return {
    inspectedOn: r.on,
    overall: r.overall,
    remarks: r.remarks,
    panels: Object.fromEntries(Object.keys(PANELS).map((k) => [k, r.panels?.[k as PanelKey] ?? "Original"])) as Inspection["panels"],
    mechanical: MECHANICAL.map(check),
    interior: INTERIOR.map(check),
    tyres: ["Front left", "Front right", "Rear left", "Rear right", "Spare"].map((position, i) => ({ position, treadPercent: r.tread[i] })),
    documents: DOCUMENTS.map((item) => ({
      item,
      status: r.na?.includes(item) ? "Not applicable" : r.pending?.includes(item) ? "Pending" : "Verified",
    })),
  };
}

type Defaulted = "doors" | "seats" | "condition" | "batteryKwh" | "status" | "featured";
type Row = Omit<Vehicle, "id" | "slug" | "ref" | "isNew" | "images" | "inspection" | Defaulted> &
  Partial<Pick<Vehicle, Defaulted>> & { photos: string[]; report?: Report };

const rows: Row[] = [
  {
    make: "Toyota", model: "Fortuner", variant: "2.8 Sigma 4", year: 2021, registrationYear: 2021, registeredIn: "Islamabad",
    price: 15850000, mileageKm: 48200, fuel: "Diesel", transmission: "Automatic", engineCc: 2755, body: "SUV", drive: "4WD", seats: 7,
    color: "Super White", city: "Lahore", featured: true, publishedOn: "2026-12-09", updatedOn: "2026-12-12", photos: ["fortuner-by-4"],
    features: ["Low-range gearbox", "Leather seats", "Rear differential lock", "Cruise control", "Push start", "Rear air conditioning", "Powered tailgate"],
    summary: "A one-owner Sigma 4 used mostly on the motorway. The rear bumper has been repainted after a parking scrape; every other panel carries its factory paint.",
    report: { on: "2026-12-07", overall: "Very good", remarks: "Strong mechanically. Rear bumper repaint is cosmetic. Front brake pads have about a third of their life left.", tread: [70, 70, 65, 65, 95], panels: { rearBumper: "Repainted" }, issues: { Brakes: ["Fair", "Front pads at about 35 percent"] }, na: ["Clutch", "Auction sheet"] },
  },
  {
    make: "Audi", model: "A6", variant: "3.0 TFSI Quattro", year: 2016, registrationYear: 2017, registeredIn: "Islamabad",
    price: 13200000, mileageKm: 71500, fuel: "Petrol", transmission: "Automatic", engineCc: 2995, body: "Luxury Car", drive: "AWD",
    color: "Floret Silver", city: "Islamabad", featured: true, publishedOn: "2026-12-02", updatedOn: "2026-12-10", photos: ["audi-by-0", "audi-by-3", "audi-by-4"],
    features: ["Quattro all-wheel drive", "Adaptive air suspension", "Head-up display", "Ventilated front seats", "Sunroof", "360 degree camera", "Four-zone climate control"],
    summary: "Full-size executive saloon with the supercharged V6 and air suspension. Both front fenders have been repainted; the rest of the body is original.",
    report: { on: "2026-11-29", overall: "Good", remarks: "Drives as it should. Air suspension holds its height overnight. Two fenders repainted to correct stone chips.", tread: [55, 55, 60, 60, 100], panels: { frontLeftFender: "Repainted", frontRightFender: "Repainted" }, issues: { Battery: ["Fair", "Original battery, plan to replace within a year"] }, na: ["Clutch", "Auction sheet"] },
  },
  {
    make: "Honda", model: "HR-V", variant: "VTi-S", year: 2023, registrationYear: 2023, registeredIn: "Punjab",
    price: 7150000, mileageKm: 26400, fuel: "Petrol", transmission: "Automatic", engineCc: 1498, body: "Crossover", drive: "FWD",
    color: "Rallye Red", city: "Lahore", featured: true, publishedOn: "2026-12-11", updatedOn: "2026-12-13", photos: ["vezel-by-4", "vezel-by-5", "vezel-by-1"],
    features: ["Lane-keep assist", "Adaptive cruise control", "Apple CarPlay", "Folding rear seats", "Electric parking brake", "Reverse camera"],
    summary: "Low-mileage crossover with dealership service history. Factory paint throughout.",
    report: { on: "2026-12-10", overall: "Excellent", remarks: "No faults found. All panels read as factory paint.", tread: [80, 80, 80, 80, 100], na: ["Clutch", "Auction sheet"] },
  },
  {
    make: "Toyota", model: "Land Cruiser Prado", variant: "TX 2.7", year: 2012, registrationYear: 2015, registeredIn: "Islamabad",
    price: 12900000, mileageKm: 118000, fuel: "Petrol", transmission: "Automatic", engineCc: 2694, body: "SUV", drive: "4WD", seats: 7,
    color: "Dark Green Mica", city: "Rawalpindi", featured: true, publishedOn: "2026-11-20", updatedOn: "2026-12-06", photos: ["landcruiser-by-1"],
    features: ["Full-time four-wheel drive", "Cooled console box", "Roof rails", "Height-adjustable headlights", "Rear parking sensors"],
    summary: "Japanese import with its auction sheet. Two left-side doors have had shower paint. The chassis is clean, with no sign of underbody corrosion.",
    report: { on: "2026-11-17", overall: "Good", remarks: "Honest for its age. Left doors showered for light scratches. Valve cover gasket is sweating and should be renewed.", tread: [60, 60, 50, 50, 40], panels: { frontLeftDoor: "Shower", rearLeftDoor: "Shower" }, issues: { "Engine leakage": ["Needs attention", "Light seep at valve cover gasket"], Upholstery: ["Fair", "Light wear on driver bolster"] }, na: ["Clutch"] },
  },
  {
    make: "Audi", model: "e-tron", variant: "50 Quattro", year: 2020, registrationYear: 2020, registeredIn: "Islamabad",
    price: 15400000, mileageKm: 39000, fuel: "Electric", transmission: "Automatic", engineCc: null, batteryKwh: 71, body: "SUV", drive: "AWD",
    color: "Typhoon Grey", city: "Karachi", featured: true, publishedOn: "2026-12-05", updatedOn: "2026-12-05", photos: ["etron-by-4"],
    features: ["Dual-motor all-wheel drive", "Air suspension", "Digital instrument display", "LED headlights", "Fast DC charging"],
    summary: "Electric SUV supplied with a home charger. Its inspection has not been completed yet.",
  },
  {
    make: "Honda", model: "Civic", variant: "1.5 RS Turbo", year: 2018, registrationYear: 2018, registeredIn: "Sindh",
    price: 5950000, mileageKm: 82300, fuel: "Petrol", transmission: "Automatic", engineCc: 1498, body: "Sedan", drive: "FWD",
    color: "Modern Steel", city: "Karachi", publishedOn: "2026-12-08", updatedOn: "2026-12-11", photos: ["civic-by-4"],
    features: ["Turbocharged engine", "Paddle shifters", "LED headlights", "Remote start", "Sunroof", "Dual-zone climate control"],
    summary: "Turbo Civic in a good colour. The front end was repaired after a minor accident: the bumper was replaced and the bonnet repainted.",
    report: { on: "2026-12-05", overall: "Good", remarks: "Front repair is tidy and structural members are straight. Front suspension bushes are due.", tread: [45, 45, 60, 60, 90], panels: { frontBumper: "Replaced", bonnet: "Repainted" }, issues: { Suspension: ["Fair", "Front lower arm bushes worn"] }, na: ["Clutch", "Auction sheet"] },
  },
  {
    make: "Toyota", model: "Corolla", variant: "Altis Grande 1.8", year: 2016, registrationYear: 2016, registeredIn: "Punjab",
    price: 4450000, mileageKm: 96700, fuel: "Petrol", transmission: "Automatic", engineCc: 1798, body: "Sedan", drive: "FWD",
    color: "Super White", city: "Lahore", publishedOn: "2026-11-28", updatedOn: "2026-12-09", photos: ["corolla-by-4"],
    features: ["Sunroof", "Cruise control", "Paddle shifters", "Climate control", "Reverse camera"],
    summary: "Well-kept Grande with original paint on every panel except the boot lid.",
    report: { on: "2026-11-26", overall: "Very good", remarks: "Smooth engine and gearbox. Boot lid repainted.", tread: [75, 75, 70, 70, 80], panels: { boot: "Repainted" }, na: ["Clutch", "Auction sheet"] },
  },
  {
    make: "Toyota", model: "Corolla", variant: "GLi 1.3", year: 2010, registrationYear: 2010, registeredIn: "Punjab",
    price: 2350000, mileageKm: 154000, fuel: "CNG", transmission: "Manual", engineCc: 1299, body: "Sedan", drive: "FWD",
    color: "Silver Metallic", city: "Faisalabad", publishedOn: "2026-11-15", updatedOn: "2026-11-30", photos: ["corolla-cc0-1"],
    features: ["Runs on CNG and petrol", "Power steering", "Power windows", "Air conditioning"],
    summary: "Economical family saloon running on CNG and petrol. The right side has been repainted.",
    report: { on: "2026-11-12", overall: "Fair", remarks: "Sound daily car priced for its condition. Clutch is nearing the end of its life.", tread: [40, 40, 35, 35, 30], panels: { frontRightDoor: "Repainted", rearRightDoor: "Repainted", rearRightFender: "Repainted", rearBumper: "Minor damage" }, issues: { Clutch: ["Needs attention", "High biting point, replace soon"], Seats: ["Fair", "Driver seat foam worn"] }, na: ["Auction sheet", "Steering controls"], pending: ["Token tax"] },
  },
  {
    make: "Kia", model: "Sportage", variant: "AWD", year: 2022, registrationYear: 2022, registeredIn: "Islamabad",
    price: 7600000, mileageKm: 41200, fuel: "Petrol", transmission: "Automatic", engineCc: 1999, body: "SUV", drive: "AWD",
    color: "Clear White", city: "Islamabad", publishedOn: "2026-12-10", updatedOn: "2026-12-12", photos: ["sportage-cc0-4"],
    features: ["All-wheel drive", "Panoramic sunroof", "Wireless charging", "Powered tailgate", "Heated seats"],
    summary: "Top-trim Sportage with the panoramic roof. Factory paint on every panel.",
    report: { on: "2026-12-08", overall: "Excellent", remarks: "No faults found.", tread: [70, 70, 75, 75, 100], na: ["Clutch", "Auction sheet"] },
  },
  {
    make: "Hyundai", model: "Tucson", variant: "GLS Sport", year: 2021, registrationYear: 2021, registeredIn: "Punjab",
    price: 6850000, mileageKm: 57800, fuel: "Petrol", transmission: "Automatic", engineCc: 1999, body: "SUV", drive: "FWD",
    color: "Ara Blue", city: "Multan", publishedOn: "2026-11-24", updatedOn: "2026-12-04", photos: ["tucson-by-5"],
    features: ["Panoramic sunroof", "Front and rear sensors", "Powered driver seat", "Apple CarPlay", "Powered tailgate"],
    summary: "Comfortable family SUV. The right front fender has been replaced and painted to match.",
    report: { on: "2026-11-21", overall: "Good", remarks: "Fender replacement is a good colour match. No structural repair.", tread: [60, 60, 60, 60, 100], panels: { frontRightFender: "Replaced" }, na: ["Clutch", "Auction sheet"] },
  },
  {
    make: "Toyota", model: "Yaris", variant: "ATIV X CVT 1.5", year: 2022, registrationYear: 2022, registeredIn: "Sindh",
    price: 4350000, mileageKm: 38900, fuel: "Petrol", transmission: "Automatic", engineCc: 1496, body: "Sedan", drive: "FWD",
    color: "Super Red", city: "Karachi", publishedOn: "2026-12-12", updatedOn: "2026-12-12", photos: ["yaris-by-4"],
    features: ["Push start", "Reverse camera", "Cruise control", "Hill-start assist"],
    summary: "Easy city car with low running costs. One small shower patch on the rear left fender.",
    report: { on: "2026-12-10", overall: "Very good", remarks: "Light paint correction only.", tread: [65, 65, 70, 70, 100], panels: { rearLeftFender: "Shower" }, na: ["Clutch", "Auction sheet"] },
  },
  {
    make: "Toyota", model: "Prius", variant: "S 1.5", year: 2009, registrationYear: 2013, registeredIn: "Punjab",
    price: 2950000, mileageKm: 162000, fuel: "Hybrid", transmission: "Automatic", engineCc: 1497, body: "Hatchback", drive: "FWD",
    color: "Seaside Blue", city: "Lahore", publishedOn: "2026-11-10", updatedOn: "2026-11-29", photos: ["prius-by-0"],
    features: ["Hybrid drivetrain", "Smart key", "Climate control", "Touchscreen"],
    summary: "Imported hybrid, with the hybrid battery tested during inspection. Roof and bonnet repainted for faded lacquer.",
    report: { on: "2026-11-07", overall: "Fair", remarks: "Hybrid battery gives balanced readings across all blocks. Upper panels repainted.", tread: [50, 50, 45, 45, 60], panels: { bonnet: "Repainted", roof: "Repainted" }, issues: { Infotainment: ["Fair", "Touchscreen slow to respond"], "Cooling system": ["Fair", "Battery fan needs cleaning"] }, na: ["Clutch"] },
  },
  {
    make: "Toyota", model: "Hilux", variant: "Revo G 2.8", year: 2020, registrationYear: 2020, registeredIn: "Khyber Pakhtunkhwa",
    price: 10400000, mileageKm: 88500, fuel: "Diesel", transmission: "Manual", engineCc: 2755, body: "Pickup", drive: "4WD", doors: 4,
    color: "Super White", city: "Peshawar", publishedOn: "2026-11-18", updatedOn: "2026-12-01", photos: ["hilux-cc0-2"],
    features: ["Low-range gearbox", "Tow hitch", "Bed liner", "Hill-descent control", "Air conditioning"],
    summary: "Working double-cab that has been serviced on time. The load area shows ordinary marks.",
    report: { on: "2026-11-15", overall: "Good", remarks: "Chassis straight and dry. Rear bumper dented from loading.", tread: [55, 55, 50, 50, 90], panels: { rearBumper: "Minor damage" }, issues: { "Floor carpets": ["Fair", "Vinyl worn in driver footwell"] }, na: ["Auction sheet"] },
  },
  {
    make: "Mercedes-Benz", model: "E-Class", variant: "E200", year: 2012, registrationYear: 2012, registeredIn: "Islamabad",
    price: 7900000, mileageKm: 104000, fuel: "Petrol", transmission: "Automatic", engineCc: 1796, body: "Luxury Car", drive: "RWD",
    color: "Obsidian Black", city: "Islamabad", publishedOn: "2026-11-26", updatedOn: "2026-12-08", photos: ["merc-cc0-2", "merc-cc0-4"],
    features: ["Leather seats", "Memory front seats", "Sunroof", "Parking assist", "Ambient lighting"],
    summary: "Comfortable executive saloon with a folder of service invoices. Rear bumper replaced.",
    report: { on: "2026-11-23", overall: "Good", remarks: "Quiet drivetrain. Rear bumper is a genuine replacement part.", tread: [70, 70, 65, 65, 100], panels: { rearBumper: "Replaced" }, issues: { Suspension: ["Fair", "Rear links show early wear"] }, na: ["Clutch", "Auction sheet"] },
  },
  {
    make: "Ford", model: "Mustang", variant: "GT 5.0", year: 2015, registrationYear: 2017, registeredIn: "Islamabad",
    price: 23500000, mileageKm: 31000, fuel: "Petrol", transmission: "Manual", engineCc: 4951, body: "Sports Car", drive: "RWD", doors: 2, seats: 4,
    color: "Triple Yellow", city: "Lahore", featured: true, publishedOn: "2026-12-07", updatedOn: "2026-12-11", photos: ["mustang-cc0-4"],
    features: ["5.0-litre V8", "Six-speed manual", "Launch control", "Limited-slip differential", "Sports seats"],
    summary: "Manual V8 coupe kept in covered storage. All panels original.",
    report: { on: "2026-12-03", overall: "Excellent", remarks: "Exceptional condition. Rear tyres are part-worn with life left.", tread: [75, 75, 45, 45, 100], na: ["Auction sheet"] },
  },
  {
    make: "Toyota", model: "Hiace", variant: "Commuter 2.7", year: 2005, registrationYear: 2008, registeredIn: "Sindh",
    price: 3650000, mileageKm: 210000, fuel: "Petrol", transmission: "Manual", engineCc: 2693, body: "Van", drive: "RWD", doors: 4, seats: 13,
    color: "White", city: "Karachi", publishedOn: "2026-11-05", updatedOn: "2026-11-22", photos: ["hiace-by-1"],
    features: ["Thirteen seats", "Dual air conditioning", "Sliding door"],
    summary: "Passenger van suited to staff or school transport. Its inspection has not been completed yet.",
  },
  {
    make: "Toyota", model: "Fortuner", variant: "2.7 VVTi", year: 2018, registrationYear: 2018, registeredIn: "Punjab",
    price: 10900000, mileageKm: 91000, fuel: "Petrol", transmission: "Automatic", engineCc: 2694, body: "SUV", drive: "4WD", seats: 7,
    color: "Graphite", city: "Lahore", status: "Reserved", publishedOn: "2026-11-12", updatedOn: "2026-12-13", photos: ["fortuner-by-2"],
    features: ["Seven seats", "Cruise control", "Leather seats", "Roof rails"],
    summary: "Petrol Fortuner, currently reserved for a buyer.",
    report: { on: "2026-11-09", overall: "Good", remarks: "Ready for handover.", tread: [60, 60, 60, 60, 90], na: ["Clutch", "Auction sheet"] },
  },
];

export const sampleVehicles: Vehicle[] = rows.map(({ photos, report: r, ...v }, i) => ({
  seats: 5,
  condition: "Used",
  batteryKwh: null,
  status: "Published",
  featured: false,
  doors: v.body === "Sedan" || v.body === "Luxury Car" ? 4 : 5,
  ...v,
  id: `V-${1001 + i}`,
  ref: `V-${1001 + i}`,
  isNew: v.publishedOn >= "2026-12-07",
  slug: slugify(`${v.year} ${v.make} ${v.model} ${v.variant} ${1001 + i}`),
  images: photos.map((p) => `/sample/${p}.jpg`),
  inspection: r ? report(r) : null,
}));
