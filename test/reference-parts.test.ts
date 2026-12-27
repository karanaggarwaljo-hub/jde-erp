import assert from 'node:assert/strict';
import test from 'node:test';
import { fits3dx, machineFor, partType, PART_TYPES } from '../lib/part-types';
import {
  brandFromFileName, cleanAmount, cleanBrand, cleanLocalName, cleanReferenceInput, withoutBrandWords, findColumns, listNameFromFile, partKey, photoSearchUrl, readReferenceSheet, searchKeyFor,
  searchWords, toReferenceRecord, wordKey,
} from '../lib/reference-parts';

/** Parts Lookup (December 2026): the JCB price list kept as a reference, never as stock. */

test('3DX components are not swallowed by the application named beside them', () => {
  const cases: Array<[string, string]> = [
    ['BUCKET PIN 3DX', 'Pins & Bushes'],
    ['BUCKETPIN', 'Pins & Bushes'],
    ['DIPPER BUSH 3DX', 'Pins & Bushes'],
    ['STEERING KINGPIN', 'Pins & Bushes'],
    ['ENGINE DOWEL', 'Pins & Bushes'],
    ['HYDRAULIC HOSE 3DX', 'Hoses & Pipes'],
    ['HYDRAULICHOSEASSY', 'Hoses & Pipes'],
    ['RADIATOR HOSE', 'Hoses & Pipes'],
    ['BRAKE PIPE', 'Hoses & Pipes'],
    ['FUEL FILTER HOSE', 'Hoses & Pipes'],
    ['HYDRAULIC FILTER', 'Filters'],
    ['TRANSMISSION OIL FILTER', 'Filters'],
    ['ENGINE OIL PRESSURE SWITCH', 'Electrical'],
    ['FUEL LEVEL SENSOR', 'Electrical'],
    ['HYDRAULIC SOLENOID', 'Electrical'],
    ['ENGINE WIRING HARNESS', 'Electrical'],
    ['RADIATOR FAN SWITCH', 'Electrical'],
    ['HEATING ELEMENT', 'Electrical'],
    ['ENGINE GLOW PLUG', 'Electrical'],
    ['ENGINE MOUNTING', 'Mountings & Rubber'],
    ['STEERING CYLINDER SEAL KIT', 'Seals & Gaskets'],
    ['BUCKET RAM SEAL', 'Seals & Gaskets'],
    ['BUCKET PIN SEAL', 'Seals & Gaskets'],
    ['MASTER CYLINDER SEAL KIT', 'Seals & Gaskets'],
    ['FILTERSEAL', 'Seals & Gaskets'],
    ['AXLE OIL SEAL', 'Seals & Gaskets'],
    ['SEALED BEARING', 'Bearings'],
    ['AXLE BEARING', 'Bearings'],
    ['HYDRAULIC HOSE CLAMP', 'Bolts, Nuts & Hardware'],
    ['BUCKET TOOTH BOLT', 'Bolts, Nuts & Hardware'],
    ['ENGINE MOUNT BOLT', 'Bolts, Nuts & Hardware'],
    ['FAN BELT TENSIONER BOLT', 'Bolts, Nuts & Hardware'],
    ['SEAT BELT BOLT', 'Bolts, Nuts & Hardware'],
    ['BRAKE PAD PIN', 'Pins & Bushes'],
    ['WHEEL NUT', 'Bolts, Nuts & Hardware'],
    ['HYDRAULIC PUMP', 'Hydraulics'],
    ['HYDRAULIC MOTOR', 'Hydraulics'],
    ['BUCKETRAM-3DX', 'Hydraulics'],
    ['BUCKET CYLINDER', 'Hydraulics'],
    ['STEERING RAM', 'Hydraulics'],
    ['ENGINE CYLINDER HEAD', 'Engine'],
    ['CYLINDER LINER', 'Engine'],
    ['BRAKE DISC', 'Brakes'],
    ['FAN BELT', 'Belts & Pulleys'],
    ['SEAT BELT', 'Body, Cab & Panels'],
    ['GREASE GUN', 'Service Kits & Tools'],
    ['BUCKET PIN DECAL', 'Decals & Labels'],
    ['THREAD SEALANT', 'Paint & Chemicals'],
    ['BUCKET TEETH 3DX', 'Buckets & Attachments'],
    ['BOOM 3DX', 'Structure (boom, arm, chassis)'],
    ['HOUSING', 'Other'],
    ['BALL', 'Other'],
  ];
  for (const [description, expected] of cases) assert.equal(partType(description), expected, description);
});

