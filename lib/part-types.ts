/**
 * What kind of part a price-list line is (Filters, Seals & Gaskets, Pins & Bushes...) and which
 * machine it belongs to, worked out from the supplier's own description and model tags.
 *
 * Made for the JCB dealer price list the owner uses in Parts Lookup (December 2026): ~87,700 lines,
 * with no part type of their own. The groups are the ones the ERP's Stock categories already use.
 * Descriptions without an identifiable component ("BALL", "HOUSING") remain "Other".
 *
 * Descriptions are often run together ("TENSIONSPRING", "BOOMRAM-3DX"), so a long keyword counts
 * anywhere in the description, and a short one (RAM, PIN, NUT...) only as a whole word or at the end
 * of one, so FRAME is not a ram and PINION is not a pin. Rules are read top to bottom; the first that
 * fits wins, which is how "oil filter" is a filter and "oil seal" a seal, not oil.
 */

type Rule = {
  type: string;
  /** Matched anywhere in the description with spaces and punctuation removed. */
  anywhere?: string[];
  /** Matched as a whole word, or (unless `wholeWordOnly`) at the end of a longer word. */
  words?: string[];
  /** Any of these anywhere stops the rule: an "oil filler cap" is not oil. */
  unless?: string[];
  wholeWordOnly?: boolean;
};

const NOT_THE_FLUID = ['FILLER', 'SWITCH', 'COOLER', 'HOSE', 'PIPE', 'TUBE', 'DRAIN', 'PLUG', 'CAP', 'LEVEL', 'LABEL', 'DATA', 'PRESSURE', 'PUMP', 'SEAL',
  'NIPPLE', 'SENDER', 'SENSOR', 'GAUGE', 'DIPSTICK', 'LINE', 'TANK', 'SUMP', 'CHART', 'DECAL', 'GUN', 'BRACKET', 'VALVE'];

/** Identify the component before its application. A BUCKET PIN is a pin, not a bucket;
 * HYDRAULIC FILTER is a filter, not a pump. Keep compounds for unspaced supplier descriptions.
 * Do not use a bare system word (ENGINE, BRAKE, STEERING...) in this first pass. */
