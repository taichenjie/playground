/*
 * The Guess the Object library: about a thousand things in 36 categories.
 *
 * Each category lists everyday objects (Easy) and odd ones (Hard). An entry
 * is "name|another name|another@Wikipedia title": the first name is the
 * answer shown, the others are also accepted (synonyms, US/UK words), and
 * the Wikipedia title (when the name alone would land on the wrong page)
 * is where the photo builder starts looking for photos.
 *
 * Objects are things, not facts, so there is nothing to fact-check beyond
 * the names; the photo builder reports any title it can't find.
 *
 * Pure data: imported by the browser-free library, the server and scripts.
 */

import type { CategoryId } from "./categories.ts";

export type Tier = "everyday" | "odd";

export type GuessObject = {
  /** "whisk": stable, used in the database. */
  id: string;
  name: string;
  aliases: string[];
  /** Every category it's listed in (a teapot is in Kitchen, Bar & coffee and Asian household). */
  categories: CategoryId[];
  /** Everyday or odd: its first listing decides. */
  tier: Tier;
  /** English Wikipedia title the photo builder starts from. */
  wiki: string;
};

const RAW: Record<CategoryId, [everyday: string, odd: string]> = {
  kitchen: [
    `whisk|egg whisk|egg beater@Whisk; colander|strainer@Colander; ladle|soup ladle@Ladle (spoon); spatula|turner|fish slice@Spatula; rolling pin; cheese grater|grater@Grater;
     frying pan|skillet|fry pan@Frying pan; saucepan|pot@Saucepan; kettle|tea kettle@Kettle; toaster; blender|liquidiser@Blender (appliance); microwave oven|microwave@Microwave oven;
     cutting board|chopping board@Cutting board; tongs|kitchen tongs@Tongs; can opener|tin opener@Can opener; measuring cup|measuring jug@Measuring cup;
     oven mitt|oven glove@Oven glove; wok; teapot; peeler|potato peeler|vegetable peeler@Peeler; corkscrew; mixing bowl@Bowl; baking tray|baking sheet|cookie sheet@Sheet pan;
     chef's knife|kitchen knife|cook's knife@Chef's knife; pressure cooker; rice cooker; food processor; muffin tin|muffin pan@Muffin tin`,
    `mandoline|mandoline slicer@Mandoline; mezzaluna; garlic press; nutcracker; mortar and pestle|pestle and mortar@Mortar and pestle; salad spinner;
     egg slicer; zester|microplane@Zester; pastry blender|pastry cutter@Pastry blender; poultry shears|kitchen shears@Poultry shears; bundt pan|bundt tin@Bundt cake;
     potato masher|masher@Potato masher; cherry pitter|olive pitter@Cherry pitter; meat tenderiser|meat mallet|meat tenderizer@Meat tenderizer;
     baster|turkey baster@Baster; sieve|tamis|drum sieve@Sieve; chinois|conical strainer@Chinois; dutch oven|casserole dish@Dutch oven; tagine;
     spider skimmer|spider|skimmer@Spider (utensil); bain-marie|double boiler@Bain-marie; chafing dish; gravy boat|sauce boat@Gravy boat; apple corer`,
  ],
  bathroom: [
    `toothbrush; toothpaste; hairbrush|brush@Hairbrush; comb; hair dryer|hairdryer|blow dryer@Hair dryer; razor|shaver@Razor; bathtub|bath|tub@Bathtub;
     shower head|showerhead@Shower; soap; sponge|bath sponge@Sponge (tool); towel|bath towel@Towel; nail clippers|nail clipper@Nail clipper; tweezers;
     lipstick; mascara; toilet paper|toilet roll|loo roll@Toilet paper; bathroom scale|scales|weighing scale@Bathroom scale; cotton buds|cotton swab|q-tip@Cotton swab;
     electric toothbrush; hair straightener|flat iron|straighteners@Hair iron; nail polish|nail varnish@Nail polish; bath mat; shampoo; perfume|fragrance@Perfume`,
    `loofah|luffa@Luffa; pumice stone|pumice; straight razor|cut-throat razor|cutthroat razor@Straight razor; shaving brush; strop|razor strop@Strop;
     eyelash curler; bidet; curling iron|curling tongs@Curling iron; barber chair|barber's chair@Barber chair; barber pole|barber's pole@Barber's pole;
     hot rollers|hair rollers|curlers@Hair roller; tongue scraper|tongue cleaner@Tongue cleaner; nail file|emery board@Nail file; cuticle pusher;
     bath bomb; neti pot; hair clipper|clippers@Hair clipper; powder puff; toilet brush`,
  ],
  home: [
    `sofa|couch|settee@Couch; armchair@Club chair; bed; pillow|cushion@Pillow; lamp|table lamp@Light fixture; bookcase|bookshelf@Bookcase; wardrobe|closet@Wardrobe; mirror;
     chair; table@Table (furniture); desk; curtain|curtains|drapes@Curtain; rug|carpet@Carpet; clock|wall clock@Clock; vase; candle; doormat|door mat@Mat;
     coat hanger|hanger|clothes hanger@Clothes hanger; ceiling fan; radiator; television|tv|telly@Television set; remote control|remote|clicker@Remote control;
     bunk bed; rocking chair; chest of drawers|dresser|drawers@Chest of drawers; doorbell; key|house key@Key (lock); padlock`,
    `ottoman|footstool|pouffe@Ottoman (furniture); chaise longue|chaise lounge|daybed@Chaise longue; hat stand|coat stand|coat rack@Coat rack;
     grandfather clock|longcase clock@Longcase clock; chandelier; candelabra|candelabrum@Candelabra; four-poster bed|four poster@Four-poster bed;
     hammock; futon; room divider|folding screen@Folding screen; door knocker; dumbwaiter; lazy susan@Lazy Susan; bed warmer|warming pan@Warming pan;
     hotel key card|keycard|key card@Keycard; luggage cart|bellhop cart|luggage trolley@Baggage cart;
     do not disturb sign|door hanger@Do not disturb sign; murphy bed|wall bed@Murphy bed; sconce|wall sconce@Sconce (light fixture); bean bag|beanbag|bean bag chair@Bean bag chair`,
  ],
  cleaning: [
    `broom|brush@Broom; mop; bucket|pail@Bucket; vacuum cleaner|vacuum|hoover@Vacuum cleaner; dustpan; washing machine|washer@Washing machine;
     clothes iron|iron@Clothes iron; ironing board; clothes peg|clothespin|peg@Clothespin; laundry basket|laundry hamper|hamper@Laundry basket;
     rubber gloves|washing up gloves|marigolds@Rubber glove; feather duster|duster@Feather duster; spray bottle; tumble dryer|clothes dryer|dryer@Clothes dryer;
     dish rack|dish drainer|drying rack@Dish drying cabinet; scrubbing brush|scrub brush@Brush; dishwasher; bin|trash can|garbage can|rubbish bin|dustbin@Waste container;
     washing line|clothesline@Clothes line; squeegee`,
    `washboard@Washboard (laundry); mangle|wringer@Mangle (machine); carpet beater|rug beater@Carpet beater; lint roller|lint brush@Lint remover; steam cleaner;
     clothes airer|clothes horse|drying rack@Clothes horse; chimney brush|sweep's brush@Chimney sweep; floor polisher|floor buffer@Floor buffer;
     wash tub|washtub@Washtub; sock darner|darning egg|darning mushroom@Darning; trouser press; carpet sweeper`,
  ],
  baby: [
    `pram|stroller|pushchair|buggy@Baby transport; cot|crib@Infant bed; baby bottle|feeding bottle@Baby bottle; dummy|pacifier|soother@Pacifier; nappy|diaper@Diaper;
     high chair|highchair@High chair; baby monitor; rattle|baby rattle@Rattle (percussion instrument); bib@Bib (garment); car seat|baby car seat@Child safety seat;
     baby walker; teddy bear|teddy@Teddy bear; mobile|crib mobile|cot mobile@Mobile (sculpture); changing table|changing mat@Changing table; bassinet|moses basket@Bassinet;
     baby carrier|sling@Baby carrier`,
    `breast pump; teether|teething ring@Teething ring; playpen|play pen|play yard@Playpen; baby gate|stair gate@Baby gate;
     sippy cup; bottle sterilizer|bottle steriliser@Sterilization (microbiology); swaddle|swaddling blanket@Swaddling; potty|potty chair@Potty chair;
     nasal aspirator|snot sucker@Nasal aspirator; jumperoo|baby jumper@Baby jumper; nursing pillow|feeding pillow`,
  ],
  pets: [
    ` leash|lead|dog lead@Leash; collar|dog collar@Dog collar; cat flap|pet door|dog flap@Pet door;
     litter box|litter tray|cat litter tray@Litter box; scratching post|cat tree@Scratching post; birdcage|bird cage@Birdcage; fish tank|aquarium@Aquarium;
     dog bed; kennel|dog house|doghouse@Doghouse; squeaky toy|dog toy@Squeaky toy; tennis ball; hamster wheel|exercise wheel@Hamster wheel; pet carrier|cat carrier@Pet carrier`,
    `muzzle|dog muzzle@Muzzle (mouth guard); flea comb; elizabethan collar|cone|e-collar|cone of shame@Elizabethan collar; dog whistle|silent whistle@Dog whistle;
     training clicker|clicker@Clicker training; harness|dog harness@Dog harness; aquarium heater; hutch|rabbit hutch@Rabbit hutch;
     terrarium|vivarium@Vivarium; feather wand|cat wand|cat teaser@Cat toy; pooper scooper`,
  ],
  gardening: [
    `watering can; lawn mower|lawnmower|mower@Lawn mower; rake@Rake (tool); garden hose|hose|hosepipe@Garden hose; spade; wheelbarrow; flower pot|plant pot|pot@Flowerpot;
     garden gnome|gnome@Garden gnome; trowel|garden trowel@Garden trowel; sprinkler@Irrigation sprinkler;
     greenhouse|glasshouse@Greenhouse; birdhouse|bird box|nest box@Nest box; secateurs|pruning shears|pruners@Pruning shears; compost bin|composter@Compost;
     bird bath|birdbath@Bird bath; leaf blower; hedge trimmer`,
    `dibber|dibble@Dibber; hoe@Hoe (tool); pitchfork|hay fork@Pitchfork; edger|lawn edger@Edger; scarifier|dethatcher@Dethatcher; cold frame; cloche|bell jar@Cloche (agriculture); rain barrel|water butt@Rain barrel; sundial; strimmer|weed eater|string trimmer|weed whacker@String trimmer; grafting knife;
     garden fork|digging fork@Garden fork; potting bench|potting table; trellis`,
  ],
  clothing: [
    `t-shirt|tee|tee shirt@T-shirt; jeans; sneakers|trainers|running shoes@Sneakers; hoodie|hooded sweatshirt@Hoodie; scarf; sunglasses|shades@Sunglasses;
     baseball cap|cap@Baseball cap; backpack|rucksack@Backpack; wristwatch|watch@Watch; belt@Belt (clothing); necktie|tie@Necktie; socks|sock@Sock;
     mittens|mitten@Mitten; gloves|glove@Glove; flip-flops|flip flops|thongs|jandals@Flip-flops; high heels|stilettos|heels@High-heeled shoe; handbag|purse@Handbag;
     wallet; umbrella|brolly@Umbrella; beanie|woolly hat|toque@Knit cap; raincoat|mac@Raincoat; boots|boot@Boot`,
    `cufflinks|cufflink@Cufflink; bow tie|bowtie@Bow tie; suspenders|braces@Suspenders; monocle; brooch; tie clip|tie bar|tie pin@Tie clip; pocket watch;
     beret; fedora; bowler hat|derby hat|bowler@Bowler hat; top hat; fascinator; clogs|clog@Clog; espadrilles|espadrille@Espadrille; spats|gaiters@Spats (footwear);
     corset; shoehorn|shoe horn@Shoehorn; boot jack|bootjack@Boot jack; tiara; cravat|ascot@Ascot tie; balaclava|ski mask@Balaclava (clothing); sock garter`,
  ],

  school: [
    `pencil; pen|ballpoint pen|biro@Ballpoint pen; eraser|rubber@Eraser; ruler; scissors; stapler; calculator; notebook|exercise book@Notebook;
     pencil sharpener|sharpener@Pencil sharpener; glue stick; highlighter|highlighter pen@Highlighter; paper clip|paperclip@Paper clip; sticky note|post-it|post-it note@Post-it Note;
     whiteboard; chalkboard|blackboard@Blackboard; globe; crayon|crayons@Crayon; pencil case; tape dispenser|sellotape dispenser@Tape dispenser; filing cabinet;
     school bus; desk lamp|reading lamp@Desk lamp; envelope; marker pen|felt-tip pen|marker@Marker pen`,
    `protractor; drawing compass|compasses|pair of compasses@Compass (drawing tool); hole punch|paper punch@Hole punch; staple remover|staple puller@Staple remover;
     binder clip|bulldog clip@Binder clip; letter opener|paper knife@Letter opener; rubber stamp|stamp@Rubber stamp;
     guillotine|paper cutter|paper trimmer@Paper cutter; rolodex@Rolodex; set square|triangle@Set square; slide rule; abacus; laminator; pushpin|drawing pin|thumbtack@Drawing pin;
     clipboard; fountain pen; inkwell|ink well@Inkwell; magnifying glass|magnifier@Magnifying glass; overhead projector`,
  ],
  tools: [
    `hammer; screwdriver; wrench|spanner@Wrench; pliers; saw|hand saw|handsaw@Hand saw; drill|power drill|electric drill@Drill; tape measure|measuring tape@Tape measure;
     spirit level|level|bubble level@Spirit level; toolbox|tool box@Toolbox; axe|ax@Axe; ladder; chainsaw; car jack|jack@Jack (device); jumper cables|jump leads|booster cables@Jump start (vehicle);
     tyre pump|bicycle pump|pump@Bicycle pump; utility knife|box cutter|stanley knife@Utility knife; flashlight|torch@Flashlight; allen key|hex key@Hex key`,
    `vice|vise|bench vice@Vise; c-clamp|g-clamp|clamp@C-clamp; hacksaw; chisel; file|metal file|rasp@File (tool); hand plane|plane|wood plane@Hand plane; crowbar|pry bar|wrecking bar@Crowbar (tool);
     socket wrench|ratchet@Socket wrench; torque wrench; pipe wrench|stillson@Pipe wrench; anvil; tyre iron|lug wrench|wheel brace@Lug wrench;
     feeler gauge; bolt cutters|bolt cutter@Bolt cutter; mallet|rubber mallet@Mallet; spokeshave; draw knife|drawknife@Drawknife; sledgehammer;
     angle grinder|grinder@Angle grinder; jigsaw|jig saw@Jigsaw (power tool); wood router@Router (woodworking); circular saw`,
  ],
  building: [
    `brick; cement mixer|concrete mixer@Concrete mixer; paint roller|roller@Paint roller; paintbrush|paint brush@Paintbrush; nail|nails@Nail (fastener); screw|screws@Screw;
     wheelbarrow|barrow@Wheelbarrow; scaffolding|scaffold@Scaffolding; hard hat|safety helmet|helmet@Hard hat; sandpaper|glass paper@Sandpaper; caulking gun|caulk gun@Caulking gun;
     paint can|paint tin@Paint; stepladder|step ladder@Ladder; workbench|work bench@Workbench; nail gun@Nail gun; cinder block|breeze block|concrete block@Concrete masonry unit`,
    `brick trowel|bricklayer's trowel|trowel@Trowel; plumb bob|plumb line|plumb@Plumb bob; chalk line|chalk reel@Chalk line;
     stud finder|stud detector@Stud finder; mitre box|miter box@Miter box; t-square|tee square@T-square; wall anchor|rawl plug|wall plug|dowel@Wall plug; rivet|pop rivet@Rivet; rebar|reinforcing bar@Rebar; spirit level|carpenter's level|level@Spirit level; sawhorse|trestle|saw horse@Sawhorse; jackhammer|pneumatic drill@Jackhammer;
     dumpster|skip@Dumpster; lintel; joist hanger`,
  ],
  electrical: [
    `light bulb|bulb|lightbulb@Incandescent light bulb; plug|electric plug@AC power plugs and sockets; extension cord|extension lead|power strip@Extension cord; light switch|switch@Light switch;
     battery|batteries@Battery (electricity); tap|faucet@Tap (valve); plunger|plumber's plunger@Plunger; sink|basin@Sink; toilet; fuse@Fuse (electrical); power socket|outlet|socket@AC power plugs and sockets;
     smoke alarm|smoke detector@Smoke detector; led|led bulb@LED lamp; fuse box|consumer unit|breaker box@Distribution board`,
    `multimeter|voltmeter@Multimeter; soldering iron; wire strippers|wire stripper@Wire stripper; pipe cutter; plumber's snake|drain snake|auger@Plumber's snake;
     crimping tool|crimper@Crimp (joining); junction box; circuit breaker|breaker@Circuit breaker; ball valve|valve@Ball valve; u-bend|p-trap|trap@Trap (plumbing);
     ballcock|float valve|ball cock@Ballcock; pipe bender; transformer; conduit|electrical conduit@Electrical conduit; insulating tape|electrical tape@Electrical tape;
     wire nut|twist-on wire connector|marrette@Twist-on wire connector; fluorescent tube|strip light@Fluorescent lamp; water meter`,
  ],
  medical: [
    `stethoscope; thermometer|clinical thermometer@Medical thermometer; bandage|plaster|band-aid@Adhesive bandage; syringe|needle@Syringe; crutches|crutch@Crutch;
     wheelchair; first aid kit|first-aid kit@First aid kit; face mask|surgical mask@Surgical mask; pill|tablet|pills@Tablet (pharmacy); inhaler|asthma inhaler|puffer@Inhaler;
     hospital bed; x-ray|x ray|radiograph@Radiography; walking stick|cane@Walking stick; ice pack|cold pack@Ice pack; blood pressure monitor|sphygmomanometer@Sphygmomanometer;
     eye chart|snellen chart@Snellen chart; stretcher; plaster cast|cast@Orthopedic cast`,
    `scalpel; forceps|tweezers@Forceps; otoscope|auriscope@Otoscope; tongue depressor|spatula@Tongue depressor; reflex hammer|knee hammer@Reflex hammer;
     defibrillator|aed@Defibrillation; pulse oximeter|oximeter@Pulse oximetry; iv drip|drip|iv bag@Intravenous therapy; neck brace|cervical collar@Cervical collar;
     tourniquet; splint@Splint (medicine); pill organiser|pill box|pill organizer@Pill organizer; bedpan; zimmer frame|walker|walking frame@Walker (mobility); speculum@Speculum (medical); nebuliser|nebulizer@Nebulizer;
     hearing aid; dental mirror|mouth mirror@Mouth mirror; lancet@Blood lancet; triangular bandage|sling|arm sling@Sling (medicine)`,
  ],
  safety: [
    `fire extinguisher|extinguisher@Fire extinguisher; traffic cone|cone|road cone@Traffic cone; hi-vis vest|high-visibility vest|safety vest|reflective vest@High-visibility clothing;
     life jacket|life vest|lifejacket@Personal flotation device; seat belt|seatbelt@Seat belt; fire alarm|fire alarm pull station@Manual fire alarm activation; safety goggles|goggles@Goggles;
     ear defenders|ear muffs|earmuffs@Earmuffs; fire hydrant|hydrant@Fire hydrant; emergency exit sign|exit sign@Exit sign; smoke alarm|smoke detector@Smoke detector;
     lifebuoy|life ring|life preserver|lifesaver@Lifebuoy; hazard triangle|warning triangle@Warning triangle; whistle; siren@Siren (alarm)`,
    `fire blanket; gas mask|respirator@Gas mask; hard hat|safety helmet@Hard hat; fire hose; flare|road flare|emergency flare@Flare; carbon monoxide detector|co detector@Carbon monoxide detector;
     escape ladder|fire escape ladder@Fire escape; eye wash station|eyewash@Eyewash; breathing apparatus|scba@Self-contained breathing apparatus; safety harness|fall arrest@Fall arrest; spill kit; emergency blanket|space blanket|foil blanket@Space blanket; crash barrier|guard rail|guardrail@Guard rail; fireman's axe|fire axe@Fire axe;
     sandbag|sand bag@Sandbag; jaws of life|hydraulic rescue tool@Hydraulic rescue tools`,
  ],
  money: [
    `coin|coins@Coin; banknote|bill|note|paper money@Banknote; credit card|bank card|debit card@Credit card; piggy bank|money box@Piggy bank; cash register|till@Cash register;
     shopping cart|shopping trolley|trolley@Shopping cart; shopping basket|basket@Shopping basket; atm|cash machine|cashpoint@Automated teller machine; receipt; barcode|bar code@Barcode;
     price tag|price label@Price tag; wallet|billfold@Wallet; shopping bag|carrier bag|plastic bag@Plastic bag; vending machine; safe|strongbox@Safe; card reader|card machine|pos terminal@Payment terminal`,
    `coin purse|change purse@Coin purse; money clip; cheque|check|chequebook|checkbook@Cheque; coin counter|coin sorter@Currency-counting machine; banknote counter|money counter@Currency-counting machine; receipt printer; gold bar|gold bullion|bullion@Gold bar; money bag|cash bag@Money bag;
     coin roll|coin wrapper@Coin wrapper; abacus|soroban@Abacus; balance scale|weighing scale|scales@Weighing scale; security tag|anti-theft tag@Electronic article surveillance;
     magnetic stripe card@Magnetic stripe card; safe deposit box|safety deposit box@Safety deposit box`,
  ],

  camping: [
    `tent; sleeping bag; backpack|rucksack@Backpack; campfire|bonfire@Campfire; compass; flashlight|torch@Flashlight; lantern|camping lantern@Lantern; binoculars;
     hiking boots|walking boots@Hiking boot; water bottle|bottle@Water bottle; camping chair|folding chair@Folding chair; cooler|cool box|esky@Cooler; map; marshmallow roasting stick|toasting fork@Toasting fork;
     pocket knife|penknife|swiss army knife@Pocketknife; hammock`,
    `tent peg|tent stake|peg@Tent stake; camping stove|primus|camp stove@Portable stove; mess tin|billy can|billycan@Mess kit; carabiner|karabiner@Carabiner; ice axe;
     crampons|crampon@Crampon; trekking poles|walking poles|hiking poles@Trekking pole; sleeping mat|sleeping pad|roll mat@Sleeping pad; bivvy bag|bivouac sack|bivy@Bivouac sack;
     water filter|water purifier@Portable water purification; headlamp|head torch@Headlamp; dutch oven|camp oven@Dutch oven; firesteel|ferro rod|fire starter@Ferrocerium; machete;
     snowshoes|snowshoe@Snowshoe; mosquito net|mosquito netting@Mosquito net; dry bag|drybag@Dry bag; kelly kettle|storm kettle@Kelly Kettle`,
  ],
  fishing: [
    `fishing rod|fishing pole|rod@Fishing rod; fishing net|net|landing net@Fishing net; anchor; lighthouse; life jacket|life vest@Personal flotation device; rowing boat|rowboat|dinghy@Rowing;
     kayak|canoe@Kayak; snorkel@Snorkel (swimming); flippers|swim fins|fins@Swimfin; surfboard; buoy; oar|paddle@Oar; bucket and spade|beach bucket|sandcastle bucket@Bucket; deck chair|deckchair@Deckchair;
     beach umbrella|parasol@Umbrella; fishing hook|fish hook|hook@Fish hook`,
    `fishing reel|reel@Fishing reel; fishing float|bobber|float@Fishing float; lobster pot|lobster trap|crab pot@Lobster trap; harpoon; ship's wheel|helm|steering wheel@Ship's wheel;
     sextant; porthole; capstan|winch@Capstan (nautical); tackle box@Fishing tackle; fishing lure|lure|spinner@Fishing lure; gaff|gaff hook@Gaff (fishing);
     spear gun|speargun@Speargun; diving helmet|diving bell@Diving helmet; ship in a bottle; message in a bottle; scuba tank|diving cylinder|air tank@Diving cylinder`,
  ],
  farm: [
    `tractor; haystack|hay bale|bale@Hay; scarecrow; barn; pitchfork|hay fork@Pitchfork; milking stool; wheelbarrow; watering trough|trough@Water trough;
     weather vane|weathervane|wind vane@Weather vane; horseshoe; saddle; combine harvester|combine@Combine harvester; fence|gate@Fence; chicken coop|hen house|henhouse@Chicken coop;
     milk churn|milk can@Milk churn; windmill`,
    `plough|plow@Plough; scythe; sickle; yoke|ox yoke@Yoke; butter churn|churn@Butter churn; hay rake; harrow@Harrow (tool); bridle; spurs|spur@Spur; cattle prod|cattle prodder@Cattle prod;
     sheep shears|shearing shears|clippers@Sheep shearing; silo; branding iron; cowbell|cow bell@Cowbell; seed drill; threshing machine|thresher@Threshing machine;
     stirrup; hayloft; egg incubator|incubator@Incubator (egg); grain sack|feed sack|hessian sack@Gunny sack`,
  ],
  travel: [
    `suitcase; passport; airplane|aeroplane|plane@Airplane; boarding pass; luggage tag|bag tag@Bag tag; neck pillow|travel pillow@Travel pillow; map|road map@Map;
     postcard; train ticket|ticket@Ticket (admission); backpack|rucksack@Backpack; globe; trolley bag|roller bag|wheeled suitcase@Suitcase; sleep mask|eye mask@Sleep mask;
     camera; souvenir; tour bus|coach@Coach (bus)`,
    `travel adapter|plug adapter|adaptor@Travel adapter; money belt; luggage scale; luggage lock|tsa lock|padlock@Padlock; garment bag|suit bag@Garment bag; steamer trunk|trunk@Trunk (luggage);
     hatbox|hat box; phrasebook|phrase book@Phrase book; visa@Travel visa; snow globe; currency exchange|bureau de change@Bureau de change; luggage carousel|baggage carousel@Baggage reclaim;
     travel guidebook|guidebook@Guide book; boarding stairs|airstairs|air stairs@Airstair; departures board|departure board|split-flap display@Split-flap display`,
  ],
  cars: [
    `steering wheel; tyre|tire|wheel@Tire; car key|key fob@Smart key; bicycle|bike|push bike@Bicycle; bike helmet|bicycle helmet|cycle helmet|helmet@Bicycle helmet; motorcycle|motorbike@Motorcycle;
     scooter|vespa|moped@Scooter (motorcycle); petrol pump|gas pump|fuel pump@Fuel dispenser; traffic light|traffic lights|stop light@Traffic light; number plate|license plate|licence plate@Vehicle registration plate;
     windscreen wiper|windshield wiper|wiper@Windscreen wiper; seat belt|seatbelt@Seat belt; rear-view mirror|rearview mirror@Rear-view mirror; skateboard; kick scooter|scooter@Kick scooter;
     unicycle; tricycle|trike@Tricycle; car wash; parking meter`,
    `dipstick|oil dipstick@Dipstick; spark plug|sparkplug@Spark plug; carburettor|carburetor|carb@Carburetor; bike chain|chain@Bicycle chain; derailleur|gear changer@Derailleur gears;
     handlebars|handlebar@Bicycle handlebar; spoke wrench|spoke key@Spoke wrench; tyre lever|tire lever@Tire lever; kickstand|stand@Kickstand; hubcap|wheel cover@Hubcap;
     odometer|mileometer@Odometer; speedometer; gear stick|gear lever|gearshift|stick shift@Gear stick; air filter; car radiator@Radiator (engine cooling); exhaust pipe|exhaust|tailpipe@Exhaust system;
     penny-farthing|penny farthing|high wheel@Penny-farthing; tandem|tandem bicycle@Tandem bicycle; wheel clamp|denver boot@Wheel clamp; sidecar`,
  ],
  weather: [
    `thermometer@Thermometer; umbrella; weather vane|weathervane@Weather vane; windsock|wind sock@Windsock; rain gauge|rain gage@Rain gauge; barometer; snow globe@Snow globe;
     wind chime|wind chimes@Wind chime; sundial; satellite dish|dish@Satellite dish`,
    `anemometer; hygrometer; weather balloon; stevenson screen|instrument shelter@Stevenson screen; sunshine recorder|campbell-stokes recorder@Campbell–Stokes recorder;
     barograph; weather station; psychrometer|wet-bulb thermometer@Hygrometer; storm glass@Storm glass; snow gauge; lightning rod|lightning conductor@Lightning rod;
     weather house@Weather house; thermograph; ceilometer; weather radar|doppler radar@Weather radar; pyranometer; disdrometer; transmissometer`,
  ],

  arts: [
    `paintbrush|paint brush|brush@Paintbrush; palette|paint palette@Palette (painting); easel; canvas; crayon|crayons@Crayon; watercolours|watercolors|watercolour paint@Watercolor painting;
     sewing machine; knitting needles|knitting needle@Knitting needle; thimble; ball of yarn|yarn|wool|ball of wool@Yarn; pin cushion|pincushion@Pincushion; scissors; glue gun|hot glue gun@Hot-melt adhesive;
     sketchbook|sketch book@Sketchbook; colouring pencils|colored pencils|coloured pencils@Colored pencil; tape measure|measuring tape@Tape measure; button|buttons@Button`,
    `spinning wheel; loom|weaving loom@Loom; crochet hook|crochet needle@Crochet hook; embroidery hoop|hoop@Embroidery hoop; potter's wheel|pottery wheel@Potter's wheel; kiln;
     dressmaker's dummy|dress form|tailor's dummy|mannequin@Dress form; seam ripper|unpicker@Seam ripper; bobbin; sock darner|darning egg|darning mushroom@Darning; pinking shears; palette knife;
     linocut tool|lino cutter|gouge@Gouge (chisel); calligraphy pen|dip pen|nib@Dip pen; brayer|ink roller@Brayer; cross-stitch|cross stitch@Cross-stitch; tatting shuttle@Tatting;
     quilling tool|quilling@Quilling; drop spindle|spindle@Spindle (textiles); gold leaf; charcoal|willow charcoal@Charcoal (art)`,
  ],
  music: [
    `guitar|acoustic guitar@Guitar; piano|keyboard@Piano; violin|fiddle@Violin; drum kit|drums|drum set@Drum kit; trumpet; flute; saxophone|sax@Saxophone; microphone|mic@Microphone;
     harmonica|mouth organ@Harmonica; ukulele|uke@Ukulele; electric guitar; tambourine; xylophone; recorder@Recorder (musical instrument); maracas|maraca@Maraca; triangle@Triangle (musical instrument);
     headphones|headset@Headphones; cello; harp; accordion`,
    `didgeridoo; bagpipes|bagpipe@Bagpipes; sitar; banjo; mandolin; oboe; bassoon; clarinet; french horn|horn@French horn; tuba; trombone; theremin; castanets|castanet@Castanets;
     kalimba|thumb piano|mbira@Kalimba; hurdy-gurdy|hurdy gurdy@Hurdy-gurdy; sousaphone; glockenspiel; erhu; shamisen; tabla; djembe; steelpan|steel drum|steel pan@Steelpan;
     metronome; tuning fork; harpsichord; pan flute|panpipes|pan pipes@Pan flute; ocarina; balalaika; lute; zither`,
  ],
  sports: [
    `football|soccer ball@Ball (association football); basketball@Basketball (ball); tennis racket|tennis racquet|racket@Racket (sports equipment); baseball bat|bat@Baseball bat; golf club@Golf club;
     skis|ski@Ski; ice skates|skates|ice skate@Ice skate; boxing gloves|boxing glove@Boxing glove; dumbbell|dumbbells|hand weight@Dumbbell; skipping rope|jump rope@Jump rope; trophy|cup@Trophy;
     goal|goalpost|goal post@Goal (sport); swimming goggles|goggles@Goggles; whistle; stopwatch; bowling ball; bowling pin|skittle|pin@Bowling pin; dartboard|dart board@Darts;
     yoga mat; shuttlecock|birdie@Shuttlecock; rugby ball; baseball glove|mitt|baseball mitt@Baseball glove; treadmill|running machine@Treadmill`,
    `kettlebell; medicine ball; hurdle|hurdles@Hurdling; javelin@Javelin throw; discus@Discus throw; shot put|shot@Shot put; pommel horse; balance beam|beam@Balance beam; puck|hockey puck@Hockey puck;
     curling stone|curling rock|stone@Curling stone; lacrosse stick|crosse@Lacrosse stick; cricket bat; cricket stumps|stumps|wicket@Wicket; fencing mask|épée|foil@Fencing; pole vault pole|vaulting pole@Pole vault;
     starting blocks|starting block@Starting blocks; table tennis bat|ping pong paddle|paddle@Table tennis racket; sumo mawashi|mawashi@Mawashi; bobsleigh|bobsled@Bobsleigh;
     rowing machine|ergometer|erg@Indoor rower; climbing hold|climbing holds@Climbing hold; boomerang`,
  ],
  toys: [
    `yo-yo|yoyo@Yo-yo; kite; teddy bear|teddy@Teddy bear; rubber duck|rubber ducky@Rubber duck; spinning top|top@Top (toy); marbles|marble@Marble (toy); doll; toy car|model car@Model car;
     building blocks|toy blocks|blocks@Toy block; lego|lego bricks|lego brick@Lego; skipping rope|jump rope@Jump rope; hula hoop|hoop@Hula hoop; frisbee|flying disc@Flying disc;
     water gun|water pistol|squirt gun@Water gun; slinky; rocking horse; jigsaw puzzle|jigsaw|puzzle@Jigsaw puzzle; bubble wand|bubbles@Soap bubble; toy train|train set@Toy train;
     balloon; play dough|playdough|plasticine@Play-Doh; kick scooter@Kick scooter; swing|playground swing@Swing (seat); seesaw|teeter-totter@Seesaw; slide|playground slide@Playground slide`,
    `rubik's cube|rubiks cube|magic cube@Rubik's Cube; kaleidoscope; jack-in-the-box|jack in the box@Jack-in-the-box; matryoshka|russian doll|nesting doll|matryoshka doll@Matryoshka doll;
     newton's cradle|newtons cradle@Newton's cradle; etch a sketch|etch-a-sketch@Etch A Sketch; pogo stick; slingshot|catapult@Slingshot; spirograph; zoetrope; whirligig|pinwheel@Pinwheel (toy);
     cup and ball|kendama|bilboquet@Cup-and-ball; diabolo; jacks|knucklebones@Knucklebones; pinball machine|pinball@Pinball; gyroscope; fidget spinner; hobby horse|stick horse@Hobby horse (toy);
     tamagotchi|virtual pet@Tamagotchi; wooden sword@Bokken; puppet|hand puppet|glove puppet@Hand puppet; marionette|string puppet@Marionette; tin soldier|toy soldier@Toy soldier; stilts`,
  ],
  "board-games": [
    `chess|chess set|chessboard@Chess; dice|die@Dice; playing cards|cards|deck of cards@Playing card; dominoes|domino@Dominoes; checkers|draughts@Draughts; crossword|crossword puzzle@Crossword;
     jigsaw puzzle|jigsaw@Jigsaw puzzle; snakes and ladders|chutes and ladders@Snakes and ladders; backgammon; tic-tac-toe|noughts and crosses@Tic-tac-toe; sudoku; bingo card|bingo@Bingo (American version);
     poker chips|chips|casino chips@Casino token; dartboard|darts@Darts`,
    `go|baduk|weiqi@Go (game); mahjong|mahjong tiles@Mahjong; shogi; xiangqi|chinese chess@Xiangqi; mancala|oware|bao@Mancala; cribbage board|cribbage@Cribbage; tangram; hourglass|sand timer|egg timer@Hourglass;
     tarot cards|tarot@Tarot; ouija board|ouija|spirit board@Ouija; jenga|tumbling tower@Jenga; pachinko; nine men's morris|mills|merels@Nine men's morris; halma|chinese checkers@Chinese checkers;
     tiddlywinks; peg solitaire|solitaire board@Peg solitaire; carrom|carrom board@Carrom; magic 8 ball|magic eight ball@Magic 8 Ball; dreidel; pick-up sticks|mikado|jackstraws@Pick-up sticks; boggle; scrabble tiles|scrabble@Scrabble`,
  ],
  party: [
    `balloon|balloons@Balloon; birthday cake; candle|birthday candle@Candle; party hat; confetti; gift|present|wrapped present@Gift wrapping; piñata|pinata@Piñata; streamers|streamer@Paper streamer;
     party popper|popper@Party popper; disco ball|mirror ball|glitter ball@Disco ball; fireworks|firework@Fireworks; sparkler; bunting|flags@Bunting (textile); christmas cracker|cracker@Christmas cracker;
     party blower|party horn|noisemaker@Party horn; champagne bottle|champagne@Champagne`,
    ` guestbook|guest book@Guest book; place card|name card@Place card; photo booth; cotton candy machine|candy floss machine@Cotton candy; chocolate fountain; ice sculpture;
     paper lantern|chinese lantern@Paper lantern; garland|lei@Garland; tiara; sash|pageant sash@Sash; masquerade mask|mask@Masquerade ball; kazoo; bouquet@Flower bouquet; fog machine|smoke machine@Fog machine;
     cupcake stand|cake stand@Cake stand; corsage|boutonniere@Corsage; wishbone@Furcula`,
  ],
  photography: [
    `camera|digital camera@Camera; tripod; lens|camera lens@Camera lens; film roll|camera film|roll of film|film@Photographic film; flash|camera flash|flashgun@Flash (photography);
     selfie stick; polaroid camera|instant camera|polaroid@Instant camera; projector|movie projector@Movie projector; clapperboard|clapper|slate@Clapperboard; photo album|album@Photo album;
     picture frame|photo frame|frame@Picture frame; popcorn machine|popcorn maker@Popcorn machine; cinema seat|movie theater seat@Movie theater; film reel|reel@Reel`,
    `light meter|exposure meter@Light meter; softbox; photo reflector|reflector@Reflector (photography); viewfinder; darkroom|developing tank@Darkroom; enlarger|photographic enlarger@Enlarger;
     lens hood|lens shade@Lens hood; boom mic|boom microphone|boom pole@Boom operator (media); steadicam|stabiliser|gimbal@Steadicam; film canister|35mm canister@Film canister;
     slide projector|carousel projector@Slide projector; magic lantern; view camera|large format camera|bellows camera@View camera; twin-lens reflex|tlr camera@Twin-lens reflex camera;
     dolly|camera dolly@Camera dolly; clapper loader; negative|film negative@Negative (photography)`,
  ],
  bar: [
    `coffee cup|mug|cup@Mug; wine glass@Wine glass; espresso machine|coffee machine@Espresso machine; teapot; beer bottle|bottle of beer@Beer bottle; beer glass|pint glass|pint@Beer glassware;
     bottle opener|opener@Bottle opener; corkscrew; ice cube tray|ice tray@Ice cube; straw|drinking straw@Drinking straw; french press|cafetière|cafetiere|plunger@French press; cocktail glass|martini glass@Cocktail glass;
     coffee grinder|coffee mill@Coffee grinder; teabag|tea bag@Tea bag; thermos|vacuum flask|flask@Vacuum flask`,
    `cocktail shaker|shaker@Cocktail shaker; muddler; bar spoon; cocktail strainer|hawthorne strainer|strainer@Cocktail strainer; moka pot|stovetop espresso maker|stovetop coffee maker@Moka pot;
     aeropress@AeroPress; chemex@Chemex Coffeemaker; pour-over|coffee dripper|v60@Pour-over coffee; tamper|coffee tamper@Coffee tamper; milk frother|frother@Milk frother; siphon coffee maker|vacuum coffee maker@Vacuum coffee maker;
     decanter|carafe@Decanter; beer tap|tap|keg tap@Tap (valve); keg|beer keg@Keg; wine rack; snifter|brandy glass@Snifter; tea strainer|tea infuser|tea ball@Tea strainer;
     samovar; cezve|ibrik|turkish coffee pot@Cezve; hip flask|flask@Hip flask`,
  ],

  science: [
    `microscope; test tube|test tubes@Test tube; magnifying glass|magnifier@Magnifying glass; beaker@Beaker (laboratory equipment); telescope; magnet|horseshoe magnet@Magnet; thermometer; safety goggles|goggles|lab goggles@Goggles;
     lab coat|white coat|laboratory coat@White coat; petri dish@Petri dish; globe; prism@Prism (optics); skeleton|model skeleton@Human skeleton; flask|lab flask|laboratory flask@Laboratory flask; balance scale|scales|balance@Weighing scale`,
    `bunsen burner|bunsen@Bunsen burner; erlenmeyer flask|conical flask@Erlenmeyer flask; pipette|dropper@Pipette; burette|buret@Burette; centrifuge; crucible tongs@Crucible tongs; crucible;
     funnel|separatory funnel@Separatory funnel; retort stand|ring stand|clamp stand@Retort stand; volumetric flask; spectroscope|spectrometer@Spectrometer; oscilloscope; tesla coil; van de graaff generator@Van de Graaff generator;
     geiger counter@Geiger counter; desiccator; fume hood|fume cupboard@Fume hood; mortar and pestle@Mortar and pestle; round-bottom flask|round bottom flask|florence flask@Round-bottom flask;
     autoclave; galvanometer; plasma ball|plasma globe@Plasma globe; wind tunnel`,
  ],
  tech: [
    `smartphone|mobile phone|cell phone|phone@Smartphone; laptop|notebook@Laptop; computer mouse|mouse@Computer mouse; computer keyboard|keyboard@Computer keyboard; headphones|earphones@Headphones;
     tablet|ipad@Tablet computer; usb stick|flash drive|memory stick|thumb drive@USB flash drive; printer@Printer (computing); router|wi-fi router|wifi router@Router (computing); smartwatch; webcam; game controller|gamepad|controller@Gamepad;
     charger|phone charger@Battery charger; earbuds|wireless earbuds@Headphones; drone|quadcopter@Unmanned aerial vehicle; speaker|loudspeaker|bluetooth speaker@Loudspeaker; monitor|computer monitor|screen@Computer monitor;
     power bank|portable charger@Battery charger; e-reader|kindle|ebook reader@E-reader; vr headset|virtual reality headset@Virtual reality headset`,
    `motherboard; graphics card|gpu|video card@Graphics card; hard disk drive|hard drive|hdd@Hard disk drive; ram|memory module|ram stick@DIMM; cpu|processor|microchip@Central processing unit;
     circuit board|pcb|printed circuit board@Printed circuit board; breadboard; raspberry pi@Raspberry Pi; arduino@Arduino; ethernet cable|network cable|lan cable@Ethernet; hdmi cable|hdmi@HDMI;
     sim card|sim@SIM card; sd card|memory card@SD card; trackball; stylus; 3d printer|3-d printer@3D printing; heat sink|heatsink@Heat sink; server rack|rack@19-inch rack; cooling fan|computer fan@Computer fan;
     soldering station; floppy disk|floppy@Floppy disk; qr code@QR code`,
  ],
  space: [
    `telescope; rocket; astronaut helmet|space helmet@Space suit; globe; space shuttle@Space Shuttle; satellite; planetarium; star chart|star map@Star chart; moon globe|lunar globe@Globe`,
    `astrolabe; armillary sphere|armillary@Armillary sphere; orrery; sextant; meteorite; spacesuit|space suit|eva suit@Space suit; lunar rover|moon buggy@Lunar Roving Vehicle; radio telescope;
     space capsule|capsule@Space capsule; solar panel|solar array@Solar panel; space station@Space station; planisphere|star finder@Planisphere; theodolite; mars rover|rover@Mars rover;
     reflecting telescope|reflector@Reflecting telescope; spectrograph; heat shield; telescope mount|equatorial mount@Equatorial mount`,
  ],

  vintage: [
    `typewriter; record player|turntable|gramophone@Phonograph; cassette tape|cassette|tape@Cassette tape; vhs tape|video tape|vhs@VHS; rotary phone|rotary telephone|dial phone@Rotary dial;
     walkman|cassette player@Walkman; polaroid camera|instant camera|polaroid@Instant camera; jukebox; floppy disk|floppy@Floppy disk; pager|beeper@Pager; boombox|ghetto blaster@Boombox; camcorder; game boy|gameboy@Game Boy;
     vinyl record|record|lp@Phonograph record; cd|compact disc@Compact disc; telephone box|phone box|phone booth@Telephone booth; pocket watch; hourglass|sand timer@Hourglass; oil lamp|paraffin lamp@Oil lamp`,
    `telegraph|telegraph key|morse key@Telegraph key; phonograph cylinder|wax cylinder@Phonograph cylinder; reel-to-reel|reel to reel|tape recorder@Reel-to-reel audio tape recording;
     cathode ray tube|crt|crt television@Cathode-ray tube; punch card|punched card@Punched card; slide rule; abacus; minidisc|mini disc@MiniDisc; laserdisc@LaserDisc; 8-track|8 track tape|eight track@8-track cartridge;
     betamax; magic lantern; stereoscope|viewmaster|view-master@Stereoscope; mimeograph; dictaphone; quill|quill pen@Quill; wax seal|sealing wax@Sealing wax; butter churn; washboard@Washboard (laundry); gas lamp|gas light@Gas lighting;
     ear trumpet; pince-nez|pince nez@Pince-nez; carbon paper; zippo|petrol lighter@Lighter; tape measure; transistor radio; walkie-talkie|walkie talkie@Walkie-talkie`,
  ],
  military: [
    `army helmet|combat helmet|helmet@Combat helmet; sword; shield; bow and arrow|bow|longbow@Bow and arrow; cannon; tank; knight's armour|suit of armour|armor|armour@Plate armour; spear; dagger;
     crossbow; castle; catapult; binoculars; compass; medal|military medal@Military awards and decorations; dog tags|dog tag@Dog tag`,
    `trebuchet; battering ram; mace|flail@Mace (bludgeon); halberd; morning star@Morning star (weapon); musket; flintlock|flintlock pistol@Flintlock; bayonet; chainmail|chain mail|mail@Mail (armour); gauntlet|gauntlets@Gauntlet (glove);
     visor|helm|great helm@Great helm; katana; scimitar; rapier; cutlass; tomahawk; gladius; sabre|saber@Sabre; quiver; ballista; drawbridge; portcullis; cannonball|cannon ball@Round shot; powder horn;
     sextant@Sextant; periscope; bugle; caltrop|caltrops@Caltrop; arquebus|harquebus@Arquebus`,
  ],
  religious: [
    `christmas tree; candle|candles@Candle; christmas stocking|stocking@Christmas stocking; wreath|christmas wreath@Wreath; advent calendar; jack-o'-lantern|jack o lantern|carved pumpkin@Jack-o'-lantern;
     easter egg|easter eggs@Easter egg; bell|church bell@Church bell; rosary|rosary beads@Rosary; nativity scene|crib|manger@Nativity scene; menorah|hanukkiah@Hanukkah menorah; incense|incense stick|joss stick@Incense;
     prayer mat|prayer rug@Prayer rug; red envelope|hongbao|lucky money envelope|ang pao@Red envelope; diya|oil lamp|clay lamp@Diya (lamp); candy cane; mistletoe; christmas bauble|bauble|ornament@Christmas ornament`,
    `prayer wheel|mani wheel@Prayer wheel; thurible|censer@Thurible; chalice; tefillin|phylacteries@Tefillin; mezuzah; shofar; kippah|yarmulke@Kippah; mala|mala beads|prayer beads@Japamala; singing bowl|standing bell@Singing bowl;
     tasbih|misbaha|prayer beads@Misbaha; omamori; ema|ema plaque@Ema (Shinto); dreamcatcher|dream catcher@Dreamcatcher; kinara; seder plate; rangoli; kadomatsu; tingsha; lectern;
     hamsa|hamsa hand|hand of fatima@Hamsa; evil eye|nazar|nazar bead@Nazar (amulet); kagami mochi; aarti plate|puja thali|thali@Aarti; altar bell|sanctus bell@Altar bell`,
  ],
  asian: [
    `chopsticks|chopstick@Chopsticks; rice cooker; wok; rice bowl|bowl@Bowl; bamboo steamer|dim sum steamer|steamer basket@Bamboo steamer; paper fan|folding fan|hand fan@Hand fan; paper lantern|lantern@Paper lantern;
     teapot|clay teapot@Teapot; soup spoon|chinese spoon|ceramic spoon@Chinese spoon; lucky cat|maneki-neko|beckoning cat|maneki neko@Maneki-neko; abacus|soroban|suanpan@Abacus; bento box|bento|lunch box@Bento;
     tatami|tatami mat@Tatami; futon@Futon; kimono; slippers|house slippers@Slipper`,
    `kotatsu; tiffin carrier|tiffin|dabba@Tiffin carrier; kamado|rice stove@Kamado; donabe; mortar and pestle|lesung|cobek@Mortar and pestle; rice paddle|shamoji@Shamoji; sushi mat|makisu|bamboo mat@Makisu;
     clay pot|claypot@Clay pot cooking; idli steamer|idli maker@Idli; tawa|tava@Tava; tea caddy|natsume@Tea caddy; incense burner|censer@Censer;
     shoji|shoji screen|paper screen@Shōji; noren|doorway curtain@Noren; bamboo blind|sudare@Sudare; mosquito coil; kang|kang bed-stove@Kang bed-stove; ondol; tiffin box; spittoon; joss paper|hell money@Joss paper;
     furoshiki; jade bracelet|jade bangle@Jade; hand pump well|tubewell@Hand pump; tetsubin|iron kettle|cast iron kettle@Tetsubin; onggi|kimchi pot@Onggi`,
  ],
};

