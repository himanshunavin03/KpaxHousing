import { Agent, Listing, PriceEvent, School } from '../core/models';
import { MEDIA } from './media';

/*
 * SAMPLE DATA — every address, price and person below is made up for the template.
 * Replace this file with your own listings, or switch on the IDX/MLS source in
 * core/listing-source.ts to load real listings from a licensed feed.
 */

const AGENTS: Agent[] = [
  { name: 'Dana Price', brokerage: 'Kpax Realty Group', phone: '(204) 555-0142', color: '#1849d6' },
  { name: 'Leo Martins', brokerage: 'Kpax Realty Group', phone: '(204) 555-0187', color: '#0f9d76' },
  { name: 'Priya Shah', brokerage: 'Kpax Realty Group', phone: '(204) 555-0119', color: '#c2410c' },
];

const d = (daysAgo: number) => {
  const t = new Date(); t.setDate(t.getDate() - daysAgo);
  return t.toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
};

function history(price: number, dom: number, cut = 0, rent = false): PriceEvent[] {
  const h: PriceEvent[] = [];
  if (cut) h.push({ date: d(Math.max(1, Math.floor(dom / 2))), event: 'Price change', price });
  h.push({ date: d(dom), event: rent ? 'Listed for rent' : 'Listed for sale', price: price + cut });
  h.push({ date: d(dom + 2190), event: rent ? 'Listing removed' : 'Sold', price: rent ? Math.round(price * 0.86) : Math.round(price * 0.68 / 1000) * 1000 });
  return h;
}

const schools = (a: string, b: string, c: string, r: [number, number, number]): School[] => [
  { name: a, grades: 'K–6', distance: '0.4 km', rating: r[0] },
  { name: b, grades: '7–8', distance: '1.1 km', rating: r[1] },
  { name: c, grades: '9–12', distance: '2.3 km', rating: r[2] },
];

const base = { city: 'Winnipeg', province: 'MB', photos: [], panoramas: [], sample: true };

