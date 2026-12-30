/**
 * BinCheck Core Municipal Recycling and Barcode Rules Engine
 * Evaluates UPC-A / EAN-13 barcodes, SPI resin codes (#1-#7), and household
 * materials against official City of Seattle (Seattle Public Utilities /
 * King County HHW program) and City of Portland (Bureau of Planning and
 * Sustainability / Metro drop-off network) solid waste program rules.
 */

import { MUNICIPAL_RULES_SNAPSHOT } from "../data/municipal-rules-2026.js";

export const SUPPORTED_CITIES = {
  "seattle-wa": {
    id: "seattle-wa",
    name: "City of Seattle, WA",
    shortName: "Seattle, WA",
    county: "King County",
    operator: "Seattle Public Utilities (SPU)",
    sourceUrl: "https://www.seattle.gov/utilities/your-services/collection-and-disposal/recycling",
    dropOffName: "South Household Hazardous Waste Facility (King County HHW program)",
    dropOffAddress: "8100 2nd Ave S, Seattle, WA 98108",
    dropOffHours: "Thu-Fri-Sat 9:00 AM - 5:00 PM (North HHW Facility: 12550 Stone Ave N, Sun-Mon-Tue 9:00 AM - 5:00 PM)",
    retailBagDropOff: "Safeway, Fred Meyer, or QFC front-of-store plastic film return bins (optional; SPU curbside guidance routes bags and wrap to the garbage)",
    greenWasteBagRule: "Food & yard waste service is required for every household; yard trimmings, leaves, branches, and plants go in the food & yard waste cart (extra yard waste with advance notice)"
  },
  "portland-or": {
    id: "portland-or",
    name: "City of Portland, OR",
    shortName: "Portland, OR",
    county: "Multnomah County",
    operator: "City of Portland Bureau of Planning and Sustainability (BPS)",
    sourceUrl: "https://www.portland.gov/bps/garbage-recycling/recycling",
    dropOffName: "Metro Central Transfer Station and Household Hazardous Waste Facility",
    dropOffAddress: "6161 NW 61st Ave, Portland, OR 97210",
    dropOffHours: "HHW facility Mon-Sat 9:00 AM - 4:00 PM (closed Sunday); transfer station 8:00 AM - 5:00 PM daily",
    retailBagDropOff: "Grocery store film drop-off bins or free RecycleOn Centers (never in the blue cart)",
    greenWasteBagRule: "Homes up to 4 units put yard waste and food scraps together in the green compost bin; branches under 4 inches thick and 36 inches long; liners: paper, paper bag, or BPI-certified compostable bag"
  }
};

export const RESIN_CODE_METADATA = {
  1: {
    code: 1,
    symbol: "#1 PET / PETE",
    polymer: "Polyethylene Terephthalate",
    commonItems: "Water bottles, soda bottles, salad dressing containers, peanut butter jars",
    curbsideAcceptedSeattle: true,
    curbsideAcceptedPortland: true,
    defaultMaterialId: "resin-1-pet"
  },
  2: {
    code: 2,
    symbol: "#2 HDPE",
    polymer: "High-Density Polyethylene",
    commonItems: "Milk jugs, laundry detergent bottles, shampoo bottles, bleach jugs",
    curbsideAcceptedSeattle: true,
    curbsideAcceptedPortland: true,
    defaultMaterialId: "resin-2-hdpe"
  },
  3: {
    code: 3,
    symbol: "#3 PVC",
    polymer: "Polyvinyl Chloride",
    commonItems: "Plumbing pipes, vinyl siding, blister packs, clear food wrap",
    curbsideAcceptedSeattle: false,
    curbsideAcceptedPortland: false,
    defaultMaterialId: "resin-3-pvc"
  },
  4: {
    code: 4,
    symbol: "#4 LDPE",
    polymer: "Low-Density Polyethylene",
    commonItems: "Plastic grocery bags, bread bags, dry-cleaning film, squeezable bottles",
    curbsideAcceptedSeattle: false,
    curbsideAcceptedPortland: false,
    defaultMaterialId: "resin-4-ldpe-film"
  },
  5: {
    code: 5,
    symbol: "#5 PP",
    polymer: "Polypropylene",
    commonItems: "Yogurt tubs, butter/margarine tubs, takeout food containers, bottle caps",
    curbsideAcceptedSeattle: true,
    curbsideAcceptedPortland: true,
    defaultMaterialId: "resin-5-pp"
  },
  6: {
    code: 6,
    symbol: "#6 PS / Styrofoam",
    polymer: "Polystyrene (Expanded Foam or Rigid)",
    commonItems: "Styrofoam takeout clamshells, foam egg cartons, disposable coffee cups, packing peanuts",
    curbsideAcceptedSeattle: false,
    curbsideAcceptedPortland: false,
    defaultMaterialId: "resin-6-ps-foam"
  },
  7: {
    code: 7,
    symbol: "#7 Other / Multi-Layer",
    polymer: "Polycarbonate, PLA Bioplastic, or Multi-Layer Laminate Pouches",
    commonItems: "Juice pouches, chip bags, 5-gallon cooler jugs, compostable PLA cups",
    curbsideAcceptedSeattle: false,
    curbsideAcceptedPortland: false,
    defaultMaterialId: "resin-7-other"
  }
};