const COMPONENT_RULES: Rule[] = [
  { type: 'Decals & Labels', anywhere: ['DECAL', 'LABEL', 'STICKER', 'NAMEPLATE', 'CHEVRON'] },
  { type: 'Service Kits & Tools', anywhere: ['GREASEGUN', 'GAUGEKIT', 'SPANNER', 'HANDBOOK', 'WORKSHOPMANUAL'] },
  { type: 'Paint & Chemicals', anywhere: ['ADHESIVE', 'SEALANT', 'LOCTITE', 'THREADLOCK', 'AEROSOL', 'TOUCHUP', 'SPRAYPAINT'] },
  { type: 'Bolts, Nuts & Hardware', anywhere: ['BOLT', 'SCREW', 'LOCKNUT', 'NYLOC', 'WHEELNUT', 'WHEELSTUD', 'CIRCLIP', 'SNAPRING', 'BLANKINGPLUG', 'DRAINPLUG'], words: ['NUT', 'NUTS'] },
  { type: 'Hoses & Pipes', anywhere: ['GREASENIPPLE'] },
  // A sealed bearing is still a bearing, not a seal.
  { type: 'Bearings', anywhere: ['SEALEDBEARING'] },
  { type: 'Seals & Gaskets', anywhere: ['SEALKIT', 'OILSEAL', 'SEALRING', 'RODSEAL', 'PISTONSEAL', 'ORING', 'GASKET', 'PACKING', 'BACKUPRING', 'WEARRING', 'DUSTSEAL', 'WIPERSEAL'], words: ['SEAL', 'SEALS'] },
  { type: 'Pins & Bushes', anywhere: ['PIVOTPIN', 'HINGEPIN', 'KINGPIN', 'BUSH', 'DOWEL', 'SPLITPIN', 'LINCHPIN', 'COTTERPIN', 'WEARPAD', 'THRUSTWASHER'], words: ['PIN', 'PINS'] },
  { type: 'Bolts, Nuts & Hardware', anywhere: ['WASHER', 'STUD', 'FASTENER', 'SHIM', 'SPACER', 'CLAMP', 'CABLETIE'] },
  { type: 'Hoses & Pipes', anywhere: ['HOSE', 'PIPE', 'TUBING', 'ADAPTOR', 'ADAPTER', 'ELBOW', 'BANJO', 'TEEPIECE'], words: ['TUBE', 'FITTING', 'FITTINGS', 'UNION', 'NIPPLE'] },
  { type: 'Electrical', anywhere: ['SWITCH', 'SENSOR', 'SENDER', 'SOLENOID', 'HARNESS', 'WIRING', 'RELAY', 'FUSE', 'ALTERNATOR', 'STARTERMOTOR', 'BATTERY', 'HEATINGELEMENT', 'GLOWPLUG', 'HEATERPLUG'], words: ['ECU', 'ECM'] },
  { type: 'Filters', anywhere: ['FILTER', 'STRAINER', 'AIRCLEANER', 'PRECLEANER', 'FUELSEPARATOR', 'WATERSEPARATOR', 'FILTERELEMENT'] },
  { type: 'Bearings', anywhere: ['BEARING', 'BALLRACE', 'ROLLERCAGE', 'NEEDLEROLLER'] },
  { type: 'Brakes', anywhere: ['BRAKEPAD', 'BRAKEDISC', 'BRAKEDISK', 'BRAKEPLATE', 'BRAKESHOE', 'MASTERCYLINDER', 'WHEELCYLINDER'] },
  { type: 'Belts & Pulleys', anywhere: ['FANBELT', 'VBELT', 'POLYVEE', 'DRIVEBELT', 'PULLEY', 'BELTTENSIONER'] },
  { type: 'Body, Cab & Panels', anywhere: ['SEATBELT', 'BELTSEAT'] },
  { type: 'Hydraulics', anywhere: ['HYDRAULICMOTOR', 'HYDRAULICPUMP', 'GEARPUMP', 'PISTONPUMP', 'VALVEBLOCK', 'CONTROLVALVE', 'RELIEFVALVE', 'CHECKVALVE', 'RAMASSY', 'RAMROD', 'RAMTUBE', 'PISTONROD'], words: ['RAM', 'RAMS'] },
  { type: 'Hydraulics', words: ['CYLINDER', 'GLAND'], unless: ['CYLINDERHEAD', 'CYLINDERLINER', 'CYLINDERBLOCK'] },
  { type: 'Mountings & Rubber', anywhere: ['MOUNTING', 'ANTIVIBRATION', 'BUMPSTOP'], words: ['MOUNT', 'MTG'], unless: ['BRACKET', 'BKT', 'BRKT', 'PLATE'] },
];