test('a part type is read from the description, run-together words included', () => {
  const cases: Array<[string, string]> = [
    ['FUEL FILTER ASSEMBLY', 'Filters'],
    ['Oil filter (jcb)', 'Filters'],
    ['OIL SEAL 45X62', 'Seals & Gaskets'],
    ['JCB Engine Oil Advanced 15W40', 'Lubricants & Fluids'],
    ['CAP-OIL FILLER', 'Bolts, Nuts & Hardware'],
    ['GREASE NIPPLE', 'Hoses & Pipes'],
    ['PIVOTPIN', 'Pins & Bushes'],
    ['PINION', 'Transmission & Axle'],
    ['BOOMRAM-3DXASSUPPLIED', 'Hydraulics'],
    ['WA FRAME CORNER', 'Structure (boom, arm, chassis)'],
    ['TENSIONSPRING', 'Bolts, Nuts & Hardware'],
    ['ROCKER ARM, EXHAUST', 'Engine'],
    ['Inner Cable - Brake Inner Cable', 'Brakes'],
    ['RECOIL&YOKEASSY', 'Other'],
    ['AIRCLEANERAVM', 'Filters'],
    ['1st Gear reduction assembly', 'Transmission & Axle'],
    ['DECAL DIPPER 3DX', 'Decals & Labels'],
    ['Track Rod Link (335/Y0144)', 'Steering'],
    ['BALL', 'Other'],
  ];
  for (const [description, type] of cases) assert.equal(partType(description), type, description);
  assert.equal(PART_TYPES[PART_TYPES.length - 1], 'Other');
  assert.ok(PART_TYPES.includes('Filters') && new Set(PART_TYPES).size === PART_TYPES.length);
});

test('the machine comes from the list’s own category columns', () => {
  assert.equal(machineFor('BHL', '3DX'), 'Backhoe loader (3DX)');
  assert.equal(machineFor('BHL', 'LOC'), 'Backhoe loader');
  assert.equal(machineFor('HLN', 'EXC'), 'Excavator');
  assert.equal(machineFor('TRD', '528'), 'Telehandler (Loadall)');
  assert.equal(machineFor('GEN', 'G20'), 'Generator');
  assert.equal(machineFor('HLN', 'LOC'), 'Not stated in the list');
});

test('3DX fit is what the list says: its tag or the 3DX named in the description', () => {
  assert.equal(fits3dx('BHL', '3DX', 'Track Rod Link'), 'Yes');
  assert.equal(fits3dx('BHL', 'LOC', 'Plastic Fan 3DX Super & 4DX'), 'Yes');
  assert.equal(fits3dx('BHL', '3D', 'PIVOTPIN'), 'Check (older 3D)');
  assert.equal(fits3dx('BHL', 'LOC', 'BOLT'), '');
  assert.equal(fits3dx('BHL', 'LOC', '13DX WASHER'), '', 'not a 3DX inside another number');
});