export const MATERIAL_CATEGORIES = {
  "resin-1-pet": {
    id: "resin-1-pet",
    title: "Clear or Colored #1 PET Plastic Bottle / Jug",
    resinCode: 1,
    baseRiskScore: 10,
    mrfFailureMode: "Liquid weight causes optical air-jets to misfire #1 PET into the paper stream; always empty before binning.",
    seattle: {
      stream: "RECYCLE_CART",
      badgeLabel: "Recycle in Curbside Cart",
      prepSteps: [
        "Empty all liquid and give a quick rinse; recycling must be empty, clean, and dry.",
        "Items must be bigger than 3 inches so sorting equipment can capture them.",
        "Place the bottle loose in the Seattle recycling cart; never bag recyclables."
      ],
      dropOffNote: "Accepted in the Seattle curbside recycling cart (empty, clean, dry)."
    },
    portland: {
      stream: "RECYCLE_CART",
      badgeLabel: "Recycle in Blue Roll Cart",
      prepSteps: [
        "Empty and dry the bottle; it must be free of food residue.",
        "Portland sorts plastics by size and shape, so ignore the resin number: bottles and jars with a neck are accepted.",
        "Place the bottle loose in the blue roll cart; caps are OK if screwed on."
      ],
      dropOffNote: "Accepted in the Portland blue roll cart; deposit bottles can also go to a BottleDrop Center."
    },
    divergenceSummary: "Both cities accept empty #1 PET bottles curbside. Seattle sorts by material category (items over 3 inches); Portland sorts by size and shape (bottles with a neck, at least 2x2 inches) and tells residents to ignore the resin number."
  },
  "resin-2-hdpe": {
    id: "resin-2-hdpe",
    title: "Rigid #2 HDPE Jug or Detergent Bottle",
    resinCode: 2,
    baseRiskScore: 12,
    mrfFailureMode: "Chemical or milk fat residue breeds mold in baled plastics and degrades recycled pellet odor grades.",
    seattle: {
      stream: "RECYCLE_CART",
      badgeLabel: "Recycle in Curbside Cart",
      prepSteps: [
        "Empty milk, detergent, or household cleaner completely and swish with water.",
        "Milk jugs and plastic soap bottles are accepted in the Seattle recycling cart.",
        "Place the jug loose in the cart; never bag recyclables."
      ],
      dropOffNote: "Accepted in the Seattle curbside recycling cart."
    },
    portland: {
      stream: "RECYCLE_CART",
      badgeLabel: "Recycle in Blue Roll Cart",
      prepSteps: [
        "Rinse out detergent or milk residue so the jug is free of food residue and dry.",
        "Jugs are accepted by shape in the blue roll cart; caps are OK if screwed on.",
        "Never place motor oil or pesticide jugs in the blue cart; those go to a hazardous waste facility."
      ],
      dropOffNote: "Accepted in the Portland blue roll cart."
    },
    divergenceSummary: "Both cities accept clean #2 HDPE milk and detergent jugs curbside; both prohibit automotive oil or pesticide containers in the cart."
  },
  "resin-3-pvc": {
    id: "resin-3-pvc",
    title: "#3 PVC Vinyl Packaging or Pipe",
    resinCode: 3,
    baseRiskScore: 88,
    mrfFailureMode: "PVC releases hydrochloric acid gas at PET melting temperatures (260 C), ruining entire multi-ton batches of #1 PET resin.",
    seattle: {
      stream: "TRASH_CART",
      badgeLabel: "Trash Cart Only (Do Not Recycle)",
      prepSteps: [
        "Check the triangle code for #3 (PVC/V) and keep it out of the recycling cart.",
        "Seattle accepts plastic bottles, jugs, and tubs; PVC pipe and vinyl packaging are not among them.",
        "Place small PVC packaging or vinyl items in the garbage cart."
      ],
      dropOffNote: "Not accepted in Seattle curbside recycling; PVC pipe and vinyl siding go in the garbage."
    },
    portland: {
      stream: "TRASH_CART",
      badgeLabel: "Garbage Cart Only",
      prepSteps: [
        "Keep #3 PVC out of the blue roll cart to prevent PET melt contamination.",
        "Portland accepts plastics by shape (bottles, jugs, tubs, buckets); PVC pipe and vinyl packaging do not qualify.",
        "Place small vinyl packaging in the garbage cart."
      ],
      dropOffNote: "Not accepted in Portland curbside recycling."
    },
    divergenceSummary: "Both cities reject #3 PVC in curbside recycling because chlorine contaminates #1 PET regrind."
  },
  "resin-4-ldpe-film": {
    id: "resin-4-ldpe-film",
    title: "Plastic Grocery Bag / #4 LDPE Film Wrap",
    resinCode: 4,
    baseRiskScore: 95,
    mrfFailureMode: "Flexible #4 LDPE bags and film wrap tightly around rotating MRF star-screen shafts, forcing dangerous manual line shutdowns every shift.",
    seattle: {
      stream: "TRASH_CART",
      badgeLabel: "Garbage Cart (Never in Recycling)",
      prepSteps: [
        "Seattle's official sorting guidance routes plastic bags, wraps, and wrappers to the garbage, never the recycling cart.",
        "Never bag recyclables or place plastic grocery bags in the recycling cart; film tangles sorting equipment.",
        "Clean dry film may optionally be returned to Safeway, Fred Meyer, or QFC front-of-store drop-off bins; soiled film goes in the garbage."
      ],
      dropOffNote: "Seattle curbside guidance routes bags and film to the garbage; clean dry film may optionally go to retail drop-off bins."
    },
    portland: {
      stream: "SPECIAL_DROPOFF",
      badgeLabel: "Retail or RecycleOn Drop-Off Only",
      prepSteps: [
        "Plastic bags and stretchy film are never allowed in the blue roll cart.",
        "Return clean dry film to grocery store drop-off bins or a free RecycleOn Center.",
        "Soiled film goes in the garbage cart."
      ],
      dropOffNote: "Free drop-off at RecycleOn Centers and grocery stores; never in the blue cart."
    },
    divergenceSummary: "Real rule difference: Seattle's official sorting guidance routes plastic bags and wrap to the garbage, while Portland runs a free drop-off network (RecycleOn Centers and grocery stores) for clean film. Both ban film from the curbside recycling cart."
  },
  "resin-5-pp": {
    id: "resin-5-pp",
    title: "#5 Polypropylene Tub or Takeout Container",
    resinCode: 5,
    baseRiskScore: 22,
    mrfFailureMode: "Food-soiled yogurt or takeout tubs introduce organic bacteria and cause optical NIR sorters to misread dark or coated surfaces.",
    seattle: {
      stream: "RECYCLE_CART",
      badgeLabel: "Recycle in Curbside Cart (Clean & Dry)",
      prepSteps: [
        "Scrape and rinse all yogurt, dip, or takeout food residue from the #5 PP tub.",
        "Yogurt and sauce tubs are accepted in the Seattle recycling cart when empty, clean, and dry.",
        "Place clean rigid #5 tubs loose in the cart."
      ],
      dropOffNote: "Accepted in the Seattle curbside recycling cart when empty, clean, and dry."
    },
    portland: {
      stream: "RECYCLE_CART",
      badgeLabel: "Recycle in Blue Roll Cart (Clean & Dry)",
      prepSteps: [
        "Rinse the tub free of food residue and let it dry.",
        "Tubs (yogurt, cottage cheese) and buckets are accepted by shape in the blue roll cart.",
        "Place clean tubs loose in the cart; caps are OK if screwed on."
      ],
      dropOffNote: "Accepted in the Portland blue roll cart."
    },
    divergenceSummary: "Both cities accept clean #5 PP tubs curbside; Portland also accepts plastic buckets and rigid plant pots by shape."
  },
  "resin-6-ps-foam": {
    id: "resin-6-ps-foam",
    title: "#6 Polystyrene / Styrofoam Cup or Clamshell",
    resinCode: 6,
    baseRiskScore: 86,
    mrfFailureMode: "Expanded #6 polystyrene shatters into static-charged foam beads under compaction, contaminating paper bales and clogging optical air nozzles.",
    seattle: {
      stream: "TRASH_CART",
      badgeLabel: "Garbage Cart Only",
      prepSteps: [
        "Seattle lists foam trays, instant food containers, and foam blocks under garbage; never place them in recycling or compost.",
        "Bag foam packing peanuts so they do not blow into storm drains.",
        "Place food-stained foam cups and clamshells directly in the garbage cart."
      ],
      dropOffNote: "Foam is not accepted in Seattle curbside carts; it goes in the garbage."
    },
    portland: {
      stream: "TRASH_CART",
      badgeLabel: "Garbage Cart Only",
      prepSteps: [
        "Portland lists Styrofoam as an allowed garbage item; keep it out of the blue cart and the green compost bin.",
        "Bag foam packing peanuts tightly before placing them in the garbage cart.",
        "Reusable clean shipping foam can be reused or offered through reuse networks."
      ],
      dropOffNote: "Styrofoam is an allowed garbage item in Portland; never in recycling or compost."
    },
    divergenceSummary: "Both cities route #6 foam to the garbage: Seattle lists foam trays and blocks under garbage, and Portland lists Styrofoam as an allowed garbage item. Neither accepts foam in curbside recycling."
  },
  "resin-7-other": {
    id: "resin-7-other",
    title: "#7 Multi-Layer Pouch, PLA Bioplastic, or Mixed Resin",
    resinCode: 7,
    baseRiskScore: 82,
    mrfFailureMode: "PLA bioplastics (#7) and multi-layer snack pouches do not melt compatibly with #1 PET or #2 HDPE and ruin structural integrity of recycled flake.",
    seattle: {
      stream: "TRASH_CART",
      badgeLabel: "Trash Cart Only",
      prepSteps: [
        "Do not place #7 pouches, chip bags, or 'compostable' PLA plastic cups in the Seattle recycling cart.",
        "Seattle accepts plastic bottles, jugs, and tubs; multi-layer pouches are none of these.",
        "Dispose of #7 packaging in the garbage cart."
      ],
      dropOffNote: "Not accepted in Seattle curbside recycling."
    },
    portland: {
      stream: "TRASH_CART",
      badgeLabel: "Garbage Cart Only",
      prepSteps: [
        "Anything not shaped like a bottle, tub, bucket, or jug is not allowed in Portland's blue cart.",
        "Keep #7 pouches, juice pouches, and coated cartons out of the blue cart and the green bin.",
        "Place in the garbage cart."
      ],
      dropOffNote: "Not accepted in Portland curbside recycling."
    },
    divergenceSummary: "Both cities reject #7 multi-layer pouches in municipal recycling; rigid #7 tubs are shape-dependent in both cities, so they are conditional rather than unconditionally cart-eligible."
  },
  "glass-jar-bottle": {
    id: "glass-jar-bottle",
    title: "Clean Glass Beverage Bottle or Food Jar",
    resinCode: null,
    baseRiskScore: 25,
    mrfFailureMode: "Unrinsed jars attract pests, while broken glass shards embed into wet cardboard fibers and wear down MRF conveyor bearings.",
    seattle: {
      stream: "RECYCLE_CART",
      badgeLabel: "Accepted in Seattle Recycling Cart",
      prepSteps: [
        "Empty and rinse glass pasta jars, condiment bottles, and beverage bottles.",
        "Glass bottles and jars of any color are accepted loose in the Seattle recycling cart; labels can stay on.",
        "Never include drink glasses or window glass."
      ],
      dropOffNote: "Accepted loose in the Seattle curbside recycling cart."
    },
    portland: {
      stream: "GLASS_BIN",
      badgeLabel: "Separate Yellow Glass-Only Bin (Never in Blue Cart)",
      prepSteps: [
        "Glass is banned from the blue roll cart; always collect it separately.",
        "Place all glass bottles and jars (any color, labels OK) in the yellow glass-only bin set out at the curb, or take them to a drop-off depot.",
        "Never include drinking glasses, dishware, ceramics, light bulbs, window glass, or mirrors."
      ],
      dropOffNote: "Collected separately in the yellow glass-only bin; never in the blue cart."
    },
    divergenceSummary: "Key divergence: Seattle accepts glass bottles and jars loose in the commingled recycling cart, while Portland bans glass from the blue roll cart and collects it separately in a yellow glass-only bin."
  },
  "broken-glass-ceramic": {
    id: "broken-glass-ceramic",
    title: "Broken Glass, Ceramic Mug, Pyrex, or Mirror",
    resinCode: null,
    baseRiskScore: 92,
    mrfFailureMode: "Ceramics and heat-resistant borosilicate glass (Pyrex) have higher melting points than container glass, causing weak stone inclusions and bottle explosions in glass furnaces.",
    seattle: {
      stream: "TRASH_CART",
      badgeLabel: "Wrap Safely & Place in Garbage Cart",
      prepSteps: [
        "Never place broken glass, ceramic dishes, Pyrex, or mirrors in the recycling cart.",
        "Wrap sharp fragments in heavy cardboard or newspaper and tape shut to protect collection crews.",
        "Place the wrapped bundle in the garbage cart."
      ],
      dropOffNote: "Prohibited in all Seattle recycling streams."
    },
    portland: {
      stream: "TRASH_CART",
      badgeLabel: "Wrap Safely & Place in Garbage Cart",
      prepSteps: [
        "Keep broken glass, ceramics, and mirrors out of the blue cart and out of the yellow glass-only bin (no drinkware or ceramics).",
        "Box or wrap sharp shards securely before placing them in the garbage cart; broken glass must be bagged."
      ],
      dropOffNote: "Prohibited in the blue cart and the yellow glass bin; bagged broken glass goes in the garbage."
    },
    divergenceSummary: "Both jurisdictions strictly prohibit broken glass, ceramics, Pyrex, and mirrors in recycling; Portland explicitly bans them from the glass-only bin as well."
  },
  "aluminum-steel-can": {
    id: "aluminum-steel-can",
    title: "Empty Aluminum Beverage Can or Steel Soup Can",
    resinCode: null,
    baseRiskScore: 8,
    mrfFailureMode: "Eddy-current separators (for aluminum) and overhead cross-belt magnets (for steel) recover metal at over 95% efficiency if cans are empty and not nested inside plastic bags.",
    seattle: {
      stream: "RECYCLE_CART",
      badgeLabel: "High-Value Curbside Recycle",
      prepSteps: [
        "Empty all liquid or food from the aluminum or steel can and rinse.",
        "Aluminum cans, steel cans, and clean foil trays are accepted in the Seattle recycling cart.",
        "Place cans loose in the cart."
      ],
      dropOffNote: "Accepted in the Seattle curbside recycling cart."
    },
    portland: {
      stream: "RECYCLE_CART",
      badgeLabel: "High-Value Blue Cart Recycle",
      prepSteps: [
        "Drain and rinse beverage or food cans completely; items must be empty and dry.",
        "Empty aerosol cans and empty dry paint cans are also accepted in the blue cart.",
        "Place cans loose in the blue roll cart."
      ],
      dropOffNote: "Accepted in the Portland blue roll cart."
    },
    divergenceSummary: "Both cities treat clean aluminum and steel cans as their highest-value, lowest-contamination curbside recyclables; Portland also accepts empty aerosol cans and dry paint cans."
  },
  "soiled-foil-tray": {
    id: "soiled-foil-tray",
    title: "Aluminum Foil or Foil Baking Tray",
    resinCode: null,
    baseRiskScore: 55,
    mrfFailureMode: "Cheese-encrusted or flat crumpled foil sheets either contaminate paper fibers with grease or ride the 2D paper screens instead of dropping to the eddy-current magnet.",
    seattle: {
      stream: "SPLIT_DISPOSAL",
      badgeLabel: "Clean Foil Trays Recycle / Greasy Foil Trash",
      prepSteps: [
        "If foil has baked-on cheese, meat grease, or lasagna sauce, place it in the garbage cart.",
        "Clean foil trays are accepted with metal cans and scrap in the Seattle recycling cart.",
        "Place clean foil trays loose in the cart."
      ],
      dropOffNote: "Clean foil trays accepted curbside; greasy foil goes in the garbage."
    },
    portland: {
      stream: "SPLIT_DISPOSAL",
      badgeLabel: "Ball Clean Foil to Baseball Size / Trash Greasy Foil",
      prepSteps: [
        "Discard food-soiled aluminum foil wrap in the garbage cart.",
        "Clean aluminum foil and trays go in the blue cart only if balled up to at least the size of a baseball.",
        "Small metal pieces can be collected inside a soup can, crimped tightly closed."
      ],
      dropOffNote: "Clean balled foil accepted in the blue cart; soiled foil goes in the garbage."
    },
    divergenceSummary: "Both cities require foil to be completely free of food grease; Portland specifies balling clean foil to at least baseball size so it sorts as a 3D container."
  },
  "clean-cardboard-paper": {
    id: "clean-cardboard-paper",
    title: "Clean Corrugated Cardboard Box, Mailer, or Office Paper",
    resinCode: null,
    baseRiskScore: 10,
    mrfFailureMode: "Bubble-lined mailers and plastic air pillows mixed inside unflattened boxes jam cardboard disc screens and contaminate pulping vats.",
    seattle: {
      stream: "RECYCLE_CART",
      badgeLabel: "Flatten & Recycle in Cart",
      prepSteps: [
        "Remove all plastic air pillows, bubble wrap, and foam inserts from shipping boxes.",
        "Flatten cardboard so it takes up less room; labels and tape are okay.",
        "Keep paper and cardboard dry and place them loose in the Seattle recycling cart."
      ],
      dropOffNote: "Accepted in the Seattle curbside recycling cart."
    },
    portland: {
      stream: "RECYCLE_CART",
      badgeLabel: "Flatten & Recycle in Blue Cart",
      prepSteps: [
        "Strip out plastic packaging film and foam inserts; plastic-padded mailers are not accepted.",
        "Flatten boxes to fit the blue cart; extra cardboard can be taped into bundles no larger than 3 feet in any direction and leaned next to the cart.",
        "No wax-coated cardboard or paper coated with food, wax, foil, or plastic."
      ],
      dropOffNote: "Accepted in the blue cart; extra flattened cardboard bundles (max 3 feet) lean next to the cart."
    },
    divergenceSummary: "Both cities accept clean flattened cardboard and paper curbside; Portland sets a 3-foot bundle limit for extra cardboard and bans wax-coated or food-coated paper."
  },
  "greasy-pizza-box": {
    id: "greasy-pizza-box",
    title: "Greasy Corrugated Pizza Delivery Box",
    resinCode: null,
    baseRiskScore: 68,
    mrfFailureMode: "Hydrophobic pizza oil and melted cheese cannot be washed out of cellulose fibers during water-slurry pulping, creating weak spots and holes in recycled paperboard.",
    seattle: {
      stream: "ORGANICS_CART",
      badgeLabel: "Food & Yard Waste (Compost) Cart",
      prepSteps: [
        "Remove all leftover crusts, cheese, wax paper liners, and plastic pizza-saver tripods.",
        "Food-soiled paper, including greasy pizza boxes, goes in the food & yard waste (compost) cart; it has been banned from the garbage since 2015.",
        "Clean dry cardboard parts (like an unsoiled lid) can go in the recycling cart."
      ],
      dropOffNote: "Greasy pizza boxes compost in the food & yard waste cart; food-soiled paper is banned from the garbage."
    },
    portland: {
      stream: "RECYCLE_CART",
      badgeLabel: "Blue Roll Cart (Empty, Small Grease OK)",
      prepSteps: [
        "The box must be completely empty with no food residue; remove liners and leftover food.",
        "Empty pizza delivery boxes with small amounts of grease go in the blue recycling cart.",
        "Food-soiled boxes go in the green compost bin; frozen pizza boxes go in the garbage."
      ],
      dropOffNote: "Empty lightly-greasy boxes recycle in the blue cart; food-soiled boxes compost in the green bin."
    },
    divergenceSummary: "Key divergence: Seattle composts greasy pizza boxes in the food & yard waste cart (food-soiled paper is banned from garbage), while Portland recycles empty pizza boxes with small amounts of grease in the blue cart and composts only food-soiled boxes."
  },
  "lithium-household-battery": {
    id: "lithium-household-battery",
    title: "Lithium-Ion, Rechargeable, or Household Battery",
    resinCode: null,
    baseRiskScore: 100,
    mrfFailureMode: "CRITICAL FIRE HAZARD: Compaction blades in collection trucks and MRF balers puncture lithium-ion cells, causing thermal runaway fires that destroy sorting facilities.",
    seattle: {
      stream: "SPECIAL_DROPOFF",
      badgeLabel: "HHW Facility or Special Collection (Fire Risk)",
      prepSteps: [
        "NEVER place lithium-ion, rechargeable, button-cell, or AA/AAA batteries in any cart; batteries are banned from Seattle garbage.",
        "Apply clear tape over the terminals of lithium and rechargeable batteries to prevent short circuits.",
        "Deliver to the South HHW Facility (8100 2nd Ave S, Thu-Sat 9-5) or North HHW Facility (12550 Stone Ave N, Sun-Tue 9-5), free for King County residents, or use a special item collection."
      ],
      dropOffNote: "South HHW Facility 8100 2nd Ave S (Thu-Sat 9-5) or North HHW Facility 12550 Stone Ave N (Sun-Tue 9-5); Household Hazards Line (206) 296-4692."
    },
    portland: {
      stream: "SPECIAL_DROPOFF",
      badgeLabel: "Bagged on Glass Bin (Houses) or Drop-Off",
      prepSteps: [
        "NEVER put batteries in the garbage or mixed recycling; they can spark and cause fires.",
        "Houses (including duplexes, triplexes, and fourplexes): tape any battery not labeled Alkaline on both ends, seal all batteries in a clear 1-quart zip bag, and place the bag on top of glass in the yellow glass bin.",
        "Apartments and businesses: take batteries to drop-off sites or the Metro Central HHW facility (6161 NW 61st Ave, Mon-Sat 9-4). No vape pens, embedded-battery items, or damaged batteries."
      ],
      dropOffNote: "Metro Central HHW facility 6161 NW 61st Ave (Mon-Sat 9-4); houses may set out bagged batteries on top of the glass bin; Metro Recycling Information (503) 234-3000."
    },
    divergenceSummary: "Both cities treat batteries as a critical fire hazard banned from carts. Seattle routes residents to King County HHW facilities, while Portland houses can set out bagged batteries on top of the glass bin and apartments use drop-off sites."
  },
  "electronics-ewaste": {
    id: "electronics-ewaste",
    title: "Electronics, Cables, Power Cords, or Small Appliances",
    resinCode: null,
    baseRiskScore: 96,
    mrfFailureMode: "Power cords wrap MRF disc screens like steel cables, while circuit boards contain lead solder, mercury switches, and embedded lithium cells.",
    seattle: {
      stream: "SPECIAL_DROPOFF",
      badgeLabel: "Special Item Collection or Drop-Off",
      prepSteps: [
        "Do not place electronics, chargers, cords, or small appliances in any cart; electronics are banned from Seattle garbage.",
        "Wipe personal data from phones or laptops before drop-off.",
        "Use a Seattle special item collection for electronics or a transfer station drop-off."
      ],
      dropOffNote: "Special item collection or transfer station drop-off; electronics are banned from garbage."
    },
    portland: {
      stream: "SPECIAL_DROPOFF",
      badgeLabel: "Metro Drop-Off Network",
      prepSteps: [
        "Keep all cords, electronics, and small appliances out of the blue cart and the garbage.",
        "Drop off computers, monitors, and TVs at Metro drop-off locations; some items can be dropped off for free.",
        "Call Metro Recycling Information at (503) 234-3000 for locations."
      ],
      dropOffNote: "Metro drop-off locations for computers, monitors, and TVs; call (503) 234-3000."
    },
    divergenceSummary: "Both cities ban cords and e-waste from curbside carts and garbage: Seattle uses special item collections and transfer stations, while Portland uses the Metro drop-off network."
  },
  "yard-trimmings-brush": {
    id: "yard-trimmings-brush",
    title: "Yard Trimmings, Leaves, Grass Clippings & Brush",
    resinCode: null,
    baseRiskScore: 78,
    mrfFailureMode: "Wet grass and leaves dumped in single-stream recycling carts coat paper and cardboard in nitrogen-rich moisture and sap, ruining fiber bales.",
    seattle: {
      stream: "ORGANICS_CART",
      badgeLabel: "Food & Yard Waste Cart (Required Service)",
      prepSteps: [
        "Never place leaves, grass clippings, or branches inside the recycling cart; yard debris is also banned from the garbage.",
        "Food & yard waste service is required for every Seattle household; put yard trimmings, leaves, branches, and plants in the food & yard waste cart.",
        "Extra yard waste can be set out with advance notice."
      ],
      dropOffNote: "Required food & yard waste cart at the curb; transfer stations also accept yard waste."
    },
    portland: {
      stream: "ORGANICS_CART",
      badgeLabel: "Green Compost Bin",
      prepSteps: [
        "Keep grass, leaves, and branches out of the blue recycling cart.",
        "Homes (and smallplexes up to 4 units) put yard waste together with food scraps in the green compost bin.",
        "Branches must be under 4 inches thick and 36 inches long; no stumps, dirt, rocks, sod, or treated wood."
      ],
      dropOffNote: "Green compost bin at the curb; Metro transfer stations accept yard debris."
    },
    divergenceSummary: "Both cities compost yard waste together with food scraps in a dedicated organics cart: Seattle requires food & yard waste service for every household, while Portland homes (up to 4 units) use the green compost bin with branch size limits."
  },
  "liquid-full-bottle": {
    id: "liquid-full-bottle",
    title: "Half-Full Plastic Beverage Bottle with Liquid & Cap",
    resinCode: 1,
    baseRiskScore: 74,
    mrfFailureMode: "Heavy liquid-filled bottles exceed the mass threshold of optical air-classification jets, dropping into the paper bunker and soaking cardboard bales when crushed.",
    seattle: {
      stream: "SPLIT_DISPOSAL",
      badgeLabel: "Empty Liquid First, Then Recycle Bottle",
      prepSteps: [
        "Unscrew the cap and pour leftover water, juice, or soda down the drain; recycling must be empty, clean, and dry.",
        "Never pour chemicals, motor oil, or pesticides down the drain; follow Seattle household hazardous waste guidance instead.",
        "Once completely empty, replace the cap and place the bottle loose in the Seattle recycling cart."
      ],
      dropOffNote: "Recyclable curbside only after all liquid is emptied."
    },
    portland: {
      stream: "SPLIT_DISPOSAL",
      badgeLabel: "Drain All Liquid Before Blue Cart",
      prepSteps: [
        "Empty leftover food or drink liquid; items must be empty and dry before going into the blue cart.",
        "Never pour chemicals, motor oil, or pesticides down the drain; take them to a hazardous waste facility (call (503) 234-3000).",
        "Place the emptied bottle loose in the blue roll cart."
      ],
      dropOffNote: "Recyclable in the blue cart only after emptying liquid."
    },
    divergenceSummary: "Both cities reject bottles containing liquid because excess weight defeats optical air-jet ejectors and wets paper bales."
  }
};