const RULES: Rule[] = [
  { type: 'Decals & Labels', anywhere: ['DECAL', 'LABEL', 'STICKER', 'NAMEPLATE', 'CHEVRON'] },
  { type: 'Filters', anywhere: ['FILTER', 'ELEMENT', 'STRAINER', 'SEPARATOR', 'BREATHER', 'SEDIMENT', 'AIRCLEANER', 'PRECLEANER'] },
  {
    type: 'Lubricants & Fluids',
    anywhere: ['ENGINEOIL', 'AXLEOIL', 'TRANSMISSIONOIL', 'HYDRAULICOIL', 'HYDRAULICFLUID', 'GEAROIL', 'COOLANT', 'ANTIFREEZE', 'ADBLUE', 'BRAKEFLUID',
      'LUBRICANT', 'SPECIALGREASE', 'HPGREASE', 'MPGREASE', 'JCBGREASE', 'EXHAUSTFLUID'],
    unless: NOT_THE_FLUID,
  },
  {
    type: 'Lubricants & Fluids',
    words: ['OIL', 'GREASE', 'DEF'],
    unless: [...NOT_THE_FLUID, 'MOIL', 'MOUNT', 'BLOCK', 'ELECT', 'FUSE', 'RELAY', 'BAFFLE', 'BOX', 'BKT', 'TENSIONER', 'PLATE', 'HEATER', 'BOTTLE'],
    wholeWordOnly: true,
  },
  { type: 'Paint & Chemicals', anywhere: ['ADHESIVE', 'SEALANT', 'LOCTITE', 'THREADLOCK', 'AEROSOL', 'TOUCHUP', 'SPRAYPAINT'], words: ['PAINT'], unless: ['PAINTED', 'AIRCLEANER'] },
  { type: 'Seals & Gaskets', anywhere: ['SEAL', 'ORING', 'GASKET', 'PACKING', 'BACKUPRING', 'WEARRING', 'DUSTCOVER', 'BOOT'] },
  { type: 'Bearings', anywhere: ['BEARING', 'BALLRACE', 'ROLLERCAGE', 'NEEDLEROLLER'] },
  { type: 'Filters', words: ['AIRFILTER'] },
  {
    type: 'Cooling & AC',
    anywhere: ['AIRDUCT', 'RADIATOR', 'THERMOSTAT', 'COOLER', 'COOLINGPACK', 'INTERCOOLER', 'WATERPUMP', 'CONDENSER', 'EVAPORATOR', 'COMPRESSOR', 'AIRCON', 'HEATER', 'BLOWER'],
    words: ['FAN', 'AC', 'DUCT', 'DUCTS'],
  },
  { type: 'Belts & Pulleys', anywhere: ['FANBELT', 'VBELT', 'POLYVEE', 'PULLEY', 'TENSIONER', 'SPROCKET'], words: ['BELT', 'CHAIN'] },
  {
    type: 'Engine',
    anywhere: ['CYLINDERHEAD', 'CRANKSHAFT', 'CAMSHAFT', 'CONROD', 'CONNECTINGROD', 'PISTONRING', 'CYLINDERLINER', 'INJECTOR', 'NOZZLE', 'TURBO', 'FLYWHEEL',
      'TIMING', 'ROCKER', 'TAPPET', 'VALVESPRING', 'INTAKEVALVE', 'EXHAUSTVALVE', 'INLETVALVE', 'VALVEGUIDE', 'VALVESEAT', 'SUMP', 'DIPSTICK', 'GLOWPLUG',
      'HEATERPLUG', 'OILPUMP', 'ENGINE', 'DIESELMAX', 'ECOMAX', 'PUSHROD', 'MAINBEARING', 'BIGEND', 'CRANKCASE', 'INTAKEMANIFOLD', 'EXHAUSTMANIFOLD',
      'SHORTBLOCK', 'LONGBLOCK', 'COMMONRAIL', 'GUDGEON'],
    words: ['FIP'],
  },
  { type: 'Exhaust', anywhere: ['SILENCER', 'MUFFLER', 'EXHAUST', 'CATALYST', 'TAILPIPE'], words: ['DPF', 'SCR', 'DOC'] },
  { type: 'Fuel System', anywhere: ['FUEL', 'DIESEL', 'LIFTPUMP', 'INJECTIONPUMP', 'PRIMINGPUMP', 'ACCELERATOR', 'THROTTLE'] },
  { type: 'Brakes', anywhere: ['BRAKE', 'CALIPER', 'FRICTIONPLATE', 'FRICTIONDISC', 'COUNTERPLATE', 'PARKBRAKE', 'HANDBRAKE', 'MASTERCYLINDER'] },
  {
    type: 'Electrical',
    anywhere: ['SWITCH', 'RELAY', 'FUSE', 'HARNESS', 'WIRING', 'SENSOR', 'SENDER', 'LAMP', 'LIGHT', 'BULB', 'HORN', 'ALTERNATOR', 'STARTER', 'BATTERY',
      'CONTROLLER', 'DISPLAY', 'GAUGE', 'SOLENOID', 'MOTOR', 'BEACON', 'CONTROLPANEL', 'TERMINAL', 'WIPER', 'BUZZER', 'ALARM', 'RADIO', 'SPEAKER', 'ANTENNA',
      'MONITOR', 'CAMERA', 'ELECTRIC', 'POWERCABLE', 'CABLEASSY', 'BATTERYCABLE', 'LIVELINK', 'TELEMATIC', 'RESISTOR', 'DIODE', 'CONNECTOR', 'JUNCTIONBOX',
      'INDICATOR', 'ISOLATOR'],
    words: ['ECU', 'ECM', 'LED', 'CABLE', 'PLUG', '12V', '24V', 'SENS', 'COIL'],
  },
  { type: 'Steering', anywhere: ['STEERING', 'STEER', 'TRACKROD', 'TIEROD', 'BALLJOINT', 'DRAGLINK', 'ORBITROL', 'PRIORITYVALVE'] },
  {
    type: 'Transmission & Axle',
    anywhere: ['GEARBOX', 'TRANSMISSION', 'TORQUECONVERTER', 'CLUTCH', 'SYNCHRO', 'DIFFERENTIAL', 'PINION', 'CROWNWHEEL', 'CROWN', 'PLANET', 'SUNGEAR', 'ANNULUS',
      'AXLE', 'HALFSHAFT', 'DRIVESHAFT', 'PROPSHAFT', 'PROPELLERSHAFT', 'UNIVERSALJOINT', 'SPIDER', 'GEAR', 'SPLINE', 'WHEELHUB', 'HUB', 'CARRIER', 'DIFFLOCK',
      'POWERSHIFT', 'SHUTTLE', 'SELECTOR', 'SHIFT'],
    words: ['SHAFT', 'UJ', 'CROSS'],
  },
  { type: 'Tyres & Wheels', anywhere: ['TYRE', 'TIRE', 'WHEELRIM', 'WHEELNUT', 'WHEELSTUD', 'WHEELASSY', 'WHEELASSEMBLY'], words: ['RIM', 'WHEEL'] },
  {
    type: 'Buckets & Attachments',
    anywhere: ['BUCKET', 'TOOTH', 'TEETH', 'SIDECUTTER', 'CUTTINGEDGE', 'CUTTER', 'BREAKER', 'HAMMER', 'CHISEL', 'AUGER', 'GRAPPLE', 'QUICKHITCH', 'HITCH',
      'PALLETFORK', 'FORKS', 'RIPPER', 'COMPACTOR', 'TRENCHER', 'SWEEPER', 'BROOM', 'PLANER', 'MOWER', 'SHOVEL', 'TOOLCARRIER'],
    words: ['TIP', 'TIPS', 'FORK', 'BLADE'],
  },
  {
    type: 'Hydraulics',
    anywhere: ['HYDRAULIC', 'HYDRAULICPUMP', 'GEARPUMP', 'PISTONPUMP', 'VALVEBLOCK', 'CONTROLVALVE', 'RELIEFVALVE', 'CHECKVALVE', 'LOADERVALVE', 'SPOOL',
      'ACCUMULATOR', 'CYLINDER', 'GLAND', 'PISTON', 'PISTONROD', 'MANIFOLD', 'CARTRIDGE', 'JOYSTICK', 'SERVO', 'PILOT', 'DIVERTER', 'RAMASSY', 'RAMROD',
      'RAMTUBE', 'ORIFICE', 'TESTPOINT', 'VALVE'],
    words: ['RAM', 'RAMS', 'PUMP', 'VALVE', 'MRV', 'ARV'],
  },
  {
    type: 'Hoses & Pipes',
    anywhere: ['HOSE', 'PIPE', 'TUBING', 'ADAPTOR', 'ADAPTER', 'FITTING', 'ELBOW', 'UNION', 'BANJO', 'COUPLING', 'COUPLER', 'MANIFOLDBLOCK', 'TEEPIECE',
      'REDUCER', 'NIPPLE', 'FLANGE', 'SWIVEL', 'JOINT'],
    words: ['TEE', 'TUBE', 'SAE'],
  },
  {
    type: 'Pins & Bushes',
    anywhere: ['PIVOT', 'BUSH', 'PIVOTPIN', 'HINGEPIN', 'KINGPIN', 'DOWEL', 'SPLITPIN', 'LINCHPIN', 'COTTERPIN', 'SLEEVE', 'WEARPAD', 'THRUSTWASHER'],
    words: ['PIN', 'PINS'],
  },
  {
    type: 'Bolts, Nuts & Hardware',
    anywhere: ['BOLT', 'WASHER', 'SCREW', 'CAPSCREW', 'CIRCLIP', 'RIVET', 'SPRING', 'CLAMP', 'SHIM', 'SPACER', 'GROMMET', 'FASTENER', 'RETAINER', 'SNAPRING',
      'LOCKNUT', 'NYLOC', 'CABLETIE', 'TIEWRAP', 'CHAINLINK', 'PLUG', 'BLANKING', 'CAPNUT', 'SETSCREW', 'STUD', 'SPLITRING', 'COLLAR', 'KEEPER', 'SPIROL'],
    words: ['NUT', 'NUTS', 'CLIP', 'CLIPS', 'KEY', 'CAP', 'RING', 'CIRCLIPS'],
  },
  {
    type: 'Mountings & Rubber',
    anywhere: ['MOUNTING', 'BUFFER', 'CUSHION', 'DAMPER', 'ANTIVIBRATION', 'RUBBER', 'BUMPSTOP', 'SNUBBER'],
    words: ['MOUNT', 'MTG'],
    unless: ['BRACKET', 'BKT', 'BRKT', 'PLATE'],
  },
  {
    type: 'Undercarriage (tracks)',
    anywhere: ['GROUSER', 'TRACKCHAIN', 'TRACKSHOE', 'TRACKLINK', 'TRACKROLLER', 'TRACKADJUST', 'TRACKGROUP', 'IDLER', 'CARRIERROLLER', 'BOTTOMROLLER',
      'TOPROLLER', 'UNDERCARRIAGE'],
    words: ['TRACK', 'ROLLER', 'ROLLERS'],
  },
  {
    type: 'Structure (boom, arm, chassis)',
    anywhere: ['BOSS', 'SUPPORT', 'PRESSING', 'BOOM', 'DIPPER', 'LOADERARM', 'CHASSIS', 'KINGPOST', 'STABILISER', 'STABILIZER', 'SLEW', 'FRAME', 'COUNTERWEIGHT',
      'BALLAST', 'MAINFRAME', 'SUBFRAME', 'TOWER', 'MAST', 'CARRIAGE', 'LINKAGE', 'TIPPINGLINK', 'TIPPING', 'BELLCRANK', 'LINK', 'EXTENSION'],
    words: ['ARM', 'ARMS', 'LEG', 'LEGS', 'BAR', 'BEAM'],
  },
  {
    type: 'Body, Cab & Panels',
    anywhere: ['DOOR', 'GLASS', 'WINDOW', 'WINDSCREEN', 'MIRROR', 'SEAT', 'CANOPY', 'ROOF', 'PANEL', 'COVER', 'BONNET', 'HOOD', 'FENDER', 'MUDGUARD', 'BUMPER',
      'GRILLE', 'GRILL', 'HANDLE', 'LATCH', 'HINGE', 'STEP', 'LADDER', 'TRIM', 'FOAM', 'INSULATION', 'GUARD', 'CONSOLE', 'ARMREST', 'HEADLINER', 'SUNVISOR',
      'CABIN', 'CABASSY', 'ROPS', 'FOPS', 'TOOLBOX', 'LOCKER', 'FLOORMAT', 'CARPET', 'SEATBELT', 'KNOB', 'LEVER', 'PEDAL', 'BRACKET', 'PLATE', 'SHROUD', 'BAFFLE',
      'SKIRT', 'BEZEL', 'POCKET', 'MAT', 'TANK', 'TANKCAP', 'FILLER', 'STRAP', 'BLIND', 'STRIP', 'EDGING', 'SHIELD', 'STRUT', 'BOX', 'CLADDING', 'SPOILER',
      'VISOR', 'HANDRAIL', 'GRABRAIL', 'BELTSEAT'],
    words: ['CAB', 'LOCK', 'MAT', 'GUARD', 'PLT', 'BKT', 'BRKT', 'PAD', 'PADS'],
  },
  // A welded assembly ("WA ...") with nothing more specific in its name is a fabricated part.
  { type: 'Structure (boom, arm, chassis)', words: ['WA'] },
  { type: 'Service Kits & Tools', anywhere: ['SERVICEKIT', 'TOOL', 'SPANNER', 'GREASEGUN', 'MANUAL', 'HANDBOOK', 'GAUGEKIT', 'KIT'], words: ['BOOK'] },
];