const slug = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Short single words also accept the plural ("fork"/"forks"): the typo allowance doesn't cover them. */
const plurals = (names: string[]) =>
  names.flatMap((n) => {
    if (/\s/.test(n) || n.length > 5) return [];
    return n.endsWith("s") ? [] : [`${n}s`];
  });

type Entry = Omit<GuessObject, "categories"> & { category: CategoryId };

function parse(cat: CategoryId, text: string, tier: Tier): Entry[] {
  return text
    .split(";")
    .map((x) => x.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .map((entry) => {
      const [names, wiki] = entry.split("@");
      const [name, ...aliases] = names
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);
      const all = [...new Set([...aliases, ...plurals([name, ...aliases])])].filter((a) => a.toLowerCase() !== name.toLowerCase());
      return { id: slug(name), name: name.charAt(0).toUpperCase() + name.slice(1), aliases: all, category: cat, tier, wiki: (wiki ?? name).trim() };
    });
}

/**
 * Every object, in category order. An object listed in several categories
 * is one answer in all of them (its other names are merged); its first
 * listing decides its tier and Wikipedia title.
 */
export const OBJECTS: GuessObject[] = (() => {
  const byId = new Map<string, GuessObject>();
  for (const [cat, [everyday, odd]] of Object.entries(RAW) as [CategoryId, [string, string]][]) {
    for (const { category, ...e } of [...parse(cat, everyday, "everyday"), ...parse(cat, odd, "odd")]) {
      const had = byId.get(e.id);
      if (!had) byId.set(e.id, { ...e, categories: [category] });
      else {
        if (!had.categories.includes(category)) had.categories.push(category);
        had.aliases = [...new Set([...had.aliases, ...e.aliases])];
      }
    }
  }
  // A word that names another object isn't also an other name for this one ("plunger" is the plumber's, not the French press).
  const names = new Set([...byId.values()].map((o) => o.name.toLowerCase()));
  for (const o of byId.values()) o.aliases = o.aliases.filter((a) => !names.has(a.toLowerCase()));
  return [...byId.values()];
})();