test('the heading row is found, whatever its order or a title above it', () => {
  assert.deepEqual(findColumns(['Material', 'Description', 'DNP', 'RTL', 'MRP', 'HSN', 'GST', 'Cat 1', 'Cat 2']),
    { part_number: 0, description: 1, dealer_price: 2, retail_price: 3, mrp: 4, hsn_code: 5, gst_percent: 6, cat1: 7, cat2: 8 });
  assert.equal(findColumns(['JCB Dealer Price List October 2026', '', '']), null);
  const sheet = [
    ['JCB Dealer Price List October 2026'],
    [],
    ['Description', 'MRP', 'Part No'],
    ['Track Rod Link (335/Y0144)', '1,129', '1252029'],
    ['', '', ''],
    ['BOLT', 150, '108064650'],
  ];
  const { inputs, error } = readReferenceSheet(sheet);
  assert.equal(error, null);
  assert.equal(inputs.length, 2);
  assert.deepEqual(inputs[0], { part_number: '1252029', description: 'Track Rod Link (335/Y0144)', dealer_price: null, retail_price: null, mrp: 1129, hsn_code: '', gst_percent: null, cat1: '', cat2: '' });
  assert.match(readReferenceSheet([['Name', 'Price'], ['x', 1]]).error ?? '', /heading row/);
});

test('a part is found by its number however it is written, and by words run together', () => {
  assert.equal(partKey('332/Y7055'), '332Y7055');
  assert.equal(partKey(' 332-y7055 '), '332Y7055');
  const record = toReferenceRecord({ part_number: '811/50483', description: 'PIVOTPIN', dealer_price: 900, retail_price: 1000, mrp: 1200, hsn_code: '8431 49 30', gst_percent: 18, cat1: 'BHL', cat2: '3DX' });
  assert.equal(record.part_key, '81150483');
  assert.equal(record.search_key, '81150483PIVOTPIN');
  assert.equal(record.part_type, 'Pins & Bushes');
  assert.equal(record.machine, 'Backhoe loader (3DX)');
  assert.equal(record.fits_3dx, 'Yes');
  for (const word of searchWords('pivot pin 811-50483')) assert.ok(record.search_key.includes(word), word);
  assert.deepEqual(searchWords('  boom  boom seal kit  '), ['BOOM', 'SEAL', 'KIT']);
  assert.deepEqual(searchWords('%_'), [], 'nothing that could act as a wildcard is searched for');
});

test('what the browser sends is checked before it is stored', () => {
  assert.equal(cleanReferenceInput(null), null);
  assert.equal(cleanReferenceInput({ description: 'no number' }), null);
  assert.deepEqual(cleanReferenceInput({ part_number: ' 32/925694 ', description: ' FUEL  FILTER ', mrp: '1,200', gst_percent: 18, extra: 'ignored' }),
    { part_number: '32/925694', description: 'FUEL FILTER', dealer_price: null, retail_price: null, mrp: 1200, hsn_code: '', gst_percent: 18, cat1: '', cat2: '' });
  assert.equal(cleanAmount('₹ 1,129.50'), 1129.5);
  assert.equal(cleanAmount('-5'), null);
  assert.equal(cleanAmount(''), null);
});

test('a list is named after its file', () => {
  assert.equal(listNameFromFile('Oct_2026_Dealer_Price_List_1.xlsx'), 'Oct 2026 Dealer Price List 1');
  assert.equal(listNameFromFile('830d75ba-Oct_2026_Dealer_Price_List_1.xlsx'), 'Oct 2026 Dealer Price List 1');
  assert.equal(listNameFromFile('.xlsx'), 'Price list');
});

/** "Attach the link where their photo is given, as it will be easy for me to identify the items quickly." */
test('each part links to photos of it: an image search on its JCB number and description', () => {
  const url = new URL(photoSearchUrl({ part_number: '332/Y7055', description: 'BOOMRAM-3DX  AS SUPPLIED' }));
  assert.equal(url.origin + url.pathname, 'https://www.google.com/search');
  assert.equal(url.searchParams.get('tbm'), 'isch', 'images');
  assert.equal(url.searchParams.get('q'), 'JCB 332/Y7055 BOOMRAM-3DX AS SUPPLIED');
  assert.equal(new URL(photoSearchUrl({ part_number: '32/925694' })).searchParams.get('q'), 'JCB 32/925694');
});