/** Every part type, in the order they are best offered in a list; "Other" last. */
export const PART_TYPES: string[] = [...new Set(RULES.map((rule) => rule.type))].sort().concat('Other');

const upper = (value: unknown) => String(value ?? '').toUpperCase();

/** The description in upper case with everything but letters and digits removed. */
export function compactText(value: unknown): string {
  return upper(value).replace(/[^A-Z0-9]/g, '');
}

function wordsOf(value: unknown): string[] {
  return upper(value).split(/[^A-Z0-9]+/).filter(Boolean);
}

/** The part type a description names, or "Other" when it names none. */
export function partType(description: unknown): string {
  const whole = compactText(description);
  const words = wordsOf(description);
  for (const rule of [...COMPONENT_RULES, ...RULES]) {
    if (rule.unless?.some((word) => whole.includes(word))) continue;
    if (rule.anywhere?.some((word) => whole.includes(word))) return rule.type;
    if (rule.words?.some((short) => words.some((word) => word === short || (!rule.wholeWordOnly && word.length > short.length + 2 && word.endsWith(short))))) {
      return rule.type;
    }
  }
  return 'Other';
}

/** JCB's backhoe model codes, as its Cat 1 / Cat 2 columns write them. */
const BACKHOE_MODELS = new Set(['3DX', '3CX', '2DX', '4DX', '3D', '3DE', '3DS', '4D', '4CX', '3DXL']);