/**
 * Computes the standard GS1 Modulo-10 check digit for a numeric payload string
 * (11 digits for UPC-A, 12 digits for EAN-13, 7 digits for EAN-8).
 */
export function computeUpcCheckDigit(payloadDigits) {
  const cleaned = String(payloadDigits ?? "").trim();
  if (cleaned.length === 0 || !/^\d+$/.test(cleaned)) {
    return null;
  }
  if (cleaned.length !== 7 && cleaned.length !== 11 && cleaned.length !== 12 && cleaned.length !== 13) {
    return null;
  }
  let weightedSum = 0;
  for (let i = 0; i < cleaned.length; i += 1) {
    const digitFromRight = Number(cleaned[cleaned.length - 1 - i]);
    const weight = i % 2 === 0 ? 3 : 1;
    weightedSum += digitFromRight * weight;
  }
  return (10 - (weightedSum % 10)) % 10;
}

/**
 * Normalizes and validates a UPC-A (12-digit), EAN-13 (13-digit), or EAN-8 (8-digit) barcode.
 */
export function validateBarcodeCheckDigit(rawBarcode) {
  const rawStr = String(rawBarcode ?? "").trim();
  const digitsOnly = rawStr.replace(/[\s-]/g, "");

  if (digitsOnly.length === 0) {
    return {
      valid: false,
      normalized: "",
      ean13: "",
      format: "EMPTY",
      expectedCheckDigit: null,
      actualCheckDigit: null,
      reason: "Barcode input is empty.",
      reasonCode: "empty",
      reasonParams: {}
    };
  }

  if (!/^\d+$/.test(digitsOnly)) {
    return {
      valid: false,
      normalized: digitsOnly,
      ean13: "",
      format: "NON_NUMERIC",
      expectedCheckDigit: null,
      actualCheckDigit: null,
      reason: "Barcode must contain only digits (0-9), spaces, or hyphens.",
      reasonCode: "non_numeric",
      reasonParams: {}
    };
  }

  if (digitsOnly.length !== 8 && digitsOnly.length !== 12 && digitsOnly.length !== 13) {
    return {
      valid: false,
      normalized: digitsOnly,
      ean13: "",
      format: "INVALID_LENGTH",
      expectedCheckDigit: null,
      actualCheckDigit: null,
      reason: `Expected 8 (EAN-8), 12 (UPC-A), or 13 (EAN-13) digits, received ${digitsOnly.length}.`,
      reasonCode: "invalid_length",
      reasonParams: { count: digitsOnly.length }
    };
  }

  const payload = digitsOnly.slice(0, digitsOnly.length - 1);
  const actualCheckDigit = Number(digitsOnly[digitsOnly.length - 1]);
  const expectedCheckDigit = computeUpcCheckDigit(payload);
  const isCheckValid = actualCheckDigit === expectedCheckDigit;

  const format =
    digitsOnly.length === 12
      ? "UPC-A"
      : digitsOnly.length === 13
        ? "EAN-13"
        : "EAN-8";

  const normalizedUpc12 =
    digitsOnly.length === 13 && digitsOnly.startsWith("0")
      ? digitsOnly.slice(1)
      : digitsOnly;

  const ean13 =
    digitsOnly.length === 12
      ? `0${digitsOnly}`
      : digitsOnly.length === 13
        ? digitsOnly
        : "";

  return {
    valid: isCheckValid,
    normalized: normalizedUpc12,
    ean13,
    format,
    expectedCheckDigit,
    actualCheckDigit,
    reason: isCheckValid
      ? `Valid ${format} barcode (GS1 Modulo-10 check digit ${actualCheckDigit} verified).`
      : `Invalid ${format} check digit: expected ${expectedCheckDigit}, found ${actualCheckDigit}.`,
    reasonCode: isCheckValid ? "valid" : "bad_check_digit",
    reasonParams: isCheckValid
      ? { format, actual: actualCheckDigit }
      : { format, expected: expectedCheckDigit, actual: actualCheckDigit }
  };
}