const RAW: Listing[] = [
  {
    ...base, id: 'kp-1001', status: 'sale', price: 549900, beds: 4, baths: 3, sqft: 2250, type: 'House', style: 'craftsman',
    street: '418 Juniper Lane', neighbourhood: 'River Heights', postal: 'R3N 0A1', lat: 49.8625, lng: -97.1795,
    tour3d: true, stories: 2, garage: true, basement: true, lotSqft: 6100,
    yearBuilt: 1998, lot: '6,100 sq ft', parking: 'Detached 2-car garage', heating: 'Forced air, gas', cooling: 'Central air',
    taxesYear: 5480, daysOnMarket: 2, views: 1284, saves: 96, openHouse: 'Sat 1–3 PM',
    headline: 'Warm craftsman on a tree-lined street',
    description: 'A warm craftsman on a quiet, tree-lined street, steps from parks and schools. The open living room flows into an updated kitchen with a large quartz island, and the primary suite has a walk-in closet and spa ensuite. The fenced backyard has a cedar deck and backs onto green space.',
    features: ['Quartz island kitchen', 'Hardwood on main level', 'Primary ensuite with soaker tub', 'Fenced yard with cedar deck', 'Finished basement with rec room', 'New shingles (2022)'],
    palette: { body: '#c4a274', roof: '#4e3b2e', trim: '#fbf6ec', door: '#2f5d50', wall: '#eee5d5', floor: '#a7774a', accent: '#2f5d50' },
    priceHistory: history(549900, 2), schools: schools('Juniper Park School', 'Grant Park Middle', 'Kelvin Collegiate', [8, 7, 9]), agent: AGENTS[0],
  },
  {
    ...base, id: 'kp-1002', status: 'sale', price: 389000, beds: 2, baths: 2, sqft: 1120, type: 'Condo', style: 'condo',
    street: '1204-77 Harbourfront Way', neighbourhood: 'Exchange District', postal: 'R3B 1A2', lat: 49.8995, lng: -97.1365,
    tour3d: true, stories: 1, garage: true, basement: false, lotSqft: 0,
    yearBuilt: 2016, lot: '—', parking: '1 heated underground stall', heating: 'Heat pump', cooling: 'Heat pump', hoa: 465,
    taxesYear: 3320, daysOnMarket: 6, views: 842, saves: 51, priceCut: 10000,
    headline: 'Corner condo with river views',
    description: 'A 12th-floor corner condo with floor-to-ceiling windows facing the river. The two bedrooms sit on opposite sides for privacy, and the kitchen has an induction range and full-height pantry. The building has a gym, rooftop terrace and concierge, all a short walk from restaurants and the Forks.',
    features: ['Floor-to-ceiling windows', 'Covered 90 sq ft balcony', 'Gym, rooftop terrace, concierge', 'In-suite laundry', 'Storage locker included', 'Pet friendly building'],
    palette: { body: '#8ea2b8', roof: '#334155', trim: '#e9eef4', door: '#1f2937', wall: '#eef1f4', floor: '#8a8178', accent: '#1849d6' },
    priceHistory: history(389000, 6, 10000), schools: schools('Exchange Elementary', 'Central Middle', 'Gordon Bell High', [6, 6, 7]), agent: AGENTS[1],
  },
  {
    ...base, id: 'kp-1003', status: 'sale', price: 825000, beds: 5, baths: 4, sqft: 3180, type: 'House', style: 'modern',
    street: '15 Cedar Hollow Court', neighbourhood: 'Charleswood', postal: 'R3R 2B3', lat: 49.8558, lng: -97.2702,
    tour3d: true, stories: 2, garage: true, basement: true, lotSqft: 14800,
    yearBuilt: 2021, lot: '0.34 acres', parking: 'Attached 3-car garage', heating: 'In-floor radiant', cooling: 'Central air',
    taxesYear: 8150, daysOnMarket: 9, views: 2310, saves: 188,
    headline: 'Near-new modern home on a quiet cul-de-sac',
    description: 'A near-new modern home on a quiet cul-de-sac by Assiniboine Forest. It has a double-height great room, a chef’s kitchen with walk-in pantry, a main-floor office and a large rec room with wet bar. Solar panels and triple-pane windows keep energy bills low.',
    features: ['Double-height great room', 'Main-floor office', 'Solar panels and EV charger', 'Walk-in pantry', 'Rec room with wet bar', 'Steps from forest trails'],
    palette: { body: '#3a3f47', roof: '#1f2227', trim: '#f4f4f2', door: '#b8733a', wall: '#f3f2ef', floor: '#c9a57c', accent: '#b8733a' },
    priceHistory: history(825000, 9), schools: schools('Cedar Hollow School', 'Charleswood Middle', 'Oak Park High', [9, 8, 8]), agent: AGENTS[2],
  },
  {
    ...base, id: 'kp-1004', status: 'rent', price: 2450, beds: 3, baths: 2.5, sqft: 1600, type: 'Townhouse', style: 'town',
    street: '902 Willow Row', neighbourhood: 'Osborne Village', postal: 'R3L 1C4', lat: 49.8772, lng: -97.1435,
    tour3d: false, stories: 2, garage: true, basement: false, lotSqft: 0,
    yearBuilt: 2009, lot: '—', parking: 'Attached 1-car garage', heating: 'Forced air, gas', cooling: 'Central air',
    taxesYear: 0, daysOnMarket: 1, views: 512, saves: 44,
    headline: 'End-unit brick townhouse in the Village',
    description: 'An end-unit brick townhouse in the heart of Osborne Village, close to cafés, shops and the riverwalk. It has three bedrooms upstairs, a bright main floor with gas fireplace and a private patio. Available January 1 on a 12-month lease.',
    features: ['End unit with extra windows', 'Gas fireplace', 'Private patio', 'Attached garage', 'Washer and dryer included', 'Available Jan 1'],
    palette: { body: '#a94f3a', roof: '#3b2a26', trim: '#fbf3ea', door: '#1f3b63', wall: '#f4ece2', floor: '#9b6b43', accent: '#a94f3a' },
    priceHistory: history(2450, 1, 0, true), schools: schools('Riverview School', 'Churchill Middle', 'Churchill High', [7, 6, 7]), agent: AGENTS[1],
  },
  {
    ...base, id: 'kp-1005', status: 'sale', price: 619000, beds: 4, baths: 3, sqft: 2480, type: 'House', style: 'modern',
    street: '66 Prairie Rose Drive', neighbourhood: 'Bridgwater', postal: 'R3Y 0D5', lat: 49.7955, lng: -97.1775,
    tour3d: true, stories: 2, garage: true, basement: true, lotSqft: 5400,
    yearBuilt: 2018, lot: '5,400 sq ft', parking: 'Attached 2-car garage', heating: 'Forced air, gas', cooling: 'Central air',
    taxesYear: 6020, daysOnMarket: 14, views: 1630, saves: 102, openHouse: 'Sun 2–4 PM', priceCut: 15000,
    headline: 'Two-storey family home by the lakes',
    description: 'A bright two-storey family home a block from Bridgwater Lakes. The main floor has 9-foot ceilings, a large kitchen with island seating and a mudroom off the garage. Upstairs has four bedrooms and a bonus loft.',
    features: ['9 ft main-floor ceilings', 'Bonus loft upstairs', 'Mudroom with built-ins', 'Landscaped yard', 'Walk to lakes and trails', 'Triple-pane windows'],
    palette: { body: '#e7e2d8', roof: '#3d4148', trim: '#ffffff', door: '#1e3a5f', wall: '#f2efe9', floor: '#b48a5e', accent: '#1e3a5f' },
    priceHistory: history(619000, 14, 15000), schools: schools('Bridgwater School', 'Waverley Middle', 'Vincent Massey', [8, 7, 8]), agent: AGENTS[0],
  },
  {
    ...base, id: 'kp-1006', status: 'sale', price: 474500, beds: 3, baths: 2, sqft: 1780, type: 'House', style: 'craftsman',
    street: '31 Elmhurst Place', neighbourhood: 'Wolseley', postal: 'R3G 1E6', lat: 49.8805, lng: -97.1825,
    tour3d: false, stories: 2, garage: true, basement: true, lotSqft: 4800,
    yearBuilt: 1924, lot: '4,800 sq ft', parking: 'Detached garage', heating: 'Boiler, hot water', cooling: 'Ductless split',
    taxesYear: 4390, daysOnMarket: 21, views: 980, saves: 77,
    headline: 'Character home with original woodwork',
    description: 'A 1920s character home with original oak woodwork, leaded windows and a sunny front porch. The kitchen and bathrooms were updated in 2020 while keeping the home’s charm. The deep lot has mature elms and a perennial garden.',
    features: ['Original oak woodwork', 'Leaded glass windows', 'Updated kitchen (2020)', 'Front porch', 'Deep lot with garden', 'Walk to Westminster Ave shops'],
    palette: { body: '#6f8f7a', roof: '#3a3330', trim: '#f7f1e3', door: '#8a2f2a', wall: '#efe7d6', floor: '#8f5f3a', accent: '#8a2f2a' },
    priceHistory: history(474500, 21), schools: schools('Laura Secord School', 'Wolseley Middle', 'Gordon Bell High', [8, 7, 7]), agent: AGENTS[2],
  },
  {
    ...base, id: 'kp-1007', status: 'sale', price: 399900, beds: 3, baths: 2, sqft: 1350, type: 'House', style: 'bungalow',
    street: '2210 Riverbend Boulevard', neighbourhood: 'St. Vital', postal: 'R2M 2F7', lat: 49.8385, lng: -97.1135,
    tour3d: false, stories: 1, garage: false, basement: true, lotSqft: 6500,
    yearBuilt: 1972, lot: '6,500 sq ft', parking: 'Double driveway, carport', heating: 'Forced air, gas', cooling: 'Central air',
    taxesYear: 3890, daysOnMarket: 4, views: 760, saves: 39,
    headline: 'Renovated bungalow with a big yard',
    description: 'A fully renovated bungalow on a wide lot close to the river. New flooring, kitchen and bathrooms throughout, with a finished basement that has a fourth bedroom space and lots of storage. The south-facing yard gets sun all day.',
    features: ['Fully renovated (2023)', 'New kitchen and baths', 'Finished basement', 'South-facing yard', 'Close to river trails', 'Quiet crescent'],
    palette: { body: '#d8c3a5', roof: '#5a4a42', trim: '#ffffff', door: '#3b5b3b', wall: '#f1ece3', floor: '#c09a6b', accent: '#3b5b3b' },
    priceHistory: history(399900, 4), schools: schools('Riverbend School', 'Glenlawn Middle', 'Glenlawn Collegiate', [7, 7, 8]), agent: AGENTS[1],
  },
  {
    ...base, id: 'kp-1008', status: 'rent', price: 3100, beds: 4, baths: 3, sqft: 2100, type: 'House', style: 'modern',
    street: '505 Linden Park', neighbourhood: 'Linden Woods', postal: 'R3P 2G8', lat: 49.8232, lng: -97.2015,
    tour3d: true, stories: 2, garage: true, basement: true, lotSqft: 5900,
    yearBuilt: 2012, lot: '5,900 sq ft', parking: 'Attached 2-car garage', heating: 'Forced air, gas', cooling: 'Central air',
    taxesYear: 0, daysOnMarket: 3, views: 690, saves: 58, openHouse: 'Sat 11 AM–12 PM',
    headline: 'Executive rental near parks and schools',
    description: 'A modern four-bedroom house for rent in Linden Woods, close to top schools and Kenaston shopping. It has an open-plan main floor, a primary suite with ensuite, and a fenced yard. Pets considered.',
    features: ['Open-plan main floor', 'Primary ensuite', 'Fenced yard', 'Double garage', 'Pets considered', '12-month lease'],
    palette: { body: '#f0ede6', roof: '#2e3238', trim: '#2e3238', door: '#a16207', wall: '#f5f3ee', floor: '#bf9b74', accent: '#a16207' },
    priceHistory: history(3100, 3, 0, true), schools: schools('Linden Woods School', 'Linden Meadows Middle', 'Shaftesbury High', [9, 8, 9]), agent: AGENTS[2],
  },
  {
    ...base, id: 'kp-1009', status: 'sold', price: 352000, beds: 3, baths: 1.5, sqft: 1180, type: 'House', style: 'bungalow',
    street: '144 Lavalle Street', neighbourhood: 'St. Boniface', postal: 'R2H 1H1', lat: 49.8885, lng: -97.1155,
    tour3d: false, stories: 1, garage: true, basement: true, lotSqft: 5200, soldDate: d(18),
    yearBuilt: 1958, lot: '5,200 sq ft', parking: 'Single detached garage', heating: 'Forced air, gas', cooling: 'Central air',
    taxesYear: 3410, daysOnMarket: 12, views: 410, saves: 18,
    headline: 'Sold: bungalow near the Cathedral',
    description: 'A well-kept bungalow a short walk from the St. Boniface Cathedral and the riverwalk, with a single garage and a large finished basement. Sold after 12 days on market.',
    features: ['Hardwood floors', 'Finished basement', 'Single garage', 'Walk to riverwalk'],
    palette: { body: '#e3d6c2', roof: '#4a3f3a', trim: '#ffffff', door: '#6b2d2d', wall: '#f1ece3', floor: '#b78f63', accent: '#6b2d2d' },
    priceHistory: [{ date: d(18), event: 'Sold', price: 352000 }, { date: d(30), event: 'Listed for sale', price: 359900 }], schools: schools('Provencher School', 'Taché Middle', 'Collège Louis-Riel', [7, 7, 8]), agent: AGENTS[0],
  },
  {
    ...base, id: 'kp-1010', status: 'sold', price: 498000, beds: 6, baths: 3, sqft: 2560, type: 'Multi-family', style: 'town',
    street: '87 Maryland Row', neighbourhood: 'West End', postal: 'R3G 1L2', lat: 49.8925, lng: -97.1645,
    tour3d: false, stories: 2, garage: false, basement: true, lotSqft: 4600, soldDate: d(40),
    yearBuilt: 1931, lot: '4,600 sq ft', parking: 'Rear pad, 3 stalls', heating: 'Boiler, hot water', cooling: 'Window units',
    taxesYear: 4920, daysOnMarket: 26, views: 702, saves: 33,
    headline: 'Sold: up-down duplex with two suites',
    description: 'A legal up-down duplex with two three-bedroom suites, separate entrances and separate hydro meters. Both units were rented at the time of sale.',
    features: ['Two 3-bed suites', 'Separate meters', 'Rear parking pad', 'Shared laundry'],
    palette: { body: '#9c6b4e', roof: '#33291f', trim: '#f5ede0', door: '#2d4a3e', wall: '#efe6d6', floor: '#946a45', accent: '#2d4a3e' },
    priceHistory: [{ date: d(40), event: 'Sold', price: 498000 }, { date: d(66), event: 'Listed for sale', price: 509000 }], schools: schools('Isaac Brock School', 'Clifton Middle', 'Daniel McIntyre', [6, 6, 7]), agent: AGENTS[2],
  },
  {
    ...base, id: 'kp-1011', status: 'rent', price: 1650, beds: 2, baths: 1, sqft: 850, type: 'Apartment', style: 'condo',
    street: '606-250 Granite Street', neighbourhood: 'Downtown', postal: 'R3C 2N3', lat: 49.8945, lng: -97.1435,
    tour3d: true, stories: 1, garage: false, basement: false, lotSqft: 0,
    yearBuilt: 2019, lot: '—', parking: 'Underground, $95/mo', heating: 'Baseboard, electric', cooling: 'Central air',
    taxesYear: 0, daysOnMarket: 2, views: 356, saves: 27, openHouse: 'Sun 12–1 PM',
    headline: 'Downtown apartment with skyline views',
    description: 'A bright two-bedroom apartment on the sixth floor, with skyline views, in-suite laundry and a large balcony. Walk to work, the arena and the skywalk system.',
    features: ['In-suite laundry', 'Balcony', 'Skywalk access', 'Fitness room', 'Heat and water included'],
    palette: { body: '#7d8fa3', roof: '#263241', trim: '#e9eef4', door: '#1f2937', wall: '#f1f3f5', floor: '#9a8f84', accent: '#1849d6' },
    priceHistory: history(1650, 2, 0, true), schools: schools('Victoria-Albert School', 'Central Middle', 'Gordon Bell High', [6, 6, 7]), agent: AGENTS[1],
  },
  {
    ...base, id: 'kp-1012', status: 'sale', price: 585000, beds: 5, baths: 2, sqft: 2300, type: 'Multi-family', style: 'town',
    street: '29 Tremblay Walk', neighbourhood: 'Norwood', postal: 'R2H 2T4', lat: 49.8705, lng: -97.1195,
    tour3d: false, stories: 2, garage: true, basement: true, lotSqft: 5000,
    yearBuilt: 1987, lot: '5,000 sq ft', parking: 'Double garage', heating: 'Forced air, gas', cooling: 'Central air',
    taxesYear: 5250, daysOnMarket: 8, views: 590, saves: 41,
    headline: 'Side-by-side duplex, live in one and rent one',
    description: 'A side-by-side duplex with a 3-bedroom and a 2-bedroom unit, each with its own furnace, laundry and yard. Great for living in one side and renting the other.',
    features: ['Two self-contained units', 'Separate furnaces', 'Double garage', 'Fenced yards'],
    palette: { body: '#c5b49a', roof: '#3a3a3a', trim: '#ffffff', door: '#24476b', wall: '#f2eee7', floor: '#aa8560', accent: '#24476b' },
    priceHistory: history(585000, 8), schools: schools('Norwood School', 'Nelson McIntyre', 'Collège Béliveau', [7, 7, 7]), agent: AGENTS[0],
  },
];

/** Sample listings, with downloaded photos / 360° panoramas merged in when present (see media.ts). */
export const LISTINGS: Listing[] = RAW.map(l => {
  const m = MEDIA[l.id];
  if (!m) return l;
  return {
    ...l,
    photos: m.photos.length ? m.photos : l.photos,
    panoramas: m.panoramas.length ? m.panoramas : l.panoramas,
    tour3d: l.tour3d || m.panoramas.length > 0,
  };
});