/** Every machine name `machineFor` gives, for a filter list. */
export const MACHINES = ['Backhoe loader', 'Excavator', 'Wheel loader', 'Compactor', 'Skid steer loader', 'Telehandler (Loadall)', 'Generator', 'Attachment', 'Engine',
  'Lubricant', 'Not stated in the list'];

/** The machine a part belongs to, from the price list's own category columns (Cat 1 / Cat 2 in the
 *  JCB list): BHL is a backhoe loader, EXC an excavator, and so on. A backhoe part tagged with a
 *  model says which, e.g. "Backhoe loader (3DX)". */
export function machineFor(cat1: unknown, cat2: unknown): string {
  const c1 = upper(cat1).trim();
  const c2 = upper(cat2).trim();
  if (c1 === 'BHL' || BACKHOE_MODELS.has(c1) || BACKHOE_MODELS.has(c2)) {
    const model = BACKHOE_MODELS.has(c2) ? c2 : BACKHOE_MODELS.has(c1) ? c1 : '';
    return model ? `Backhoe loader (${model})` : 'Backhoe loader';
  }
  if (c2 === 'EXC') return 'Excavator';
  if (c2 === 'WLC' || c2 === '455' || c1 === '455') return 'Wheel loader';
  if (c2 === 'COM') return 'Compactor';
  if (c1 === 'SSL' || c2 === 'SSL') return 'Skid steer loader';
  if (['TH', '528', '530'].includes(c1) || ['528', '530'].includes(c2)) return 'Telehandler (Loadall)';
  if (c1 === 'GEN' || ['G1', 'G16', 'G18', 'G20'].includes(c2)) return 'Generator';
  if (c1 === 'ATT') return 'Attachment';
  if (c1 === 'ENG') return 'Engine';
  if (c1 === 'LUB') return 'Lubricant';
  return 'Not stated in the list';
}

/** Whether a part fits the JCB 3DX, as far as the list says: "Yes" when it is tagged 3DX or its
 *  description names the 3DX (or a 3DX Super/Xtra/Plus); "Check (older 3D)" when it is for the
 *  older JCB 3D, whose pins, bushes and seals often but not always carried over; else blank. */
export function fits3dx(cat1: unknown, cat2: unknown, description: unknown): '' | 'Yes' | 'Check (older 3D)' {
  const tags = [upper(cat1).trim(), upper(cat2).trim()];
  const text = upper(description);
  if (tags.includes('3DX') || /(?<![0-9A-Z])3\s?DX/.test(text)) return 'Yes';
  if (tags.some((tag) => ['3D', '3DE', '3DS'].includes(tag)) || /(?<![0-9A-Z])3D(?![A-Z0-9])/.test(text)) return 'Check (older 3D)';
  return '';
}