/**
 * 28-item demo catalog of common grocery product types. Every code passes the
 * GS1 Modulo-10 check digit; the product-to-code pairings are illustrative and
 * were not scanned from store shelves.
 */
export const VERIFIED_BARCODE_CATALOG = [
  {
    upc: "041220576463",
    brand: "Crystal Geyser",
    productName: "Crystal Geyser Alpine Spring Water Bottle (16.9 fl oz)",
    materialId: "resin-1-pet",
    resinCode: 1,
    packagingSummary: "Clear #1 PET bottle with #2 HDPE screw cap"
  },
  {
    upc: "012000001598",
    brand: "PepsiCo / Aquafina",
    productName: "Aquafina Purified Drinking Water Bottle (20 fl oz)",
    materialId: "resin-1-pet",
    resinCode: 1,
    packagingSummary: "Clear #1 PET beverage bottle"
  },
  {
    upc: "049000028904",
    brand: "Coca-Cola",
    productName: "Coca-Cola Classic 12-Pack Aluminum Cans (12 fl oz)",
    materialId: "aluminum-steel-can",
    resinCode: null,
    packagingSummary: "Aluminum beverage cans inside paperboard fridge pack"
  },
  {
    upc: "049000006346",
    brand: "Coca-Cola",
    productName: "Coca-Cola Classic Single Aluminum Can (12 fl oz)",
    materialId: "aluminum-steel-can",
    resinCode: null,
    packagingSummary: "Recyclable aluminum beverage can"
  },
  {
    upc: "078000082166",
    brand: "PepsiCo",
    productName: "Pepsi Cola 2-Liter Plastic Bottle",
    materialId: "resin-1-pet",
    resinCode: 1,
    packagingSummary: "Clear #1 PET 2-liter bottle"
  },
  {
    upc: "072554000027",
    brand: "Deer Park",
    productName: "Deer Park Natural Spring Water (1 Gallon Jug)",
    materialId: "resin-2-hdpe",
    resinCode: 2,
    packagingSummary: "Natural translucent #2 HDPE gallon jug"
  },
  {
    upc: "041220948321",
    brand: "Darigold",
    productName: "Darigold Grade A Whole Milk (1 Gallon Jug)",
    materialId: "resin-2-hdpe",
    resinCode: 2,
    packagingSummary: "Rigid #2 HDPE milk jug with snap/screw cap"
  },
  {
    upc: "037000973072",
    brand: "Tide (Procter & Gamble)",
    productName: "Tide Original Liquid Laundry Detergent Bottle (92 fl oz)",
    materialId: "resin-2-hdpe",
    resinCode: 2,
    packagingSummary: "Colored #2 HDPE bottle with #5 PP dosing cup"
  },
  {
    upc: "044600015996",
    brand: "Clorox",
    productName: "Clorox Disinfecting Bleach Jug (81 fl oz)",
    materialId: "resin-2-hdpe",
    resinCode: 2,
    packagingSummary: "Opaque white #2 HDPE jug"
  },
  {
    upc: "021131500269",
    brand: "San Pellegrino",
    productName: "San Pellegrino Sparkling Water Glass Bottle (12 fl oz)",
    materialId: "glass-jar-bottle",
    resinCode: null,
    packagingSummary: "Clear flint glass beverage bottle with metal pry-off crown cap"
  },
  {
    upc: "041220794386",
    brand: "Trader Joe's",
    productName: "Trader Joe's Salsa Verde Glass Jar (16 oz)",
    materialId: "glass-jar-bottle",
    resinCode: null,
    packagingSummary: "Clear glass food jar with plastisol-lined steel twist lid"
  },
  {
    upc: "051000012517",
    brand: "Campbell's",
    productName: "Campbell's Condensed Tomato Soup Steel Can (10.75 oz)",
    materialId: "aluminum-steel-can",
    resinCode: null,
    packagingSummary: "Tin-coated steel food can"
  },
  {
    upc: "041220192847",
    brand: "Bush Brothers",
    productName: "Bush's Vegetarian Baked Beans Steel Can (15 oz)",
    materialId: "aluminum-steel-can",
    resinCode: null,
    packagingSummary: "Recyclable steel food can"
  },
  {
    upc: "818290012630",
    brand: "Chobani",
    productName: "Chobani Non-Fat Greek Yogurt Single-Serve Cup (5.3 oz)",
    materialId: "resin-5-pp",
    resinCode: 5,
    packagingSummary: "Rigid #5 Polypropylene cup with peel-off foil lid"
  },
  {
    upc: "041220831043",
    brand: "Darigold",
    productName: "Darigold Sour Cream Tub (16 oz)",
    materialId: "resin-5-pp",
    resinCode: 5,
    packagingSummary: "Rigid #5 PP dairy tub and lid"
  },
  {
    upc: "071892102059",
    brand: "Heinz",
    productName: "Heinz Tomato Ketchup Squeeze Bottle (20 oz)",
    materialId: "resin-5-pp",
    resinCode: 5,
    packagingSummary: "Multi-layer #5 PP squeeze condiment bottle"
  },
  {
    upc: "071892300110",
    brand: "Tillamook",
    productName: "Tillamook Vanilla Bean Ice Cream Half-Gallon Tub",
    materialId: "resin-7-other",
    resinCode: 7,
    packagingSummary: "Polyethylene-coated wet-strength paperboard ice cream carton (not recyclable)"
  },
  {
    upc: "073287001060",
    brand: "Dart Container",
    productName: "Dart Insulated Foam Beverage Cups (#6 Polystyrene)",
    materialId: "resin-6-ps-foam",
    resinCode: 6,
    packagingSummary: "Expanded #6 Polystyrene (Styrofoam) cups"
  },
  {
    upc: "041220400126",
    brand: "Safeway",
    productName: "Safeway Plastic Grocery & Storage Bags",
    materialId: "resin-4-ldpe-film",
    resinCode: 4,
    packagingSummary: "Flexible #4 LDPE film bags (MRF shaft tangler)"
  },
  {
    upc: "013700021107",
    brand: "Hefty",
    productName: "Hefty Ultra Strong Drawstring Trash Bags",
    materialId: "resin-4-ldpe-film",
    resinCode: 4,
    packagingSummary: "#4 LDPE plastic film bags"
  },
  {
    upc: "010900001120",
    brand: "Reynolds Wrap",
    productName: "Reynolds Wrap Heavy Duty Aluminum Foil (75 sq ft)",
    materialId: "soiled-foil-tray",
    resinCode: null,
    packagingSummary: "Aluminum foil roll (paperboard box recyclable; foil must be clean & balled)"
  },
  {
    upc: "041333415017",
    brand: "Duracell",
    productName: "Duracell Coppertop AA / Lithium Household Battery Pack",
    materialId: "lithium-household-battery",
    resinCode: null,
    packagingSummary: "Household cells requiring HHW drop-off"
  },
  {
    upc: "039800084118",
    brand: "Energizer",
    productName: "Energizer Ultimate Lithium AA Batteries (4-Pack)",
    materialId: "lithium-household-battery",
    resinCode: null,
    packagingSummary: "Lithium primary cells (critical MRF compaction fire hazard)"
  },
  {
    upc: "072140001056",
    brand: "DiGiorno / Delivery Pizza",
    productName: "Corrugated Pizza Box (Top Clean, Bottom Grease-Stained)",
    materialId: "greasy-pizza-box",
    resinCode: null,
    packagingSummary: "Corrugated cardboard pizza box requiring city-specific disposal"
  },
  {
    upc: "041220660018",
    brand: "Amazon",
    productName: "Corrugated Kraft Shipping Box (Clean & Flattened)",
    materialId: "clean-cardboard-paper",
    resinCode: null,
    packagingSummary: "100% recyclable corrugated cardboard box"
  },
  {
    upc: "028400589864",
    brand: "Kettle Brand",
    productName: "Kettle Brand Potato Chip Metallized Multi-Layer Bag",
    materialId: "resin-7-other",
    resinCode: 7,
    packagingSummary: "#7 Metallized BOPP multi-layer snack pouch (trash only)"
  },
  {
    upc: "075925301129",
    brand: "Capri Sun",
    productName: "Foil-Lined Multi-Layer Juice Drink Pouch",
    materialId: "resin-7-other",
    resinCode: 7,
    packagingSummary: "#7 Aluminum/plastic laminate pouch (trash only)"
  },
  {
    upc: "041220311088",
    brand: "BioBag",
    productName: "BioBag Compostable Yard Trimmings & Leaf Bags (5-Pack)",
    materialId: "yard-trimmings-brush",
    resinCode: null,
    packagingSummary: "Compostable yard waste bag for municipal organics collection"
  }
];