test('a local name is tidied, and one with no letters or digits is refused', () => {
  assert.equal(cleanLocalName('  bucket   wala  pin '), 'bucket wala pin');
  assert.equal(cleanLocalName('कमानी'), 'कमानी', 'Hindi is kept whole, vowel signs too');
  assert.equal(cleanLocalName(' -- '), null);
  assert.equal(cleanLocalName(''), null);
  assert.equal(cleanLocalName(undefined), null);
  assert.equal(cleanLocalName('x'.repeat(80))?.length, 60);
});

test('a local name is found by the search, in English or Hindi, without matching across names', () => {
  const part = { part_number: '811/50483', description: 'PIVOTPIN 50X250MM' };
  assert.equal(searchKeyFor(part), partKey('811/50483 PIVOTPIN 50X250MM'), 'with no names the key is as before');
  const key = searchKeyFor(part, ['Bucket wala pin', 'कमानी']);
  assert.equal(key, '81150483PIVOTPIN50X250MM|BUCKETWALAPIN|कमानी');
  const finds = (query: string) => searchWords(query).every((word) => key.includes(word));
  assert.ok(finds('bucket wala'));
  assert.ok(finds('कमानी'));
  assert.ok(finds('pivot pin'), 'the list’s own words still work');
  assert.ok(!finds('pinकमा'), 'a word never runs from one name into the next');
  assert.ok(!finds('kamani'));
  const record = toReferenceRecord({ ...part, dealer_price: 1, retail_price: null, mrp: 2, hsn_code: '', gst_percent: 18, cat1: '', cat2: '' }, ['dhura']);
  assert.equal(record.search_key, '81150483PIVOTPIN50X250MM|DHURA');
  assert.equal(record.part_key, '81150483', 'the part key never changes with a name');
});

test('search words keep letters of every script, and stay as before for English', () => {
  assert.deepEqual(searchWords('332/y7055 Boom-ram'), ['332Y7055', 'BOOMRAM']);
  assert.deepEqual(searchWords('कमानी पट्टा'), ['कमानी', 'पट्टा']);
  assert.equal(wordKey('332/y7055'), partKey('332/y7055'));
});

test('every part in a list carries the list’s brand: JCB unless the file says whose it is', () => {
  assert.equal(brandFromFileName('Oct_2026_Dealer_Price_List.xlsx'), 'JCB', 'the JCB dealer list says no brand');
  assert.equal(brandFromFileName('CAT-price-list-2027.xlsx'), 'CAT');
  assert.equal(brandFromFileName('Caterpillar parts.xlsx'), 'CAT');
  assert.equal(brandFromFileName('HYVA_rates.xls'), 'HYVA');
  assert.equal(brandFromFileName('L&T spares.xlsx'), 'L&T');
  assert.equal(brandFromFileName('catalogue.xlsx'), 'JCB', 'a word that only contains a brand is not one');
  assert.equal(cleanBrand('  hyva   india '), 'HYVA INDIA');
  assert.equal(cleanBrand(''), '');
});

test('the brand word is left out of a search, so "jcb boom seal" finds JCB boom seals', () => {
  assert.deepEqual(withoutBrandWords(searchWords('jcb boom seal kit'), 'JCB'), ['BOOM', 'SEAL', 'KIT']);
  assert.deepEqual(withoutBrandWords(searchWords('JCB 332/Y7055'), 'jcb'), ['332Y7055']);
  assert.deepEqual(withoutBrandWords(searchWords('jcb boom'), 'CAT'), ['JCB', 'BOOM'], 'another brand’s list keeps the word');
  assert.deepEqual(withoutBrandWords(['BOOM'], ''), ['BOOM']);
});

test('photos are searched under the list’s brand', () => {
  assert.equal(photoSearchUrl({ part_number: '1R-0750', description: 'FUEL FILTER' }, 'CAT'), 'https://www.google.com/search?tbm=isch&q=CAT%201R-0750%20FUEL%20FILTER');
  assert.equal(photoSearchUrl({ part_number: '1R-0750', description: '' }, ''), 'https://www.google.com/search?tbm=isch&q=JCB%201R-0750');
});
