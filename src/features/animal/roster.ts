/*
 * Every animal in Guess the Animal, by category. Hand-picked so answers are
 * things a player would name: "Red panda" and "Snow leopard", not obscure
 * subspecies. The animal importer (scripts/import-animals.ts) finds each one
 * on Wikidata by its English Wikipedia title and adds its other names, its
 * fame (how many Wikipedias write about it, which seeds its difficulty) and
 * its pictures.
 *
 * One line per animal:
 *
 *   [Shown name =] Wikipedia title [| other accepted answer, …] [@ regions]
 *
 *   African elephant = African bush elephant | elephant @ af
 *   Dragonfly = Emperor dragonfly | dragonfly @ eu af
 *
 * The second form names a whole group by one well-photographed species, so
 * its photos agree. The shown name defaults to the title without "(…)". Wikidata adds more
 * accepted names (scientific names, other English names) on import.
 *
 * Regions say where an animal lives in the wild (for filters and quick picks
 * such as "Asian wildlife"): af Africa, as Asia, eu Europe, na North America
 * (with Central America and the Caribbean), sa South America, au Australia
 * and the Pacific islands, oc the open ocean, po the Arctic and Antarctic.
 * Pets and farm animals have none.
 *
 * Regions and extra names were drafted with AI help and are NOT yet checked
 * (ROSTER_VERIFIED below); check them before launch.
 *
 * Pure data: imported by the browser, the server and the scripts.
 */

export const ROSTER_VERIFIED = false;

export type ThemeId = "mammals" | "birds" | "sea" | "reptiles" | "bugs" | "pets";

export type Category = { id: string; label: string; theme: ThemeId; note?: string };

export const THEMES: { id: ThemeId; label: string; icon: string }[] = [
  { id: "mammals", label: "Mammals", icon: "🦁" },
  { id: "birds", label: "Birds", icon: "🦜" },
  { id: "sea", label: "Sea life", icon: "🐙" },
  { id: "reptiles", label: "Reptiles & amphibians", icon: "🦎" },
  { id: "bugs", label: "Insects & bugs", icon: "🐞" },
  { id: "pets", label: "Pets & farm", icon: "🐶" },
];

export const CATEGORIES: Category[] = [
  { id: "wild-cats", label: "Big cats & wild cats", theme: "mammals" },
  { id: "wild-dogs", label: "Wolves, foxes & hyenas", theme: "mammals" },
  { id: "bears", label: "Bears & pandas", theme: "mammals" },
  { id: "primates", label: "Monkeys & apes", theme: "mammals" },
  { id: "safari", label: "Safari giants", theme: "mammals", note: "Elephants, rhinos, hippos, giraffes and zebras" },
  { id: "hoofed", label: "Deer, antelope & wild cattle", theme: "mammals" },
  { id: "rodents", label: "Rodents & rabbits", theme: "mammals" },
  { id: "marsupials", label: "Marsupials", theme: "mammals", note: "Kangaroos, koalas, wombats and more" },
  { id: "odd-mammals", label: "Small & unusual mammals", theme: "mammals", note: "Bats, hedgehogs, otters, weasels, anteaters…" },
  { id: "raptors", label: "Birds of prey & owls", theme: "birds" },
  { id: "parrots", label: "Parrots & tropical birds", theme: "birds" },
  { id: "water-birds", label: "Water birds", theme: "birds", note: "Ducks, swans, herons, flamingos, pelicans" },
  { id: "seabirds", label: "Penguins & seabirds", theme: "birds" },
  { id: "songbirds", label: "Garden birds & songbirds", theme: "birds" },
  { id: "ground-birds", label: "Ostriches, peacocks & ground birds", theme: "birds" },
  { id: "whales", label: "Whales & dolphins", theme: "sea" },
  { id: "seals", label: "Seals, walruses & sea cows", theme: "sea" },
  { id: "sharks", label: "Sharks & rays", theme: "sea" },
  { id: "fish", label: "Fish", theme: "sea" },
  { id: "shellfish", label: "Crabs, lobsters & shellfish", theme: "sea" },
  { id: "soft-sea", label: "Octopus, jellyfish & coral", theme: "sea", note: "Plus starfish and sea urchins" },
  { id: "snakes", label: "Snakes", theme: "reptiles" },
  { id: "lizards", label: "Lizards", theme: "reptiles" },
  { id: "turtles", label: "Turtles & tortoises", theme: "reptiles" },
  { id: "crocodiles", label: "Crocodiles & alligators", theme: "reptiles" },
  { id: "amphibians", label: "Frogs, toads & salamanders", theme: "reptiles" },
  { id: "butterflies", label: "Butterflies & moths", theme: "bugs" },
  { id: "beetles", label: "Beetles", theme: "bugs" },
  { id: "bees", label: "Bees, wasps & ants", theme: "bugs" },
  { id: "spiders", label: "Spiders & scorpions", theme: "bugs" },
  { id: "creepy", label: "Other creepy-crawlies", theme: "bugs", note: "Dragonflies, mantises, snails, worms…" },
  { id: "pets", label: "Pets", theme: "pets" },
  { id: "farm", label: "Farm animals", theme: "pets" },
  { id: "dog-breeds", label: "Dog breeds", theme: "pets", note: "Name the breed" },
  { id: "cat-breeds", label: "Cat breeds", theme: "pets", note: "Name the breed" },
];

/** Breed categories: played only when picked, never in the random mix (a photo of a dog would otherwise be "Beagle"). */
export const BREED_CATEGORIES = ["dog-breeds", "cat-breeds"];

export type RegionId = "af" | "as" | "eu" | "na" | "sa" | "au" | "oc" | "po";

export const REGIONS: { id: RegionId; label: string; note?: string }[] = [
  { id: "af", label: "Africa" },
  { id: "as", label: "Asia" },
  { id: "eu", label: "Europe" },
  { id: "na", label: "North America", note: "With Central America and the Caribbean" },
  { id: "sa", label: "South America" },
  { id: "au", label: "Australia & Pacific" },
  { id: "oc", label: "Open ocean" },
  { id: "po", label: "Arctic & Antarctic" },
];