/**
 * Looks up a product by UPC-A or EAN-13 barcode in VERIFIED_BARCODE_CATALOG.
 */
export function lookupProductByBarcode(rawBarcode) {
  const check = validateBarcodeCheckDigit(rawBarcode);
  if (!check.valid) {
    return {
      found: false,
      validation: check,
      product: null
    };
  }
  const match = VERIFIED_BARCODE_CATALOG.find(
    (item) => item.upc === check.normalized || `0${item.upc}` === check.ean13
  );
  return {
    found: Boolean(match),
    validation: check,
    product: match || null
  };
}

/**
 * Grease-soaked cardboard or paper that is not a pizza box. Both city snapshots
 * state a food-soiled paper rule (curbsideCartRules.greasyPizzaBoxRule); this
 * profile routes other soiled fiber the way each city routes food-soiled paper,
 * which is an inference and is labeled as one in the benchmark. It is derived
 * from the pizza box category so the two can never drift apart, and it is not a
 * selectable category of its own.
 */
const SOILED_FIBER_PROFILE = Object.freeze({
  ...MATERIAL_CATEGORIES["greasy-pizza-box"],
  id: "soiled-cardboard-paper",
  title: "Grease-Soaked Cardboard or Paper",
  seattle: {
    ...MATERIAL_CATEGORIES["greasy-pizza-box"].seattle,
    stream: "ORGANICS_CART",
    badgeLabel: "Food & Yard Waste Cart (Compost)",
    prepSteps: [
      "Scrape off food residue.",
      "Food-soiled paper such as napkins, paper towels, and greasy wrappers goes in the food & yard waste (compost) cart.",
      "Tear away any clean, dry cardboard or paper and flatten it for the recycling cart."
    ]
  },
  portland: {
    ...MATERIAL_CATEGORIES["greasy-pizza-box"].portland,
    stream: "ORGANICS_CART",
    badgeLabel: "Green Compost Bin",
    prepSteps: [
      "Food-soiled napkins and paper towels go in the green compost bin; they are never allowed in the blue cart.",
      "Tear away any clean, dry cardboard or paper for the blue recycling cart.",
      "No waxed paper, parchment paper, or facial tissue in the compost bin."
    ]
  },
  divergenceSummary: "Both cities compost food-soiled paper in their organics cart: Seattle routes it to the food & yard waste cart, Portland to the green compost bin. Neither allows it in the recycling cart."
});

