/**
 * ES module mirror of data/municipal-rules-2026.json so rule citations can be
 * quoted live without a fetch (file:// and GitHub Pages safe). Canonical source
 * is the .json file; tests/snapshot-parity pins this export deep-equal to it.
 */
export const MUNICIPAL_RULES_SNAPSHOT = {
  "schemaVersion": "2026.12",
  "lastVerifiedDate": "2026-12-28",
  "jurisdictions": {
    "seattle-wa": {
      "id": "seattle-wa",
      "name": "City of Seattle, WA",
      "county": "King County",
      "provider": "Seattle Public Utilities (SPU)",
      "officialSourceUrl": "https://www.seattle.gov/utilities/your-services/collection-and-disposal/recycling",
      "dropOffCenter": {
        "name": "South Household Hazardous Waste Facility (King County HHW program)",
        "location": "8100 2nd Ave S, Seattle, WA 98108",
        "phone": "(206) 296-4692 / (206) 684-3000",
        "accepts": [
          "Household batteries and fluorescent bulbs (special item collection or HHW facility drop-off)",
          "Electronics and small appliances (special item collection)",
          "Household hazardous waste: paint, chemicals, motor oil, and propane canisters (HHW facilities, free for King County residents)",
          "Scrap metal, tires, and appliances at the North and South Transfer Stations"
        ]
      },
      "curbsideCartRules": {
        "acceptedResins": [
          1,
          2,
          5
        ],
        "conditionalResins": [
          3,
          7
        ],
        "rejectedResins": [
          4,
          6
        ],
        "acceptsCleanGlassCurbside": true,
        "glassNote": "Clean glass bottles and jars (any color, labels OK) are accepted loose in the Seattle recycling cart. Drink glasses, window glass, mirrors, and ceramics are not accepted.",
        "plasticBagsAllowedInCart": false,
        "bagNote": "Plastic bags, wraps, and wrappers go in the garbage, never in the recycling cart. Clean dry film may optionally be returned to Safeway, Fred Meyer, or QFC front-of-store drop-off bins.",
        "greasyPizzaBoxRule": "Food-soiled paper, including greasy pizza boxes, napkins, and paper towels, goes in the food & yard waste (compost) cart; it has been banned from the garbage since 2015. Clean dry cardboard goes in the recycling cart.",
        "greenWasteProgram": "Food & yard waste service is required for every Seattle household. Yard trimmings, leaves, branches, and plants go in the food & yard waste cart; extra yard waste can be set out with advance notice."
      }
    },
    "portland-or": {
      "id": "portland-or",
      "name": "City of Portland, OR",
      "county": "Multnomah County",
      "provider": "City of Portland Bureau of Planning and Sustainability (BPS)",
      "officialSourceUrl": "https://www.portland.gov/bps/garbage-recycling/recycling",
      "dropOffCenter": {
        "name": "Metro Central Transfer Station and Household Hazardous Waste Facility",
        "location": "6161 NW 61st Ave, Portland, OR 97210",
        "phone": "(503) 234-3000 (Metro Recycling Information)",
        "accepts": [
          "Household hazardous waste: paint, chemicals, and motor oil (free for households up to 35 gallons)",
          "Batteries and fluorescent light bulbs at the HHW facility",
          "Electronics: computers, monitors, and TVs (drop-off)",
          "Plastic bags, film, lids, buckets, shredded paper, and foil at free RecycleOn Centers"
        ]
      },
      "curbsideCartRules": {
        "acceptedResins": [
          1,
          2,
          5
        ],
        "conditionalResins": [
          3,
          7
        ],
        "rejectedResins": [
          4,
          6
        ],
        "acceptsCleanGlassCurbside": false,
        "glassNote": "Glass is banned from the blue roll cart. All glass bottles and jars (any color, labels OK) go in the separate yellow glass-only bin collected at the curb, or to a drop-off depot. Drinking glasses, ceramics, window glass, and mirrors are not accepted.",
        "plasticBagsAllowedInCart": false,
        "bagNote": "Plastic bags and stretchy film are never allowed in the blue cart. Return clean film to grocery store drop-off bins or a free RecycleOn Center; soiled film goes in the garbage.",
        "greasyPizzaBoxRule": "Empty pizza delivery boxes with small amounts of grease and no food residue go in the blue recycling cart; food-soiled boxes go in the green compost bin; frozen pizza boxes go in the garbage.",
        "greenWasteProgram": "Homes (up to 4 units) put yard waste and food scraps together in the green compost bin. Branches must be under 4 inches thick and 36 inches long; no stumps, dirt, rocks, or treated wood."
      }
    }
  }
};