const ROSTER: Record<string, string> = {
  "wild-cats": `
Lion @ af as
Tiger @ as
Leopard @ af as
Jaguar @ sa na
Cheetah @ af
Snow leopard @ as
Cougar | puma, mountain lion @ na sa
Clouded leopard @ as
Lynx = Eurasian lynx | lynx @ eu as
Canada lynx | lynx @ na
Bobcat @ na
Caracal @ af as
Serval @ af
Ocelot @ na sa
Fishing cat @ as
Pallas's cat | manul @ as
Sand cat @ af as
Black-footed cat @ af
Jaguarundi @ na sa
Margay @ na sa
Iberian lynx | lynx @ eu
European wildcat | wildcat @ eu
Rusty-spotted cat @ as
Asian golden cat @ as
Marbled cat @ as
Leopard cat @ as
`,
  "wild-dogs": `
Grey wolf = Wolf | wolf, gray wolf @ eu as na
Red fox | fox @ eu as na af
Arctic fox | fox @ po
Fennec fox | fennec, fox @ af
Coyote @ na
Dingo @ au
African wild dog | painted dog @ af
Spotted hyena | hyena @ af
Striped hyena | hyena @ af as
Aardwolf @ af
Red wolf | wolf @ na
Ethiopian wolf | wolf @ af
Dhole | asian wild dog @ as
Maned wolf @ sa
Raccoon dog | tanuki @ as eu
Bat-eared fox | fox @ af
Golden jackal | jackal @ as eu af
Black-backed jackal | jackal @ af
Gray fox | grey fox, fox @ na
Bush dog @ sa
Kit fox | fox @ na
Corsac fox | fox @ as
`,
  bears: `
Polar bear @ po
Brown bear @ eu as na
Grizzly bear | grizzly @ na
American black bear | black bear @ na
Giant panda | panda @ as
Red panda @ as
Sun bear @ as
Sloth bear @ as
Asian black bear | moon bear @ as
Spectacled bear | andean bear @ sa
Kodiak bear @ na
`,
  primates: `
Chimpanzee | chimp @ af
Gorilla = Western gorilla | gorilla @ af
Mountain gorilla | gorilla @ af
Orangutan = Bornean orangutan | orangutan, orang-utan @ as
Bonobo @ af
Gibbon = Lar gibbon | gibbon @ as
Siamang @ as
Mandrill @ af
Olive baboon | baboon @ af
Hamadryas baboon | baboon @ af
Gelada @ af
Japanese macaque | snow monkey @ as
Rhesus macaque | macaque @ as
Proboscis monkey @ as
Golden snub-nosed monkey @ as
Ring-tailed lemur | lemur @ af
Aye-aye @ af
Slow loris | loris @ as
Tarsier = Philippine tarsier | tarsier @ as
Common marmoset | marmoset @ sa
Golden lion tamarin | tamarin @ sa
Emperor tamarin | tamarin @ sa
Cotton-top tamarin | tamarin @ sa
Howler monkey = Mantled howler | howler monkey @ sa na
Spider monkey = Geoffroy's spider monkey | spider monkey @ na sa
Squirrel monkey = Saimiri sciureus | squirrel monkey @ sa
Capuchin monkey = Cebus imitator | white-faced capuchin, capuchin @ na sa
Black-and-white colobus | colobus @ af
Vervet monkey @ af
Bald uakari | uakari @ sa
Verreaux's sifaka | sifaka @ af
Gray langur | grey langur, langur, hanuman langur @ as
Douc = Red-shanked douc | douc @ as
Pygmy marmoset @ sa
Bush baby = Galago | bushbaby, galago @ af
`,
  safari: `
African elephant = African bush elephant | elephant @ af
Asian elephant | elephant @ as
White rhinoceros | white rhino, rhino, rhinoceros @ af
Black rhinoceros | black rhino, rhino, rhinoceros @ af
Indian rhinoceros | indian rhino, rhino, rhinoceros @ as
Sumatran rhinoceros | sumatran rhino, rhino @ as
Hippopotamus | hippo @ af
Pygmy hippopotamus | pygmy hippo @ af
Giraffe @ af
Okapi @ af
Plains zebra | zebra @ af
Grévy's zebra | zebra, grevy's zebra @ af
Warthog @ af
African buffalo | cape buffalo, buffalo @ af
Gerenuk @ af
`,
  hoofed: `
Red deer | deer @ eu as
Moose | elk @ na eu as
Reindeer | caribou @ po eu na
White-tailed deer | deer @ na
Elk = Wapiti | wapiti, elk @ na as
Fallow deer | deer @ eu
Roe deer | deer @ eu as
Sika deer | deer @ as
Chital | spotted deer, axis deer @ as
Muntjac = Reeves's muntjac | muntjac, barking deer @ as
Père David's deer | milu @ as
Water deer @ as
Mule deer | deer @ na
Pronghorn @ na
American bison | bison, buffalo @ na
European bison | wisent, bison @ eu
Yak @ as
Gaur | indian bison @ as
Water buffalo | buffalo @ as
Musk ox | muskox @ po
Blue wildebeest | wildebeest, gnu @ af
Impala @ af
Thomson's gazelle | gazelle @ af
Springbok @ af
Greater kudu | kudu @ af
Common eland | eland @ af
Gemsbok | oryx @ af
Arabian oryx | oryx @ as
Sable antelope @ af
Bongo = Bongo (antelope) @ af
Nyala @ af
Waterbuck @ af
Topi @ af
Hartebeest @ af
Dik-dik = Kirk's dik-dik | dik-dik, dikdik @ af
Klipspringer @ af
Saiga antelope | saiga @ as
Blackbuck @ as
Chamois @ eu
Alpine ibex | ibex @ eu
Mountain goat @ na
Bighorn sheep @ na
Markhor @ as
Mouflon @ eu as
Takin @ as
Wild boar | boar @ eu as
Babirusa @ as
Tapir = South American tapir | tapir @ sa
Malayan tapir | tapir @ as
Przewalski's horse | wild horse, takhi @ as
Onager | wild ass @ as
Dromedary | camel, arabian camel @ af as
Bactrian camel | camel @ as
Guanaco @ sa
Vicuña | vicuna @ sa
Anoa = Mountain anoa | anoa @ as
`,
  rodents: `
Capybara @ sa
North American beaver | beaver @ na
Eurasian beaver | beaver @ eu as
Red squirrel | squirrel @ eu as
Eastern gray squirrel | grey squirrel, gray squirrel, squirrel @ na eu
Eastern chipmunk | chipmunk @ na
Groundhog | woodchuck @ na
Alpine marmot | marmot @ eu
Black-tailed prairie dog | prairie dog @ na
North American porcupine | porcupine @ na
Crested porcupine | porcupine @ af eu
Chinchilla @ sa
Naked mole-rat | naked mole rat @ af
Brown rat | rat @ eu as na
House mouse | mouse @ eu as na af
Hazel dormouse | dormouse @ eu
Edible dormouse | dormouse @ eu
Agouti = Central American agouti | agouti @ na sa
Paca = Lowland paca | paca @ sa
Patagonian mara | mara @ sa
Springhare @ af
Jerboa = Long-eared jerboa | jerboa @ as
Muskrat @ na
Lemming = Norway lemming | lemming @ eu po
Flying squirrel = Japanese dwarf flying squirrel | flying squirrel @ as
Indian giant squirrel | giant squirrel, malabar giant squirrel @ as
European rabbit | rabbit @ eu
European hare | hare, brown hare @ eu
Snowshoe hare | hare @ na
Arctic hare | hare @ po
Black-tailed jackrabbit | jackrabbit @ na
Pika = American pika | pika @ na
Coypu | nutria @ sa
Gundi @ af
Degu = Common degu @ sa
`,
  marsupials: `
Red kangaroo | kangaroo @ au
Eastern grey kangaroo | kangaroo, eastern gray kangaroo @ au
Koala @ au
Common wombat | wombat @ au
Tasmanian devil @ au
Quokka @ au
Sugar glider @ au
Red-necked wallaby | wallaby @ au
Tree-kangaroo = Lumholtz's tree-kangaroo | tree kangaroo @ au
Numbat @ au
Bilby = Greater bilby | bilby @ au
Virginia opossum | opossum, possum @ na
Common brushtail possum | possum @ au
Quoll = Spotted-tailed quoll | quoll @ au
Bandicoot = Southern brown bandicoot | bandicoot @ au
Platypus @ au
Short-beaked echidna | echidna @ au
Pademelon = Red-legged pademelon | pademelon @ au
Cuscus = Common spotted cuscus | cuscus @ au
Honey possum @ au
`,
  "odd-mammals": `
Hedgehog = European hedgehog | hedgehog @ eu
Fruit bat = Indian flying fox | flying fox, fruit bat @ as
Vampire bat = Common vampire bat | vampire bat @ sa na
Common pipistrelle | pipistrelle, bat @ eu
Giant anteater | anteater @ sa
Nine-banded armadillo | armadillo @ na sa
Pink fairy armadillo @ sa
Brown-throated sloth | sloth @ sa
Two-toed sloth = Linnaeus's two-toed sloth | sloth @ sa
Sunda pangolin | pangolin @ as
Ground pangolin | pangolin @ af
Aardvark @ af
Rock hyrax | hyrax @ af
Binturong | bearcat @ as
Phascogale = Red-tailed phascogale | phascogale @ au
Fossa = Fossa (animal) @ af
Common genet | genet @ af eu
Asian palm civet | civet @ as
Banded mongoose | mongoose @ af
Meerkat | suricate @ af
Indian grey mongoose | mongoose @ as
Raccoon | racoon @ na
South American coati | coati @ sa
Kinkajou @ sa na
Ring-tailed cat @ na
Eurasian otter | otter @ eu as
North American river otter | river otter, otter @ na
Giant otter | otter @ sa
Asian small-clawed otter | otter @ as
Sea otter | otter @ na oc
European badger | badger @ eu
American badger | badger @ na
Honey badger | ratel @ af as
Striped skunk | skunk @ na
Wolverine @ na eu po
Stoat | ermine @ eu na
Least weasel | weasel @ eu na
Pine marten | marten @ eu
Fisher = Fisher (animal) @ na
European polecat | polecat @ eu
Black-footed ferret | ferret @ na
Mink = American mink | mink @ na
Star-nosed mole @ na
European mole | mole @ eu
Common shrew | shrew @ eu
Elephant shrew = Rufous sengi | elephant shrew, sengi @ af
Colugo = Sunda flying lemur | colugo, flying lemur @ as
Tree shrew = Common treeshrew | treeshrew @ as
Solenodon = Hispaniolan solenodon | solenodon @ na
Tenrec = Lowland streaked tenrec | tenrec @ af
`,
  raptors: `
Bald eagle | eagle @ na
Golden eagle | eagle @ eu as na
Harpy eagle | eagle @ sa
Philippine eagle | monkey-eating eagle, eagle @ as
Steller's sea eagle | sea eagle, eagle @ as
White-tailed eagle | sea eagle, eagle @ eu as
African fish eagle | fish eagle, eagle @ af
Martial eagle | eagle @ af
Crowned eagle | eagle @ af
Bateleur @ af
Wedge-tailed eagle | eagle @ au
Peregrine falcon | peregrine, falcon @ eu as na af sa au
Gyrfalcon | falcon @ po
Common kestrel | kestrel @ eu af as
American kestrel | kestrel @ na sa
Red kite | kite @ eu
Osprey @ eu as na af sa au
Red-tailed hawk | hawk @ na
Goshawk = Eurasian goshawk | northern goshawk @ eu as na
Eurasian sparrowhawk | sparrowhawk @ eu as
Common buzzard | buzzard @ eu
Hen harrier | harrier @ eu as
Secretarybird | secretary bird @ af
Andean condor | condor @ sa
California condor | condor @ na
King vulture | vulture @ sa na
Turkey vulture | vulture, buzzard @ na sa
Griffon vulture | vulture @ eu af as
Bearded vulture | lammergeier, vulture @ eu af as
Egyptian vulture | vulture @ af eu as
Lappet-faced vulture | vulture @ af
Snowy owl | owl @ po
Barn owl = Western barn owl | owl @ eu af as na sa au
Great horned owl | owl @ na sa
Eurasian eagle-owl | eagle owl, owl @ eu as
Tawny owl | owl @ eu
Burrowing owl | owl @ na sa
Great grey owl | great gray owl, owl @ na eu as
Little owl | owl @ eu as
Elf owl | owl @ na
Spectacled owl | owl @ sa na
Short-eared owl | owl @ eu as na sa
Northern saw-whet owl | saw-whet owl, owl @ na
Blakiston's fish owl | fish owl, owl @ as
`,
  parrots: `
Scarlet macaw | macaw @ sa na
Blue-and-yellow macaw | macaw @ sa
Hyacinth macaw | macaw @ sa
Green-winged macaw | macaw @ sa
Sulphur-crested cockatoo | cockatoo @ au
Galah | cockatoo @ au
Palm cockatoo | cockatoo @ au
Grey parrot | african grey, gray parrot, parrot @ af
Kea @ au
Kākāpō | kakapo @ au
Rainbow lorikeet | lorikeet @ au
Eclectus parrot @ au
Monk parakeet | parakeet @ sa
Rose-ringed parakeet | ring-necked parakeet, parakeet @ as af
Sun parakeet | sun conure, conure @ sa
Keel-billed toucan | toucan @ na sa
Toco toucan | toucan @ sa
Great hornbill | hornbill @ as
Southern ground hornbill | ground hornbill, hornbill @ af
Rhinoceros hornbill | hornbill @ as
Resplendent quetzal | quetzal @ na
Greater bird-of-paradise | bird of paradise @ au
Wilson's bird-of-paradise | bird of paradise @ au
Hoatzin @ sa
Common kingfisher | kingfisher @ eu as
Laughing kookaburra | kookaburra @ au
European bee-eater | bee-eater @ eu af as
Lilac-breasted roller | roller @ af
Hoopoe = Eurasian hoopoe | hoopoe @ eu as af
Ruby-throated hummingbird | hummingbird @ na
Sword-billed hummingbird | hummingbird @ sa
Bee hummingbird | hummingbird @ na
Gouldian finch @ au
Lovebird = Rosy-faced lovebird | lovebird @ af
Cock-of-the-rock = Andean cock-of-the-rock | cock of the rock @ sa
Turaco = Knysna turaco | turaco @ af
Victoria crowned pigeon | crowned pigeon @ au
Nicobar pigeon @ as
Mandarin duck @ as
`,
  "water-birds": `
Mallard | duck @ eu as na
Wood duck | duck @ na
Common eider | eider @ eu na po
Mute swan | swan @ eu as
Black swan | swan @ au
Trumpeter swan | swan @ na
Canada goose | goose @ na
Greylag goose | goose @ eu as
Barnacle goose | goose @ eu po
Egyptian goose @ af
Greater flamingo | flamingo @ af eu as
American flamingo | flamingo, caribbean flamingo @ na sa
Grey heron | gray heron, heron @ eu as af
Great blue heron | heron @ na
Great egret | egret @ eu as af na sa au
Little egret | egret @ eu as af
Cattle egret | egret @ af eu as na sa
Shoebill @ af
Hamerkop @ af
White stork | stork @ eu af
Marabou stork | marabou, stork @ af
Jabiru @ sa na
Scarlet ibis | ibis @ sa
Sacred ibis = African sacred ibis | ibis @ af
Eurasian spoonbill | spoonbill @ eu as af
Roseate spoonbill | spoonbill @ na sa
Red-crowned crane | japanese crane, crane @ as
Grey crowned crane | crowned crane, crane @ af
Sandhill crane | crane @ na
Whooping crane | crane @ na
Common crane | eurasian crane, crane @ eu as
Great white pelican | pelican @ af eu as
Brown pelican | pelican @ na sa
Australian pelican | pelican @ au
Great cormorant | cormorant @ eu as af au
Anhinga | snakebird @ na sa
Great crested grebe | grebe @ eu as
Common loon | great northern diver, loon @ na
Common moorhen | moorhen @ eu as af
Eurasian coot | coot @ eu as au
Purple swamphen = Western swamphen | swamphen @ eu af as
Jacana = Comb-crested jacana | jacana, lily-trotter @ au as
Avocet = Pied avocet | avocet @ eu as af
Black-winged stilt | stilt @ eu as af
Eurasian oystercatcher | oystercatcher @ eu
Northern lapwing | lapwing, peewit @ eu as
Northern pintail | pintail @ eu as na
Northern shoveler | shoveler @ eu as na
`,
  seabirds: `
Emperor penguin | penguin @ po
King penguin | penguin @ po
Adélie penguin | adelie penguin, penguin @ po
Chinstrap penguin | penguin @ po
Gentoo penguin | penguin @ po
African penguin | penguin @ af
Little penguin | fairy penguin, penguin @ au
Humboldt penguin | penguin @ sa
Southern rockhopper penguin | rockhopper penguin, rockhopper, penguin @ sa po
Macaroni penguin | penguin @ po
Galápagos penguin | galapagos penguin, penguin @ sa
Yellow-eyed penguin | penguin @ au
Atlantic puffin | puffin @ eu na
Tufted puffin | puffin @ na as
Wandering albatross | albatross @ oc po
Laysan albatross | albatross @ oc
Black-browed albatross | albatross @ oc po
Northern gannet | gannet @ eu na
Blue-footed booby | booby @ sa na
Magnificent frigatebird | frigatebird, frigate bird @ na sa
Herring gull = European herring gull | seagull, gull @ eu
Black-headed gull | gull @ eu as
Arctic tern | tern @ po
Common tern | tern @ eu as na
Inca tern | tern @ sa
Razorbill @ eu na
Common murre | guillemot, murre @ eu na
Black skimmer | skimmer @ na sa
Red-billed tropicbird | tropicbird @ oc
Northern fulmar | fulmar @ eu na po
`,
  songbirds: `
European robin | robin @ eu
American robin | robin @ na
Northern cardinal | cardinal @ na
Blue jay | jay @ na
Eurasian jay | jay @ eu as
Eurasian blue tit | blue tit, tit @ eu
Great tit | tit @ eu as
Black-capped chickadee | chickadee @ na
House sparrow | sparrow @ eu as na af
Common chaffinch | chaffinch @ eu
European goldfinch | goldfinch @ eu
American goldfinch | goldfinch @ na
Common starling | starling @ eu
Superb starling | starling @ af
Common blackbird | blackbird @ eu
Red-winged blackbird | blackbird @ na
Song thrush | thrush @ eu
Eurasian wren | wren @ eu as
Barn swallow | swallow @ eu as na af
Common swift | swift @ eu af
Eurasian skylark | skylark @ eu as
Common nightingale | nightingale @ eu
Eurasian magpie | magpie @ eu as
Australian magpie | magpie @ au
Common raven | raven @ eu as na
Carrion crow | crow @ eu
American crow | crow @ na
Eastern bluebird | bluebird @ na
Northern mockingbird | mockingbird @ na
Baltimore oriole | oriole @ na
Cedar waxwing | waxwing @ na
Bohemian waxwing | waxwing @ eu as na
Eurasian bullfinch | bullfinch @ eu as
Wild canary = Atlantic canary | canary @ eu
Superb fairywren | fairywren, blue wren @ au
Superb lyrebird | lyrebird @ au
Satin bowerbird | bowerbird @ au
Red-billed blue magpie | blue magpie @ as
Indian roller | roller @ as
Great spotted woodpecker | woodpecker @ eu as
Pileated woodpecker | woodpecker @ na
Red-headed woodpecker | woodpecker @ na
Acorn woodpecker | woodpecker @ na
Eurasian treecreeper | treecreeper @ eu
Long-tailed tit | tit @ eu as
Painted bunting | bunting @ na
Scarlet tanager | tanager @ na
Paradise tanager | tanager @ sa
Common myna | myna, mynah @ as
Pigeon = Rock dove | rock pigeon, rock dove, dove @ eu as af
Mourning dove | dove @ na
Common cuckoo | cuckoo @ eu as af
Greater roadrunner | roadrunner @ na
Red-whiskered bulbul | bulbul @ as
Japanese white-eye = Zosterops japonicus | white-eye @ as
`,
  "ground-birds": `
Common ostrich | ostrich @ af
Emu @ au
Southern cassowary | cassowary @ au
Greater rhea | rhea @ sa
Kiwi = Southern brown kiwi | kiwi @ au
Indian peafowl | peacock, peafowl, peahen @ as
Green peafowl | peacock, peafowl @ as
Wild turkey | turkey @ na
Common pheasant | pheasant @ eu as
Golden pheasant | pheasant @ as
Lady Amherst's pheasant | pheasant @ as
Himalayan monal | monal @ as
Western capercaillie | capercaillie @ eu
Black grouse | grouse @ eu as
Willow ptarmigan | ptarmigan @ po na eu
Greater sage-grouse | sage grouse @ na
California quail | quail @ na
Helmeted guineafowl | guineafowl, guinea fowl @ af
Red junglefowl | junglefowl @ as
Great bustard | bustard @ eu as
Kori bustard | bustard @ af
Malleefowl @ au
Takahē | takahe @ au
Dodo @ af
`,
  whales: `
Blue whale | whale @ oc
Humpback whale | whale @ oc
Sperm whale | whale @ oc
Orca | killer whale @ oc
Beluga whale | beluga, white whale @ po
Narwhal @ po
Bowhead whale | whale @ po
Gray whale | grey whale, whale @ oc
Fin whale | whale @ oc
Common minke whale | minke whale, whale @ oc
North Atlantic right whale | right whale, whale @ oc
Common bottlenose dolphin | bottlenose dolphin, dolphin @ oc
Short-beaked common dolphin | common dolphin, dolphin @ oc
Spinner dolphin | dolphin @ oc
Atlantic spotted dolphin | dolphin @ oc
Amazon river dolphin | pink river dolphin, boto, dolphin @ sa
Irrawaddy dolphin | dolphin @ as
Chinese white dolphin | pink dolphin, dolphin @ as
Hector's dolphin | dolphin @ au
Harbour porpoise | harbor porpoise, porpoise @ eu na
Vaquita | porpoise @ na
Pilot whale = Long-finned pilot whale | pilot whale @ oc
Risso's dolphin | dolphin @ oc
Dusky dolphin | dolphin @ oc
`,
  seals: `
Harbor seal | harbour seal, common seal, seal @ eu na
Grey seal | gray seal, seal @ eu na
Harp seal | seal @ po
Leopard seal | seal @ po
Weddell seal | seal @ po
Southern elephant seal | elephant seal @ po
Northern elephant seal | elephant seal @ na
Hawaiian monk seal | monk seal, seal @ au
Bearded seal | seal @ po
Ringed seal | seal @ po
California sea lion | sea lion @ na
Steller sea lion | sea lion @ na as
South American sea lion | sea lion @ sa
Galápagos sea lion | galapagos sea lion, sea lion @ sa
Northern fur seal | fur seal @ na as
Walrus @ po
West Indian manatee | manatee @ na sa
Dugong | sea cow @ as au af
`,
  sharks: `
Great white shark | great white, white shark, shark @ oc
Whale shark | shark @ oc
Hammerhead shark = Great hammerhead | hammerhead, shark @ oc
Tiger shark | shark @ oc
Bull shark | shark @ oc
Basking shark | shark @ oc
Shortfin mako shark | mako, shark @ oc
Blue shark | shark @ oc
Nurse shark | shark @ oc
Zebra shark | leopard shark, shark @ as au
Blacktip reef shark | shark @ as au
Greenland shark | shark @ po
Wobbegong = Tasselled wobbegong | wobbegong, carpet shark @ au
Port Jackson shark | shark @ au
Megamouth shark | shark @ oc
Goblin shark | shark @ oc
Frilled shark | shark @ oc
Thresher shark = Common thresher | thresher shark, shark @ oc
Lemon shark | shark @ oc
Spotted eagle ray | eagle ray, ray @ oc
Giant oceanic manta ray | manta ray, manta @ oc
Southern stingray | stingray, ray @ na sa
Bluespotted ribbontail ray | stingray, ray @ as au
Sawfish = Largetooth sawfish | sawfish @ oc
Electric ray = Marbled electric ray | electric ray, torpedo ray @ eu
Thornback ray | ray, skate @ eu
`,
  fish: `
Clownfish = Ocellaris clownfish | clownfish, clown fish, anemonefish @ as au
Blue tang = Palette surgeonfish | blue tang, regal tang @ as au
Mandarinfish = Synchiropus splendidus | mandarin fish, mandarin dragonet @ as au
Lionfish = Red lionfish | lionfish @ as au
Stonefish = Reef stonefish | stonefish @ as au
Pufferfish = Star puffer | pufferfish, puffer fish, blowfish @ as au
Porcupinefish = Long-spine porcupinefish | porcupinefish, porcupine fish @ oc
Ocean sunfish | sunfish, mola @ oc
Moorish idol @ as au
Parrotfish = Bicolour parrotfish | parrotfish @ as au
Humphead wrasse | napoleon wrasse, wrasse @ as au
Emperor angelfish | angelfish @ as au
Copperband butterflyfish | butterflyfish @ as au
Yellow tang | tang @ au
Green moray | moray eel, moray, eel @ na sa
Garden eel = Spotted garden eel | garden eel @ as au
Seahorse = Lined seahorse | seahorse, sea horse @ na
Leafy seadragon | sea dragon, seadragon @ au
Weedy seadragon | sea dragon, seadragon @ au
Atlantic cod | cod @ eu na
Atlantic salmon | salmon @ eu na
Sockeye salmon | salmon @ na as
Rainbow trout | trout @ na
Brown trout | trout @ eu
Atlantic bluefin tuna | bluefin tuna, tuna @ oc
Swordfish @ oc
Sailfish = Atlantic sailfish | sailfish @ oc
Atlantic blue marlin | blue marlin, marlin @ oc
Mahi-mahi | dolphinfish, dorado @ oc
Atlantic herring | herring @ eu na
European anchovy | anchovy @ eu
Atlantic mackerel | mackerel @ eu na
European flounder | flounder @ eu
Atlantic halibut | halibut @ eu na
Common carp | carp @ eu as
Koi @ as
Northern pike | pike @ eu na
Perch = European perch | perch @ eu
Largemouth bass | bass @ na
Wels catfish | catfish @ eu
Channel catfish | catfish @ na
Red-bellied piranha | piranha @ sa
Arapaima | pirarucu @ sa
Electric eel @ sa
European eel | eel @ eu
Beluga sturgeon = Beluga (sturgeon) | sturgeon, beluga @ eu as
Alligator gar | gar @ na
Archerfish = Banded archerfish | archerfish @ as au
Mudskipper = Atlantic mudskipper | mudskipper @ af
Flying fish = Tropical two-wing flyingfish | flying fish, flyingfish @ oc
Anglerfish = Humpback anglerfish | anglerfish, angler fish @ oc
Blobfish = Psychrolutes marcidus @ au
Coelacanth = West Indian Ocean coelacanth | coelacanth @ af
Siamese fighting fish | betta, fighting fish @ as
Neon tetra | tetra @ sa
Guppy @ sa
Freshwater angelfish | angelfish @ sa
Discus = Discus (fish) | discus fish @ sa
Blind cave fish = Mexican tetra | cave fish, mexican tetra @ na
Lungfish = Australian lungfish | lungfish @ au
Barracuda = Great barracuda | barracuda @ oc
Grouper = Giant grouper | grouper @ as au
Atlantic wolffish | wolffish, wolf fish @ eu na
John Dory | dory @ eu
Sea lamprey | lamprey @ eu na
Hagfish = Atlantic hagfish | hagfish @ eu na
`,
  shellfish: `
Red king crab | king crab, crab @ na as
Coconut crab | robber crab, crab @ as au
Japanese spider crab | spider crab, crab @ as
Fiddler crab = Uca pugilator | fiddler crab, crab @ na
Hermit crab = Common hermit crab | hermit crab @ eu
Blue crab = Callinectes sapidus | blue crab, crab @ na
Edible crab | brown crab, crab @ eu
Christmas Island red crab | red crab, crab @ au
Horseshoe crab = Atlantic horseshoe crab | horseshoe crab @ na
Ghost crab = Atlantic ghost crab | ghost crab, crab @ na
Sally Lightfoot crab | crab @ sa
American lobster | lobster @ na
European lobster | lobster @ eu
Caribbean spiny lobster | spiny lobster, rock lobster, lobster @ na
Slipper lobster = Scyllarides latus | slipper lobster @ eu
Peacock mantis shrimp | mantis shrimp @ as au
Antarctic krill | krill @ po
Whiteleg shrimp | shrimp, prawn @ na sa
Crayfish = Signal crayfish | crayfish, crawfish @ na eu
Giant clam | clam @ as au
Pacific oyster | oyster @ as
Blue mussel | mussel @ eu na
Great scallop | scallop @ eu
Common whelk | whelk @ eu
Queen conch | conch @ na
Abalone = Red abalone | abalone @ na
Chambered nautilus | nautilus @ as au
Gooseneck barnacle = Goose barnacle | barnacle @ eu
Common periwinkle | periwinkle, winkle @ eu
Common limpet | limpet @ eu
`,
  "soft-sea": `
Common octopus | octopus @ eu oc
Giant Pacific octopus | octopus @ na as
Blue-ringed octopus = Greater blue-ringed octopus | blue-ringed octopus @ as au
Mimic octopus | octopus @ as
Dumbo octopus = Grimpoteuthis | dumbo octopus @ oc
Common cuttlefish | cuttlefish @ eu
Flamboyant cuttlefish | cuttlefish @ as au
Giant squid | squid @ oc
Humboldt squid | squid @ sa
Vampire squid @ oc
Moon jellyfish | jellyfish @ oc
Lion's mane jellyfish | jellyfish @ po eu na
Portuguese man o' war | man o war, bluebottle @ oc
Box jellyfish = Chironex fleckeri | box jellyfish, sea wasp @ au
Upside-down jellyfish = Cassiopea | upside-down jellyfish, jellyfish @ na
Crown-of-thorns starfish | starfish, sea star @ as au
Common starfish | starfish, sea star @ eu
Chocolate chip sea star | starfish, sea star @ as au
Purple sea urchin = Strongylocentrotus purpuratus | sea urchin, urchin @ na
Sea cucumber = Holothuria | sea cucumber @ oc
Sea anemone = Magnificent sea anemone | sea anemone, anemone @ as au
Brain coral = Grooved brain coral | brain coral, coral @ na
Staghorn coral | coral @ na
Sea pen | sea pen @ eu
Nudibranch = Spanish shawl | nudibranch, sea slug @ na
Sea butterfly = Clione limacina | sea angel @ po
Barrel sponge = Xestospongia muta | sponge @ na
Comb jelly = Sea gooseberry | comb jelly, ctenophore @ oc
Sea pig = Scotoplanes | sea pig @ oc
Sea hare = Aplysia | sea hare @ oc
`,
  snakes: `
King cobra | cobra @ as
Indian cobra | cobra @ as
Black mamba | mamba @ af
Green mamba = Eastern green mamba | green mamba, mamba @ af
Inland taipan | taipan @ au
Eastern brown snake | brown snake @ au
Western diamondback rattlesnake | rattlesnake, rattler @ na
Sidewinder = Crotalus cerastes | rattlesnake @ na
Gaboon viper | viper @ af
Puff adder | adder @ af
European adder = Common European adder | adder, viper @ eu
Russell's viper | viper @ as
Eyelash viper | viper @ na sa
Fer-de-lance = Bothrops asper | fer-de-lance, terciopelo @ na sa
Green anaconda | anaconda @ sa
Reticulated python | python @ as
Burmese python | python @ as
Ball python | royal python, python @ af
Boa constrictor | boa @ na sa
Emerald tree boa | tree boa, boa @ sa
Green tree python | python @ au
Corn snake @ na
Milk snake = Milksnake | milk snake @ na
Coral snake = Eastern coral snake | coral snake @ na
Grass snake | snake @ eu
Garter snake = Common garter snake | garter snake @ na
Black rat snake = Western rat snake | rat snake @ na
Hognose snake = Eastern hognose snake | hognose snake @ na
Sea snake = Yellow-bellied sea snake | sea snake @ oc
Banded krait | krait @ as
Paradise tree snake | flying snake @ as
Rough green snake | green snake @ na
Vine snake = Oxybelis fulgidus | vine snake @ na sa
Spitting cobra = Mozambique spitting cobra | spitting cobra, cobra @ af
Boomslang @ af
Rhinoceros viper | viper @ af
`,
  lizards: `
Komodo dragon @ as
Green iguana | iguana @ na sa
Marine iguana | iguana @ sa
Rhinoceros iguana | iguana @ na
Veiled chameleon | chameleon @ as
Panther chameleon | chameleon @ af
Jackson's chameleon | chameleon @ af
Frilled-neck lizard | frilled lizard, frilled dragon @ au
Thorny devil @ au
Central bearded dragon | bearded dragon @ au
Gila monster @ na
Mexican beaded lizard | beaded lizard @ na
Tokay gecko | gecko @ as
Leopard gecko | gecko @ as
Crested gecko | gecko @ au
Satanic leaf-tailed gecko | leaf-tailed gecko, gecko @ af
Day gecko = Madagascar giant day gecko | day gecko, gecko @ af
Green anole | anole @ na
Common basilisk | basilisk, jesus lizard @ na sa
Plumed basilisk | basilisk @ na
Flying dragon = Draco (lizard) | flying lizard, draco @ as
Nile monitor | monitor lizard @ af
Asian water monitor | water monitor, monitor lizard @ as
Lace monitor | goanna @ au
Blue-tongued skink = Common blue-tongued skink | blue-tongued skink, bluetongue @ au
Shingleback lizard | shingleback, sleepy lizard @ au
Slow worm | slowworm @ eu
Sand lizard @ eu
Common wall lizard | wall lizard @ eu
Tuatara @ au
Horned lizard = Texas horned lizard | horned lizard, horned toad @ na
Chuckwalla = Common chuckwalla | chuckwalla @ na
Armadillo girdled lizard | armadillo lizard @ af
Collared lizard = Common collared lizard | collared lizard @ na
Agama = Common agama | agama @ af
Uromastyx = Moroccan spiny-tailed lizard | uromastyx @ af
`,
  turtles: `
Galápagos tortoise | galapagos tortoise, giant tortoise, tortoise @ sa
Aldabra giant tortoise | giant tortoise, tortoise @ af
Leopard tortoise | tortoise @ af
African spurred tortoise | sulcata tortoise, tortoise @ af
Hermann's tortoise | tortoise @ eu
Radiated tortoise | tortoise @ af
Indian star tortoise | star tortoise, tortoise @ as
Desert tortoise | tortoise @ na
Green sea turtle | sea turtle, turtle @ oc
Leatherback sea turtle | leatherback, sea turtle, turtle @ oc
Hawksbill sea turtle | hawksbill, sea turtle, turtle @ oc
Loggerhead sea turtle | loggerhead, sea turtle, turtle @ oc
Alligator snapping turtle | snapping turtle, turtle @ na
Common snapping turtle | snapping turtle, turtle @ na
Red-eared slider | slider, terrapin, turtle @ na
Painted turtle | turtle @ na
Box turtle = Eastern box turtle | box turtle, turtle @ na
Matamata | turtle @ sa
Pig-nosed turtle | turtle @ au
Chinese softshell turtle | softshell turtle, turtle @ as
Spiny softshell turtle | softshell turtle, turtle @ na
Diamondback terrapin | terrapin, turtle @ na
Eastern long-necked turtle | long-necked turtle, snake-necked turtle @ au
Pancake tortoise | tortoise @ af
`,
  crocodiles: `
Saltwater crocodile | saltie, crocodile, croc @ as au
Nile crocodile | crocodile, croc @ af
American alligator | alligator, gator @ na
Chinese alligator | alligator @ as
American crocodile | crocodile, croc @ na sa
Gharial | gavial @ as
Spectacled caiman | caiman, cayman @ sa na
Black caiman | caiman @ sa
Mugger crocodile | mugger, crocodile @ as
Dwarf crocodile | crocodile @ af
Freshwater crocodile | freshie, crocodile @ au
False gharial | tomistoma @ as
Cuban crocodile | crocodile @ na
Yacare caiman | caiman @ sa
`,
  amphibians: `
Red-eyed tree frog = Agalychnis callidryas | tree frog, frog @ na
Poison dart frog = Strawberry poison-dart frog | poison dart frog, poison frog, frog @ na
Golden poison frog | poison dart frog, poison frog, frog @ sa
Dyeing poison dart frog | poison dart frog, frog @ sa
American bullfrog | bullfrog, frog @ na
Common frog | frog @ eu
Goliath frog | frog @ af
Glass frog = Hyalinobatrachium valerioi | glass frog, frog @ na
Wallace's flying frog | flying frog, frog @ as
Tomato frog | frog @ af
Pacman frog = Argentine horned frog | pacman frog, horned frog, frog @ sa
African clawed frog | clawed frog, frog @ af
Australian green tree frog | white's tree frog, green tree frog, frog @ au
Budgett's frog | frog @ sa
Purple frog | frog @ as
Common toad | toad @ eu
Cane toad | toad @ sa na au
Natterjack toad | toad @ eu
Oriental fire-bellied toad | fire-bellied toad, toad @ as
Surinam toad | toad @ sa
Spadefoot toad = Scaphiopus holbrookii | spadefoot @ na
Axolotl @ na
Fire salamander | salamander @ eu
Tiger salamander | salamander @ na
Japanese giant salamander | giant salamander, salamander @ as
Chinese giant salamander | giant salamander, salamander @ as
Hellbender @ na
Great crested newt | newt @ eu
Eastern newt | newt, red eft @ na
Olm | proteus @ eu
Caecilian = Ringed caecilian | caecilian @ sa
Mudpuppy = Common mudpuppy | mudpuppy @ na
`,
  butterflies: `
Monarch butterfly | monarch, butterfly @ na
Blue morpho = Morpho menelaus | blue morpho, morpho @ sa
Swallowtail = Old World swallowtail | swallowtail @ eu as
Eastern tiger swallowtail | tiger swallowtail, swallowtail @ na
Peacock butterfly = Aglais io | peacock butterfly @ eu as
Red admiral = Vanessa atalanta | admiral @ eu na
Painted lady = Vanessa cardui | painted lady @ eu af as na
Small tortoiseshell | tortoiseshell @ eu as
Common brimstone | brimstone @ eu
Large white | cabbage white, cabbage butterfly @ eu
Orange tip = Anthocharis cardamines | orange-tip @ eu
Common blue | blue butterfly @ eu
Glasswing butterfly | glasswing @ na sa
Queen Alexandra's birdwing | birdwing @ au
Cairns birdwing | birdwing @ au
Ulysses butterfly | blue mountain swallowtail @ au
Owl butterfly = Caligo eurilochus | owl butterfly @ sa
Zebra longwing | zebra butterfly @ na sa
Atlas moth @ as
Luna moth @ na
Hummingbird hawk-moth | hummingbird moth @ eu as
Death's-head hawkmoth = African death's-head hawkmoth | death's-head moth @ af eu
Rosy maple moth @ na
Cecropia moth = Hyalophora cecropia | cecropia moth @ na
Polyphemus moth = Antheraea polyphemus | polyphemus moth @ na
Garden tiger moth | tiger moth @ eu as na
Cinnabar moth @ eu
Comet moth @ af
Peppered moth @ eu
Silkworm = Bombyx mori | silk moth, silkworm @ as
Io moth = Automeris io | io moth @ na
Madagascan sunset moth | sunset moth @ af
Poodle moth = Venezuelan poodle moth | poodle moth @ sa
`,
  beetles: `
Seven-spot ladybird | ladybird, ladybug, lady beetle @ eu as
Stag beetle = European stag beetle | stag beetle @ eu
Hercules beetle @ sa na
Goliath beetle = Goliathus goliatus | goliath beetle @ af
Rhinoceros beetle = Japanese rhinoceros beetle | rhinoceros beetle, rhino beetle @ as
Atlas beetle @ as
Dung beetle = Scarabaeus sacer | dung beetle, scarab @ af eu
Firefly = Common eastern firefly | firefly, lightning bug @ na
Glowworm = Lampyris noctiluca | glow-worm, glowworm @ eu
Colorado potato beetle | potato beetle @ na eu
Cockchafer = Common cockchafer | cockchafer, may bug, maybug @ eu
Japanese beetle @ as na
Giraffe weevil | weevil @ af
Bombardier beetle = Brachinus crepitans | bombardier beetle @ eu
Tiger beetle = Green tiger beetle | tiger beetle @ eu
Jewel beetle = Chrysochroa fulgidissima | jewel beetle @ as
Titan beetle @ sa
Diving beetle = Great diving beetle | diving beetle, water beetle @ eu
Rainbow stag beetle | stag beetle @ au
Longhorn beetle = Rosalia longicorn | longhorn beetle @ eu
Darkling beetle = Mealworm beetle | mealworm beetle, darkling beetle @ eu
Eyed click beetle = Alaus oculatus | click beetle @ na
Violin beetle @ as
Tortoise beetle = Charidotella sexpunctata | tortoise beetle, goldbug @ na
`,
  bees: `
Western honey bee | honey bee, honeybee, bee @ eu af
Buff-tailed bumblebee | bumblebee, bumble bee, bee @ eu
Carpenter bee = Violet carpenter bee | carpenter bee, bee @ eu
Orchid bee = Euglossa | orchid bee @ sa
Leafcutter bee = Megachile | leafcutter bee @ eu
Common wasp | wasp, yellowjacket @ eu
European hornet | hornet @ eu
Asian giant hornet | murder hornet, giant hornet, hornet @ as
Paper wasp = European paper wasp | paper wasp @ eu
Tarantula hawk = Pepsis | tarantula hawk wasp @ na sa
Mud dauber = Black and yellow mud dauber | mud dauber @ na
Velvet ant = Dasymutilla occidentalis | velvet ant, cow killer @ na
Weaver ant = Asian weaver ant | weaver ant @ as au
Leafcutter ant = Atta cephalotes | leafcutter ant, leaf-cutter ant @ sa
Army ant = Eciton burchellii | army ant @ sa
Bullet ant @ sa
Red imported fire ant | fire ant @ sa na
Honeypot ant = Myrmecocystus | honeypot ant, honey ant @ na au
Bulldog ant = Myrmecia gulosa | bulldog ant, bull ant @ au
Wood ant = Red wood ant | wood ant @ eu
Carpenter ant = Black carpenter ant | carpenter ant @ na
Sawfly = Giant woodwasp | horntail @ eu
`,
  spiders: `
Goliath birdeater | tarantula @ sa
Mexican red-knee tarantula = Brachypelma hamorii | tarantula @ na
Black widow = Southern black widow | black widow @ na
Redback spider | redback @ au
Brown recluse spider | brown recluse @ na
Sydney funnel-web spider | funnel-web spider, funnel web @ au
Huntsman spider = Heteropoda maxima | huntsman spider @ as
Wolf spider = Hogna carolinensis | wolf spider @ na
Peacock spider | jumping spider @ au
Regal jumping spider | jumping spider @ na
European garden spider | garden spider, cross spider @ eu
Wasp spider @ eu
Golden silk orb-weaver | golden orb weaver, banana spider @ na af as au
Spiny orb-weaver = Gasteracantha cancriformis | spiny orb weaver @ na
Crab spider = Goldenrod crab spider | crab spider @ na eu
Trapdoor spider = Ummidia | trapdoor spider @ na
Diving bell spider | water spider @ eu
Daddy long-legs spider = Pholcus phalangioides | cellar spider, daddy long legs @ eu
Ogre-faced spider = Deinopis | net-casting spider @ au
Brazilian wandering spider = Phoneutria | wandering spider, banana spider @ sa
Emperor scorpion | scorpion @ af
Deathstalker | scorpion @ af as
Arizona bark scorpion | bark scorpion, scorpion @ na
Whip scorpion = Giant vinegaroon | vinegaroon, whip scorpion @ na
Camel spider = Solifugae | camel spider, sun spider @ af as
Tick = Castor bean tick | tick @ eu
Harvestman = Phalangium opilio | harvestman, daddy longlegs @ eu
`,
  creepy: `
Dragonfly = Emperor dragonfly | dragonfly @ eu af
Damselfly = Banded demoiselle | damselfly, demoiselle @ eu
European mantis | praying mantis, mantis @ eu
Orchid mantis | mantis @ as
Ghost mantis | mantis @ af
Desert locust | locust @ af as
Lubber grasshopper = Romalea microptera | grasshopper @ na
Great green bush-cricket | bush cricket, katydid @ eu
House cricket | cricket @ eu
Mole cricket = European mole cricket | mole cricket @ eu
Stick insect = Extatosoma tiaratum | stick insect, stick bug, phasmid @ au
Leaf insect = Phyllium giganteum | leaf insect, leaf bug @ as
Cicada = Periodical cicada | cicada @ na
Lanternfly = Spotted lanternfly | lanternfly, lantern fly @ as
Aphid = Pea aphid | aphid, greenfly @ eu
Shield bug = Green shield bug | shield bug, stink bug @ eu
Water strider = Gerris lacustris | pond skater, water strider @ eu
Cockroach = American cockroach | cockroach, roach @ na
Madagascar hissing cockroach | hissing cockroach, cockroach @ af
Termite = Macrotermes | termite @ af
Earwig = Common earwig | earwig @ eu
Housefly | house fly, fly @ eu as na
Mosquito = Aedes aegypti | mosquito @ af
Crane fly = Tipula | crane fly, daddy long legs @ eu
Hoverfly = Marmalade hoverfly | hoverfly @ eu
Horsefly = Tabanus | horsefly, horse fly @ eu
Flea = Cat flea | flea @ eu
Silverfish @ eu
Antlion = Myrmeleon | antlion @ eu
Giant weta | weta @ au
Centipede = Giant desert centipede | centipede @ na
Millipede = Giant African millipede | millipede @ af
Woodlouse = Common woodlouse | woodlouse, pill bug, slater @ eu
Garden snail | snail @ eu
Roman snail | snail @ eu
Giant African land snail = Lissachatina fulica | african snail, snail @ af
Leopard slug | slug @ eu
Banana slug = Pacific banana slug | banana slug, slug @ na
Earthworm = Common earthworm | earthworm, worm @ eu
Leech = European medicinal leech | leech @ eu
Velvet worm = Peripatus | velvet worm @ sa
Tardigrade | water bear @ oc
`,
  pets: `
Dog | puppy @
Cat | kitten @
Rabbit = Domestic rabbit | bunny @
Golden hamster | hamster, syrian hamster @
Guinea pig | cavy @
Fancy mouse | mouse @
Fancy rat | rat @
Ferret @
Gerbil = Mongolian gerbil | domestic gerbil @
Pygmy hedgehog = Four-toed hedgehog | hedgehog, african pygmy hedgehog @
Goldfish @
Budgerigar | budgie, parakeet @
Cockatiel @
Canary = Domestic canary @
Zebra finch | finch @
`,
  farm: `
Cow = Cattle | cattle, bull, cows @
Highland cattle | highland cow, hairy coo @
Holstein Friesian cattle | holstein, friesian, cow @
Pig = Domestic pig | hog, swine @
Sheep = Domestic sheep | ewe, ram @
Goat = Domestic goat @
Horse | pony, stallion, mare @
Shetland pony | pony @
Donkey | ass, burro @
Mule @
Chicken | hen, rooster, cockerel @
Duck = Domestic duck @
Goose = Domestic goose @
Turkey = Domestic turkey @
Llama @
Alpaca @
Zebu | brahman cattle @
Silkie = Silkie (chicken) | silkie chicken @
Indian Runner duck | runner duck, duck @
Angora rabbit | rabbit @
Pot-bellied pig = Vietnamese Pot-bellied | pot belly pig, pig @
Jacob sheep | sheep @
Pygmy goat | goat @
Belted Galloway | beltie, cow @
`,
  "dog-breeds": `
Labrador Retriever | labrador, lab
Golden Retriever | golden
German Shepherd | alsatian, german shepherd dog
French Bulldog | frenchie
Bulldog | english bulldog, british bulldog
Poodle | standard poodle
Beagle
Rottweiler | rottie
Dachshund | sausage dog, wiener dog
Yorkshire Terrier | yorkie
Boxer = Boxer (dog)
Pembroke Welsh Corgi | corgi
Siberian Husky | husky
Great Dane
Doberman Pinscher | doberman, dobermann
Shih Tzu
Pug
Chihuahua = Chihuahua (dog)
Border Collie | collie
Rough Collie | collie, lassie dog
Shetland Sheepdog | sheltie
Australian Shepherd | aussie
Bernese Mountain Dog | berner
Cavalier King Charles Spaniel | cavalier, king charles spaniel
English Cocker Spaniel | cocker spaniel
Pomeranian = Pomeranian (dog) | pom
Maltese = Maltese dog
Bichon Frisé | bichon frise, bichon
Shiba Inu | shiba
Akita = Akita (dog) | akita inu
Chow Chow | chow
Shar Pei | sharpei
Dalmatian = Dalmatian (dog)
Saint Bernard = Saint Bernard (dog) | st bernard
Newfoundland = Newfoundland dog | newfie
Great Pyrenees | pyrenean mountain dog
Alaskan Malamute | malamute
Samoyed = Samoyed (dog)
Bloodhound
Basset Hound | basset
Greyhound
Whippet
Italian Greyhound
Afghan Hound
Saluki
Irish Wolfhound
Scottish Deerhound | deerhound
Weimaraner
Vizsla
Rhodesian Ridgeback | ridgeback
Bull Terrier | english bull terrier
Staffordshire Bull Terrier | staffy, staffie
American Pit Bull Terrier | pit bull, pitbull
Jack Russell Terrier | jack russell
West Highland White Terrier | westie
Scottish Terrier | scottie
Miniature Schnauzer | schnauzer
Boston Terrier
Bedlington Terrier
Airedale Terrier | airedale
Papillon = Papillon dog
Pekingese | peke
Lhasa Apso
Chinese Crested Dog | chinese crested
Xoloitzcuintle | xolo, mexican hairless dog
Basenji
Old English Sheepdog
Komondor
Puli = Puli (dog)
Bearded Collie | beardie
Cane Corso
English Mastiff | mastiff
Bullmastiff
Neapolitan Mastiff
Tibetan Mastiff
Leonberger
Borzoi
Korean Jindo | jindo
Shikoku = Shikoku dog
Keeshond
Norwegian Elkhound | elkhound
Brittany = Brittany dog | brittany spaniel
English Springer Spaniel | springer spaniel, springer
Cockapoo
Labradoodle
Belgian Malinois | malinois
`,
  "cat-breeds": `
Persian cat | persian
Siamese cat | siamese
Maine Coon
Bengal cat | bengal
Sphynx cat | sphynx, hairless cat
Ragdoll
British Shorthair
Scottish Fold
Russian Blue
Abyssinian cat | abyssinian
Norwegian Forest cat | norwegian forest
Birman
Devon Rex
Cornish Rex
Exotic Shorthair | exotic
American Shorthair
Oriental Shorthair | oriental
Savannah cat | savannah
Turkish Angora | angora
Turkish Van
Burmese cat | burmese
Himalayan cat | himalayan
Egyptian Mau
Manx cat | manx
Japanese Bobtail
Siberian cat | siberian
Somali cat | somali
Tonkinese cat | tonkinese
Ocicat
Munchkin cat | munchkin
Selkirk Rex
LaPerm
Chartreux
Balinese cat | balinese
Toyger
`,
};

export type RosterEntry = {
  /** English Wikipedia title: how the importer finds it on Wikidata. */
  title: string;
  name: string;
  aliases: string[];
  category: string;
  regions: RegionId[];
};

/** The roster as entries, in category order. Lines starting with "#" are comments. */
export function rosterEntries(): RosterEntry[] {
  const out: RosterEntry[] = [];
  for (const c of CATEGORIES) {
    for (const raw of (ROSTER[c.id] ?? "").split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const [main, regionPart = ""] = line.split("@");
      const [head, aliasPart = ""] = main.split("|");
      const parts = head.split("=").map((s) => s.trim());
      const title = parts.at(-1)!;
      const shown = parts.length > 1 ? parts[0] : "";
      out.push({
        title,
        name: shown || title.replace(/\s*\(.*?\)\s*/g, "").trim(),
        aliases: aliasPart
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        category: c.id,
        regions: regionPart.split(/\s+/).filter(Boolean) as RegionId[],
      });
    }
  }
  return out;
}