export { SOILED_FIBER_PROFILE };

/**
 * Maps a numeric Contamination Risk Score (0-100) to a severity tier.
 */
export function getContaminationTier(score) {
  const numeric = Number(score);
  if (numeric >= 85) {
    return "CRITICAL";
  }
  if (numeric >= 55) {
    return "HIGH";
  }
  if (numeric >= 25) {
    return "MODERATE";
  }
  return "LOW";
}

/**
 * Resolves a query ({ barcode, materialId, resinCode, condition }) into a canonical material category
 * and optional condition modifier ("clean", "greasy", "liquid-full", "broken").
 */
export function resolveMaterialProfile(query = {}) {
  if (query == null) query = {};
  let barcodeResult = null;
  let resolvedProduct = null;
  let materialId = query.materialId || null;
  let liquidSourceResinCode = null;

  if (query.barcode) {
    barcodeResult = lookupProductByBarcode(query.barcode);
    if (barcodeResult.found && barcodeResult.product) {
      resolvedProduct = barcodeResult.product;
      if (!materialId) {
        materialId = resolvedProduct.materialId;
      }
    }
  }

  if (!materialId && query.resinCode !== undefined && query.resinCode !== null && query.resinCode !== "") {
    const rCode = Number(query.resinCode);
    if (Object.hasOwn(RESIN_CODE_METADATA, rCode)) {
      materialId = RESIN_CODE_METADATA[rCode].defaultMaterialId;
    }
  }

  if (query.condition === "liquid-full") {
    let sourceResinCode = null;
    if (materialId === "resin-1-pet" || materialId === "resin-2-hdpe") {
      sourceResinCode = MATERIAL_CATEGORIES[materialId].resinCode;
    } else if (materialId === "liquid-full-bottle" && (Number(query.resinCode) === 1 || Number(query.resinCode) === 2)) {
      sourceResinCode = Number(query.resinCode);
    }
    if (sourceResinCode !== null) {
      liquidSourceResinCode = sourceResinCode;
      materialId = "liquid-full-bottle";
    }
  } else if (query.condition === "broken" && materialId === "glass-jar-bottle") {
    materialId = "broken-glass-ceramic";
  }

  if (query.condition === "greasy" && materialId === "clean-cardboard-paper") {
    return { category: SOILED_FIBER_PROFILE, barcodeResult, resolvedProduct };
  }

  const baseCategory = Object.hasOwn(MATERIAL_CATEGORIES, materialId)
    ? MATERIAL_CATEGORIES[materialId]
    : MATERIAL_CATEGORIES["resin-1-pet"];
  const category = liquidSourceResinCode !== null
    ? { ...baseCategory, resinCode: liquidSourceResinCode }
    : baseCategory;
  return {
    category,
    barcodeResult,
    resolvedProduct
  };
}

const RULE_SNAPSHOT_SOURCE = "data/municipal-rules-2026.json";

const RULE_FIELD_LABELS = {
  acceptedResins: "accepted resin codes",
  conditionalResins: "conditional resin codes",
  rejectedResins: "rejected resin codes",
  acceptsCleanGlassCurbside: "clean glass acceptance",
  glassNote: "glass rule",
  plasticBagsAllowedInCart: "plastic bags in cart",
  bagNote: "plastic bag and film rule",
  greasyPizzaBoxRule: "greasy pizza box rule",
  greenWasteProgram: "yard waste program",
  "dropOffCenter.accepts": "drop-off accepted items"
};

const DROP_OFF_ACCEPTS_MATCH = {
  "lithium-household-battery": /batter/i,
  "electronics-ewaste": /electronic|e-waste/i,
  "resin-6-ps-foam": /polystyrene|foam|rigid plastic/i
};

function resinCodeList(list) {
  return list.map((code) => `#${code}`).join(", ");
}

/**
 * Builds the municipal rule trace for an evaluation. Each citation names the
 * exact field in the bundled rules snapshot (ruleId is the JSON path), quotes
 * the rule text, and marks how it was applied:
 *   verbatim       - quoted snapshot rule text in the city's own words
 *   interpretation - a snapshot field value applied to this item
 *   inference      - no direct snapshot field; engine material-class routing
 */
export function buildRuleCitations(cityId, category) {
  const snap = MUNICIPAL_RULES_SNAPSHOT.jurisdictions[cityId];
  if (!snap || !category) {
    return [];
  }
  const rules = snap.curbsideCartRules || {};
  const citations = [];
  const cite = (path, quote, kind) => {
    citations.push({
      ruleId: `jurisdictions.${cityId}.${path}`,
      label: `${snap.name} ${RULE_FIELD_LABELS[path] || RULE_FIELD_LABELS[path.split(".").pop()] || "curbside rules"}`,
      quote,
      kind,
      source: RULE_SNAPSHOT_SOURCE
    });
  };

  const resin = Number.isInteger(category.resinCode) ? category.resinCode : null;
  if (resin !== null) {
    if (Array.isArray(rules.acceptedResins) && rules.acceptedResins.includes(resin)) {
      cite("curbsideCartRules.acceptedResins", `acceptedResins = [${resinCodeList(rules.acceptedResins)}]. #${resin} is in this list.`, "interpretation");
    } else if (Array.isArray(rules.rejectedResins) && rules.rejectedResins.includes(resin)) {
      cite("curbsideCartRules.rejectedResins", `rejectedResins = [${resinCodeList(rules.rejectedResins)}]. #${resin} is in this list.`, "interpretation");
    } else if (Array.isArray(rules.conditionalResins) && rules.conditionalResins.includes(resin)) {
      cite("curbsideCartRules.conditionalResins", `conditionalResins = [${resinCodeList(rules.conditionalResins)}]. #${resin} is not unconditionally cart-eligible, so it is not routed to the cart.`, "interpretation");
    }
  }

  const id = category.id;
  if (id === "resin-4-ldpe-film") {
    cite("curbsideCartRules.plasticBagsAllowedInCart", `plasticBagsAllowedInCart = ${rules.plasticBagsAllowedInCart}.`, "interpretation");
    if (rules.bagNote) {
      cite("curbsideCartRules.bagNote", rules.bagNote, "verbatim");
    }
  }
  if (id === "glass-jar-bottle") {
    cite("curbsideCartRules.acceptsCleanGlassCurbside", `acceptsCleanGlassCurbside = ${rules.acceptsCleanGlassCurbside}.`, "interpretation");
    if (rules.glassNote) {
      cite("curbsideCartRules.glassNote", rules.glassNote, "verbatim");
    }
  }
  if (id === "broken-glass-ceramic" && rules.glassNote) {
    const explicit = /broken|ceramic|prohibit|not accepted/i.test(rules.glassNote);
    cite("curbsideCartRules.glassNote", explicit ? rules.glassNote : `${rules.glassNote} A broken or ceramic item falls outside that clean-glass acceptance.`, explicit ? "verbatim" : "interpretation");
  }
  if (id === "greasy-pizza-box" && rules.greasyPizzaBoxRule) {
    cite("curbsideCartRules.greasyPizzaBoxRule", rules.greasyPizzaBoxRule, "verbatim");
  }
  if (id === "soiled-cardboard-paper" && rules.greasyPizzaBoxRule) {
    cite("curbsideCartRules.greasyPizzaBoxRule", `${rules.greasyPizzaBoxRule} Applied by analogy to non-pizza soiled fiber.`, "interpretation");
  }
  if (id === "yard-trimmings-brush" && rules.greenWasteProgram) {
    cite("curbsideCartRules.greenWasteProgram", rules.greenWasteProgram, "verbatim");
  }

  const matcher = DROP_OFF_ACCEPTS_MATCH[id];
  const accepts = snap.dropOffCenter && Array.isArray(snap.dropOffCenter.accepts) ? snap.dropOffCenter.accepts : [];
  const acceptedEntry = matcher ? accepts.find((entry) => matcher.test(entry)) : null;
  if (acceptedEntry) {
    cite("dropOffCenter.accepts", `${snap.dropOffCenter.name}: "${acceptedEntry}"`, "verbatim");
  }

  if (id === "liquid-full-bottle") {
    cite(
      "curbsideCartRules",
      "No snapshot field names a still-full container. The resin itself is cart-eligible; the liquid fill fails sorting physics (optical air-jets cannot eject heavy bottles), so it must be emptied first.",
      "inference"
    );
  }

  if (citations.length === 0) {
    cite(
      "curbsideCartRules",
      "The bundled snapshot does not name this item; the stream follows general program acceptance for its material class.",
      "inference"
    );
  }
  return citations;
}

/**
 * Evaluates disposal instructions, MRF failure mechanics, and contamination risk
 * for a given item in either "seattle-wa" or "portland-or".
 */
export function evaluateItemDisposal(query = {}) {
  if (query == null) query = {};
  const cityId = query.city === "portland-or" ? "portland-or" : "seattle-wa";
  const cityMeta = SUPPORTED_CITIES[cityId];
  const { category, barcodeResult, resolvedProduct } = resolveMaterialProfile(query);

  const cityRule = cityId === "portland-or" ? category.portland : category.seattle;

  let riskScore = category.baseRiskScore;
  // Profiles whose rule already accounts for grease never take the penalty twice.
  if (query.condition === "greasy" && category.id !== "greasy-pizza-box" && category.id !== SOILED_FIBER_PROFILE.id) {
    riskScore = Math.min(100, riskScore + 35);
  }

  const tier = getContaminationTier(riskScore);
  const itemTitle = resolvedProduct
    ? `${resolvedProduct.productName} (${resolvedProduct.brand})`
    : category.title;

  return {
    city: cityId,
    cityName: cityMeta.name,
    shortCityName: cityMeta.shortName,
    operator: cityMeta.operator,
    officialSourceUrl: cityMeta.sourceUrl,
    itemTitle,
    materialId: category.id,
    resinCode: category.resinCode,
    resinInfo: Object.hasOwn(RESIN_CODE_METADATA, category.resinCode) ? RESIN_CODE_METADATA[category.resinCode] : null,
    stream: cityRule.stream,
    badgeLabel: cityRule.badgeLabel,
    contaminationRiskScore: riskScore,
    contaminationTier: tier,
    mrfFailureMode: category.mrfFailureMode,
    prepSteps: [...cityRule.prepSteps],
    dropOffNote: cityRule.dropOffNote,
    dropOffFacility: {
      name: cityMeta.dropOffName,
      address: cityMeta.dropOffAddress,
      hours: cityMeta.dropOffHours,
      retailBagDropOff: cityMeta.retailBagDropOff
    },
    cityDivergenceNote: category.divergenceSummary,
    ruleCitations: buildRuleCitations(cityId, category),
    barcodeValidation: barcodeResult ? barcodeResult.validation : null,
    matchedProduct: resolvedProduct
  };
}

/**
 * Compares disposal rules for an item side-by-side between Seattle, WA and Portland, OR.
 */
export function compareJurisdictions(query = {}) {
  const seattle = evaluateItemDisposal({ ...query, city: "seattle-wa" });
  const portland = evaluateItemDisposal({ ...query, city: "portland-or" });
  const sameStream = seattle.stream === portland.stream;
  const riskDelta = Math.abs(seattle.contaminationRiskScore - portland.contaminationRiskScore);

  return {
    itemTitle: seattle.itemTitle,
    materialId: seattle.materialId,
    sameStream,
    riskDelta,
    divergenceSummary: seattle.cityDivergenceNote,
    seattle,
    portland
  };
}

/**
 * Evaluates a multi-item household recycling batch and computes aggregate MRF load risk.
 */
export function scoreCartBatch(items = [], city = "seattle-wa") {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      city,
      itemCount: 0,
      averageRiskScore: 0,
      maxRiskScore: 0,
      loadStatus: "EMPTY_BATCH",
      criticalHazards: [],
      evaluations: []
    };
  }

  const evaluations = items.map((item) => evaluateItemDisposal({ ...item, city }));
  const totalRisk = evaluations.reduce((acc, ev) => acc + ev.contaminationRiskScore, 0);
  const maxRiskScore = evaluations.reduce(
    (max, ev) => (ev.contaminationRiskScore > max ? ev.contaminationRiskScore : max),
    0
  );
  const averageRiskScore = Math.round(totalRisk / evaluations.length);

  const criticalHazards = evaluations
    .filter((ev) => ev.contaminationTier === "CRITICAL" || ev.stream === "SPECIAL_DROPOFF" || ev.stream === "TRASH_CART")
    .map((ev) => ({
      itemTitle: ev.itemTitle,
      stream: ev.stream,
      badgeLabel: ev.badgeLabel,
      riskScore: ev.contaminationRiskScore
    }));

  const loadStatus =
    maxRiskScore >= 85
      ? "REJECTED_CONTAMINATED_LOAD"
      : maxRiskScore >= 55
        ? "NEEDS_SORTING_FIXES"
        : "CLEAN_CURBSIDE_LOAD";

  return {
    city,
    itemCount: evaluations.length,
    averageRiskScore,
    maxRiskScore,
    loadStatus,
    criticalHazards,
    evaluations
  };
}
