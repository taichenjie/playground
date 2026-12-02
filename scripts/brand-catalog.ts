/*
 * The Guess the Brand list: brands by category (sports teams come from their
 * leagues instead, see LEAGUES in src/features/brand/categories.ts).
 *
 * An entry is "Name|another name|another@Wikipedia title": the first name is
 * the answer shown, the others are also accepted (nicknames, short forms),
 * and the English Wikipedia title (when it isn't the name itself) is how
 * `npm run brands:import` finds the brand on Wikidata. The importer reports
 * any title it can't find.
 *
 * No alcohol or tobacco brands (cj, 2026-12-02). Logos only from Commons.
 */

export const IMPORT_FILE = "src/features/brand/brands.json";

export const CATALOG: Record<string, string> = {
  snacks: `Kit Kat|KitKat; Oreo; Pringles; Doritos; Lay's|Lays@Lay's; Cheetos; M&M's|M&Ms|M and Ms@M&M's; Snickers; Mars@Mars (chocolate bar); Twix; Toblerone; Nutella;
    Ferrero Rocher; Kinder Surprise|Kinder egg|Kinder@Kinder Surprise; Haribo; Skittles; Hershey's|Hersheys@The Hershey Company; Reese's|Reeses@Reese's Peanut Butter Cups; Cadbury;
    Milka; Lindt|Lindt & Sprüngli@Lindt & Sprüngli; Pocky; Hello Panda; Chupa Chups; Mentos; Tic Tac; Ritz@Ritz Crackers; Jell-O|Jello@Jell-O; Kellogg's|Kelloggs@Kellogg's;
    Pop-Tarts|Pop Tarts@Pop-Tarts; Lotte; Meiji@Meiji (company); Calbee; Glico@Ezaki Glico; Hi-Chew|Hi Chew@Hi-Chew; Yan Yan; Twisties;
    Tim Tam|TimTam@Tim Tam; Maltesers; Smarties; Ben & Jerry's|Ben and Jerry's@Ben & Jerry's; Häagen-Dazs|Haagen Dazs@Häagen-Dazs; Magnum@Magnum (ice cream); Walls|Wall's@Wall's (ice cream)`,
  "soft-drinks": `Coca-Cola|Coke|Coca Cola@Coca-Cola; Pepsi; Sprite@Sprite (drink); Fanta; 7 Up|7Up|Seven Up@7 Up; Dr Pepper; Mountain Dew|Mtn Dew@Mountain Dew; Red Bull@Red Bull (drink);
    Monster Energy|Monster@Monster Energy; Gatorade; Powerade; Schweppes; Lipton; Pocari Sweat; Yakult; Milo@Milo (drink); Ovaltine; Ribena; Lucozade; Tropicana@Tropicana Products;
    Minute Maid; Evian; Perrier@Perrier (mineral water); San Pellegrino|S.Pellegrino|Pellegrino@Sanpellegrino; Volvic@Volvic (mineral water); Calpis; Vitasoy; Yeo's|Yeos@Yeo Hiap Seng;
    Snapple; Capri-Sun|Capri Sun@Capri-Sun; Nesquik; Vitamin Water|VitaminWater@Vitaminwater; F&N@Fraser and Neave; Bundaberg@Bundaberg Brewed Drinks; Irn-Bru|Irn Bru@Irn-Bru`,
  coffee: `Starbucks; Nescafé|Nescafe@Nescafé; Nespresso; Lavazza; illy|Illy@Illy (company); Costa Coffee|Costa@Costa Coffee; Tim Hortons; Dunkin'|Dunkin Donuts|Dunkin@Dunkin' Donuts;
    Twinings; Tetley; Lipton Tea@Lipton; Dilmah; Ito En; Gong Cha; Chatime; Tiger Sugar; Coffee Bean|The Coffee Bean & Tea Leaf@The Coffee Bean & Tea Leaf; Peet's Coffee|Peet's@Peet's Coffee;
    Maxwell House; Folgers; Douwe Egberts; Jacobs@Jacobs (coffee); Tchibo; Tim Horton's@Tim Hortons; Luckin Coffee|Luckin; Ya Kun Kaya Toast|Ya Kun;
     Pret A Manger|Pret@Pret a Manger; Caffè Nero|Caffe Nero@Caffè Nero; Blue Bottle Coffee|Blue Bottle@Blue Bottle Coffee; Doutor@Doutor Coffee;
    Mixue@Mixue Ice Cream & Tea; Heytea; Boh Tea@BOH Plantations`,
  "fast-food": `McDonald's|McDonalds|Maccas|Mickey D's@McDonald's; Burger King; KFC|Kentucky Fried Chicken@KFC; Subway@Subway (restaurant); Pizza Hut; Domino's|Dominos@Domino's;
    Wendy's|Wendys@Wendy's; Taco Bell; Popeyes; Chick-fil-A|Chick fil A@Chick-fil-A; Five Guys; Shake Shack; In-N-Out Burger|In-N-Out|In N Out@In-N-Out Burger; Jollibee;
    MOS Burger; Lotteria; Yoshinoya; Sukiya; CoCo Ichibanya|CoCo Ichi@Ichibanya; Texas Chicken|Church's@Church's Texas Chicken;
    Nando's|Nandos@Nando's; Papa John's|Papa Johns@Papa John's; Dairy Queen; Arby's|Arbys@Arby's; Sonic Drive-In|Sonic@Sonic Drive-In; Chipotle@Chipotle Mexican Grill; Panda Express;
    Krispy Kreme; Baskin-Robbins|Baskin Robbins@Baskin-Robbins; Carl's Jr.|Carl's Jr|Carls Jr@Carl's Jr.; Jack in the Box; Little Caesars; Tim Ho Wan; Din Tai Fung; Old Chang Kee;
    Hardee's|Hardees@Hardee's; Max Burgers@Max Hamburgers; Wingstop; Pret@Pret a Manger; Greggs; Mister Donut; Bonchon@Bonchon Chicken`,
  pantry: `Maggi; Nissin|Cup Noodles|Cup Noodle@Nissin Foods; Indomie; Shin Ramyun|Shin Ramen@Shin Ramyun; Nongshim; Samyang|Buldak@Samyang Foods; Mama@Mama (instant noodle);
    Heinz@Heinz; Kikkoman; Lee Kum Kee; Sriracha|Huy Fong@Huy Fong Foods; Tabasco@Tabasco sauce; Kewpie@Kewpie (company); Hellmann's|Hellmanns|Best Foods@Hellmann's and Best Foods;
    Knorr; Campbell's|Campbells@Campbell Soup Company; Kraft@Kraft Foods; Barilla@Barilla Group; Uncle Ben's|Ben's Original@Ben's Original; Quaker@Quaker Oats Company; Nestlé|Nestle@Nestlé;
    Marmite; Vegemite; Lao Gan Ma; Ajinomoto; Mae Ploy; Nutella@Nutella; Skippy@Skippy (peanut butter); Jif@Jif (peanut butter); Philadelphia@Philadelphia (cream cheese);
    Laughing Cow|La vache qui rit|The Laughing Cow@The Laughing Cow; Del Monte@Del Monte Foods; Old El Paso; Prego@Prego (sauce); Bisto; Ottogi; CJ CheilJedang|CJ@CJ CheilJedang; Spam@Spam (food)`,

  sportswear: `Nike@Nike, Inc.; Adidas; Puma@Puma (brand); Reebok; Under Armour; New Balance; Asics|ASICS@ASICS; Converse@Converse (shoe company); Vans; Fila@Fila (company); Skechers;
    Lululemon|Lululemon Athletica@Lululemon Athletica; Mizuno@Mizuno Corporation; Yonex; Li-Ning|Li Ning@Li-Ning (company); Anta@Anta Sports; Umbro; Kappa@Kappa (company); Le Coq Sportif;
    Champion@Champion (sportswear); The North Face|North Face@The North Face; Patagonia@Patagonia, Inc.; Columbia Sportswear|Columbia@Columbia Sportswear; Salomon@Salomon Group;
    Hoka|Hoka One One@Hoka One One; On Running|On@On (company); Speedo; Arena@Arena (company); Wilson@Wilson Sporting Goods; Spalding@Spalding (company); Jordan|Air Jordan@Air Jordan;
    Dr. Martens|Doc Martens|Dr Martens@Dr. Martens; Timberland@Timberland (company); Crocs; Birkenstock; Onitsuka Tiger; Decathlon@Decathlon (retailer); Hummel@Hummel International;
    Diadora; Lotto@Lotto Sport Italia; Ellesse; Kelme`,
  luxury: `Louis Vuitton|LV@Louis Vuitton; Gucci; Chanel; Hermès|Hermes@Hermès; Prada; Dior|Christian Dior@Dior; Versace; Burberry; Fendi; Balenciaga; Givenchy; Saint Laurent|YSL|Yves Saint Laurent@Yves Saint Laurent (brand);
    Valentino@Valentino (fashion house); Dolce & Gabbana|Dolce and Gabbana|D&G@Dolce & Gabbana; Armani|Giorgio Armani@Giorgio Armani S.p.A.; Bottega Veneta; Celine@Celine (brand);
    Loewe@Loewe (fashion brand); Moncler; Off-White@Off-White (company); Tiffany & Co.|Tiffany|Tiffany and Co@Tiffany & Co.; Cartier@Cartier (jeweler); Bulgari|Bvlgari@Bulgari;
    Montblanc@Montblanc (company); Coach@Coach New York; Michael Kors; Kate Spade@Kate Spade New York; Ralph Lauren@Ralph Lauren Corporation; Tommy Hilfiger@Tommy Hilfiger (company);
    Calvin Klein@Calvin Klein (fashion house); Hugo Boss; Lacoste; Swarovski; Pandora@Pandora (jewelry); Miu Miu; Alexander McQueen@Alexander McQueen (brand); Goyard; Rimowa;
    Supreme@Supreme (brand); Bape|A Bathing Ape@A Bathing Ape; Stone Island`,
  "high-street": `Zara@Zara (retailer); H&M|H and M@H&M; Uniqlo; Gap@Gap Inc.; Forever 21; Mango@Mango (retailer); Primark; Topshop; Levi's|Levis@Levi Strauss & Co.; Abercrombie & Fitch|Abercrombie@Abercrombie & Fitch;
    Hollister@Hollister Co.; American Eagle|American Eagle Outfitters@American Eagle Outfitters; Bershka; Pull&Bear|Pull and Bear@Pull&Bear; Massimo Dutti; Stradivarius@Stradivarius (clothing brand);
    Muji; GU@GU (retailer); Shein; Charles & Keith|Charles and Keith@Charles & Keith; Cotton On@Cotton On Group; Giordano@Giordano International; Bossini;
    Superdry; Guess@Guess (clothing); Diesel@Diesel (brand); Benetton|United Colors of Benetton@Benetton Group; Old Navy; Banana Republic; Ralph Lauren Polo@Ralph Lauren Corporation;
    Wrangler@Wrangler (jeans); Lee@Lee (jeans); Fred Perry; Ted Baker; Marks & Spencer|M&S|Marks and Spencer@Marks & Spencer; Next@Next plc; Urban Outfitters; Desigual`,
  watches: `Rolex; Omega@Omega SA; Tag Heuer|TAG Heuer@TAG Heuer; Casio; G-Shock|G Shock@G-Shock; Seiko; Citizen@Citizen Watch; Swatch; Tissot; Patek Philippe|Patek@Patek Philippe;
    Audemars Piguet|AP@Audemars Piguet; Breitling@Breitling SA; Cartier watches@Cartier (jeweler); Longines; Tudor@Tudor (watch company); Hublot; IWC|IWC Schaffhausen@IWC Schaffhausen;
    Panerai; Richard Mille; Vacheron Constantin; Jaeger-LeCoultre|Jaeger LeCoultre@Jaeger-LeCoultre; Zenith@Zenith (watchmaker); Hamilton@Hamilton Watch Company; Fossil@Fossil Group;
    Timex@Timex Group USA; Daniel Wellington; Orient@Orient Watch; Grand Seiko; Rado@Rado (watch); Bulova; Garmin; Fitbit; Mido@Mido (watch); Oris; Movado; Raymond Weil;
    Victorinox; Frédérique Constant|Frederique Constant@Frédérique Constant; Nomos Glashütte|Nomos@Nomos Glashütte; A. Lange & Söhne|Lange@A. Lange & Söhne`,
  beauty: `L'Oréal|Loreal|L'Oreal@L'Oréal; Maybelline; MAC|M.A.C@MAC Cosmetics; Estée Lauder|Estee Lauder@Estée Lauder Companies; Clinique; Lancôme|Lancome@Lancôme; Shiseido; SK-II|SK II@SK-II;
    Sulwhasoo; Innisfree; Laneige; Etude House|Etude@Etude House; The Face Shop; Nivea; Dove@Dove (brand); Olay; Neutrogena; Garnier; Pantene; Head & Shoulders|Head and Shoulders@Head & Shoulders;
    Gillette; Colgate@Colgate (toothpaste); Oral-B|Oral B@Oral-B; Sephora; The Body Shop; Lush@Lush (company); Kiehl's|Kiehls@Kiehl's; Clarins; Benefit Cosmetics|Benefit@Benefit Cosmetics;
    NARS@NARS Cosmetics; Fenty Beauty|Fenty@Fenty Beauty; Rimmel; Revlon; Max Factor; Bioré|Biore@Bioré; Hada Labo; Cetaphil; CeraVe; Vaseline; Johnson's|Johnson's Baby@Johnson's Baby;
    Aesop@Aesop (brand); Sunsilk; Rexona|Degree|Sure@Rexona; Axe|Lynx@Axe (brand); Watsons@A.S. Watson Group; Guardian@Guardian Health & Beauty`,

  computers: `Apple|Apple Inc@Apple Inc.; Samsung@Samsung Electronics; Huawei; Xiaomi; Oppo; Vivo@Vivo (technology company); OnePlus; Google Pixel|Pixel@Pixel (smartphone); Nokia; Motorola@Motorola Mobility;
    Sony@Sony Group Corporation; Lenovo; HP|Hewlett-Packard@HP Inc.; Dell@Dell Technologies; Acer@Acer Inc.; Asus|ASUS@Asus; Microsoft; Intel; AMD@AMD; Nvidia|NVIDIA@Nvidia; IBM;
    Logitech; Razer@Razer Inc.; Alienware; BlackBerry@BlackBerry Limited; Realme; Honor@Honor (brand); LG@LG Electronics; HTC; ZTE; Toshiba; Fujitsu; MSI@Micro-Star International;
    Corsair@Corsair Gaming; Western Digital; Seagate@Seagate Technology; SanDisk; Kingston@Kingston Technology; Qualcomm; Canon@Canon Inc.; Epson@Seiko Epson; Brother@Brother Industries`,
  gaming: `PlayStation; Xbox; Nintendo; Sega; Atari; Bandai Namco|Namco@Bandai Namco Entertainment; Capcom; Square Enix; Konami; Ubisoft; Electronic Arts|EA@Electronic Arts; Activision;
    Blizzard|Blizzard Entertainment@Blizzard Entertainment; Rockstar Games|Rockstar@Rockstar Games; Riot Games|Riot@Riot Games; Epic Games|Epic@Epic Games; Valve|Valve Corporation@Valve Corporation;
    Steam@Steam (service); Twitch@Twitch (service); Discord; Roblox|Roblox Corporation@Roblox Corporation; Mojang|Mojang Studios@Mojang Studios; Nexon; NCSoft|NC Soft@NCSoft; Krafton; Tencent;
    NetEase; miHoYo|HoYoverse@MiHoYo; Garena; Sea Limited|Sea@Sea Ltd; Bethesda|Bethesda Softworks@Bethesda Softworks; SNK@SNK (company); Taito; Koei Tecmo; Level-5|Level 5@Level-5 (company);
    FromSoftware|From Software@FromSoftware; CD Projekt|CD Projekt Red@CD Projekt; Supercell@Supercell (company); King@King (company); Rovio@Rovio Entertainment; Turtle Beach@Turtle Beach Corporation;
    SteelSeries; HyperX`,
  apps: `Google; YouTube; Facebook; Instagram; WhatsApp; TikTok; Twitter|X@Twitter; Snapchat; Pinterest; LinkedIn; Reddit; Spotify; Netflix; Amazon@Amazon (company); eBay; Wikipedia;
    Telegram@Telegram (software); WeChat; LINE@Line (software); KakaoTalk|Kakao@KakaoTalk; Zoom@Zoom Video Communications; Skype; Uber; Grab@Grab Holdings; Gojek; Airbnb; Booking.com|Booking;
    Shopee; Lazada@Lazada Group; Alibaba@Alibaba Group; Taobao; Weibo@Sina Weibo; Baidu; Yahoo!|Yahoo@Yahoo!; Firefox@Firefox; Dropbox; Slack@Slack (software); Tinder@Tinder (app); Duolingo;
    Canva; Shazam@Shazam (application); SoundCloud; Tripadvisor|Trip Advisor@Tripadvisor; Naver; Mozilla; Android@Android (operating system); Windows@Microsoft Windows; Chrome@Google Chrome`,
  electronics: `Panasonic; Sharp@Sharp Corporation; Philips; Bosch@Robert Bosch GmbH; Siemens; Dyson@Dyson (company); Miele; Electrolux; Whirlpool@Whirlpool Corporation; Hitachi; Mitsubishi Electric;
    Daikin; Haier; Hisense; TCL@TCL Technology; Midea@Midea Group; Bose@Bose Corporation; JBL; Beats|Beats by Dre@Beats Electronics; Sennheiser; Bang & Olufsen|B&O@Bang & Olufsen; Marshall@Marshall Amplification;
    GoPro; DJI; Nikon; Fujifilm; Olympus@Olympus Corporation; Leica@Leica Camera; Polaroid@Polaroid Corporation; Kodak; Tefal; Kenwood@Kenwood Limited; KitchenAid; Nespresso machines@Nespresso;
    Black & Decker|Black and Decker@Black & Decker; Makita; Braun@Braun (company); Pioneer@Pioneer Corporation; Yamaha@Yamaha Corporation; Roland@Roland Corporation; Xiaomi Mi@Xiaomi;
    Anker@Anker Innovations; Zojirushi; Tiger Corporation|Tiger@Tiger Corporation; Cuckoo@Cuckoo Electronics`,

  cars: `Toyota; Honda; Nissan; Mazda; Subaru; Mitsubishi Motors|Mitsubishi@Mitsubishi Motors; Suzuki; Lexus; Hyundai@Hyundai Motor Company; Kia; Genesis@Genesis Motor; Ford@Ford Motor Company;
    Chevrolet|Chevy@Chevrolet; Tesla|Tesla Motors@Tesla, Inc.; Jeep; Dodge; Cadillac; Chrysler; Buick; GMC@GMC (automobile); Lincoln@Lincoln Motor Company; BMW; Mercedes-Benz|Mercedes|Benz@Mercedes-Benz;
    Audi; Volkswagen|VW@Volkswagen; Porsche; Opel; Ferrari; Lamborghini; Maserati; Alfa Romeo; Fiat|FIAT@Fiat Automobiles; Peugeot; Renault; Citroën|Citroen@Citroën; Volvo@Volvo Cars; Skoda|Škoda@Škoda Auto;
    SEAT@SEAT; Mini@Mini (marque); Rolls-Royce|Rolls Royce@Rolls-Royce Motor Cars; Bentley; Aston Martin; Jaguar@Jaguar Cars; Land Rover; McLaren@McLaren Automotive; Bugatti@Bugatti Automobiles;
    Lotus@Lotus Cars; BYD@BYD Auto; Geely; Proton@Proton Holdings; Perodua; Tata Motors|Tata; Mahindra@Mahindra & Mahindra; Polestar; Rivian; Infiniti; Acura`,
  motorbikes: `Harley-Davidson|Harley@Harley-Davidson; Ducati; Yamaha Motor|Yamaha@Yamaha Motor Company; Honda motorcycles@Honda; Kawasaki@Kawasaki Motorcycle & Engine Company; Suzuki motorcycles@Suzuki;
    KTM; Triumph@Triumph Motorcycles Ltd; Vespa; Piaggio; Aprilia; MV Agusta; Royal Enfield; Indian@Indian Motorcycle; BMW Motorrad; Husqvarna@Husqvarna Motorcycles; Moto Guzzi; Benelli;
    Bajaj@Bajaj Auto; Hero@Hero MotoCorp; TVS@TVS Motor Company; Kymco; SYM@Sanyang Motor; Modenas; Gogoro; Segway@Segway Inc.; Brompton@Brompton Bicycle; Giant@Giant Manufacturing;
    Trek@Trek Bicycle Corporation; Specialized@Specialized Bicycle Components; Cannondale; Shimano; Schwinn@Schwinn Bicycle Company; Raleigh@Raleigh Bicycle Company; Bianchi@Bianchi (company);
    Pinarello; Cervélo|Cervelo@Cervélo; Merida@Merida Bikes; Colnago`,
  airlines: `Singapore Airlines|SIA@Singapore Airlines; Emirates@Emirates (airline); Qatar Airways; Cathay Pacific; Japan Airlines|JAL@Japan Airlines; All Nippon Airways|ANA@All Nippon Airways;
    Korean Air; Asiana Airlines|Asiana@Asiana Airlines; Thai Airways|Thai@Thai Airways; Malaysia Airlines|MAS@Malaysia Airlines; Garuda Indonesia|Garuda@Garuda Indonesia; Vietnam Airlines;
    Philippine Airlines|PAL@Philippine Airlines; AirAsia; Scoot@Scoot (airline); Jetstar@Jetstar Airways; Qantas; Air New Zealand; British Airways|BA@British Airways; Lufthansa; Air France;
    KLM; Turkish Airlines; Etihad|Etihad Airways@Etihad Airways; Swiss|Swiss International Air Lines@Swiss International Air Lines; Iberia@Iberia (airline); ITA Airways|Alitalia@ITA Airways;
    Ryanair; easyJet|EasyJet@EasyJet; Virgin Atlantic; Delta|Delta Air Lines@Delta Air Lines; United Airlines|United@United Airlines; American Airlines; Southwest Airlines|Southwest@Southwest Airlines;
    Air Canada; Air China; China Airlines; EVA Air; Finnair; SAS@Scandinavian Airlines; Aeroflot; Air India; Cebu Pacific; VietJet Air|Vietjet@VietJet Air`,
  hotels: `Marriott|Marriott International@Marriott International; Hilton|Hilton Hotels@Hilton Hotels & Resorts; Hyatt; InterContinental|IHG@InterContinental; Holiday Inn; Sheraton@Sheraton Hotels and Resorts;
    Westin@Westin Hotels & Resorts; Four Seasons@Four Seasons Hotels and Resorts; Ritz-Carlton|Ritz Carlton@The Ritz-Carlton Hotel Company; Shangri-La|Shangri La@Shangri-La Hotels and Resorts;
    Mandarin Oriental@Mandarin Oriental Hotel Group; Raffles@Raffles Hotels & Resorts; Accor; Novotel; Ibis@Ibis (hotel); Sofitel; Mercure@Mercure (hotel); Fairmont@Fairmont Hotels and Resorts;
    Best Western; Radisson@Radisson Hotels; Wyndham@Wyndham Hotels & Resorts; Ramada; Days Inn; Motel 6; Hampton Inn|Hampton@Hampton by Hilton; Courtyard|Courtyard by Marriott@Courtyard by Marriott;
    W Hotels|W@W Hotels; St. Regis|St Regis@St. Regis Hotels & Resorts; Waldorf Astoria@Waldorf Astoria Hotels & Resorts; Aman@Aman Resorts; Banyan Tree@Banyan Tree Holdings; Peninsula|The Peninsula@The Peninsula Hotels;
    Kempinski; Toyoko Inn; APA Hotel|APA@APA Group; Lotte Hotel; Marina Bay Sands; Club Med; Airbnb@Airbnb`,

  stores: `Walmart; Target@Target Corporation; Costco; IKEA; Tesco; Carrefour; Aldi; Lidl; 7-Eleven|Seven Eleven|7 Eleven@7-Eleven; FamilyMart|Family Mart@FamilyMart; Lawson@Lawson (store);
    Don Quijote|Don Don Donki|Donki@Don Quijote (store); Daiso; Muji@Muji; Uniqlo@Uniqlo; NTUC FairPrice|FairPrice@NTUC FairPrice; Cold Storage@Cold Storage (supermarket); Giant@Giant Hypermarket;
    Sainsbury's|Sainsburys@Sainsbury's; Waitrose; Asda; Morrisons@Wm Morrison Supermarkets; Whole Foods|Whole Foods Market@Whole Foods Market; Trader Joe's|Trader Joes@Trader Joe's; Kroger;
    Home Depot|The Home Depot@The Home Depot; Best Buy; Toys "R" Us|Toys R Us@Toys "R" Us; Sephora@Sephora; Harrods; Selfridges; Takashimaya; Isetan; Lotte Mart; E-Mart|Emart@E-mart;
    Woolworths@Woolworths Group (Australia); Coles@Coles Supermarkets; Decathlon@Decathlon (retailer); Zalora; Mercadona; Auchan; Boots@Boots (company); CVS|CVS Pharmacy@CVS Pharmacy; Walgreens;
    Dollar Tree; Bic Camera; Yodobashi Camera|Yodobashi@Yodobashi Camera`,
  banks: `Visa@Visa Inc.; Mastercard; American Express|Amex@American Express; PayPal; Apple Pay; Google Pay; Alipay; WeChat Pay; Stripe@Stripe, Inc.; JCB@JCB Co., Ltd.; UnionPay; Diners Club@Diners Club International;
    HSBC; Citibank|Citi@Citibank; JPMorgan Chase|Chase@JPMorgan Chase; Bank of America; Wells Fargo; Barclays; Lloyds Bank|Lloyds@Lloyds Bank; Santander@Banco Santander; BNP Paribas; Deutsche Bank;
    UBS@UBS; Credit Suisse; ING@ING Group; DBS Bank|DBS@DBS Bank; OCBC Bank|OCBC@OCBC Bank; UOB|United Overseas Bank@United Overseas Bank; Maybank; CIMB; Standard Chartered;
    Mitsubishi UFJ|MUFG@MUFG Bank; Mizuho@Mizuho Financial Group; Sumitomo Mitsui|SMBC@Sumitomo Mitsui Banking Corporation; KB Kookmin Bank|Kookmin@Kookmin Bank; Shinhan Bank|Shinhan@Shinhan Bank;
    Bank of China; ICBC@Industrial and Commercial Bank of China; Revolut; Wise@Wise (company); Western Union; GrabPay@Grab Holdings; PayNow@PayNow; Venmo`,
  toys: `Lego|LEGO@The Lego Group; Barbie; Hot Wheels; Mattel; Hasbro; Nerf; Play-Doh|Play Doh@Play-Doh; Monopoly@Monopoly (game); Fisher-Price|Fisher Price@Fisher-Price; Playmobil; Tamiya@Tamiya Corporation;
    Bandai; Tomica; Takara Tomy|Tomy@Takara Tomy; Beyblade; Tamagotchi; Pokémon|Pokemon@Pokémon; Sylvanian Families|Calico Critters@Sylvanian Families; Funko; Rubik's Cube|Rubik's@Rubik's Cube;
    Mega Bloks|Mega@Mega Brands; K'Nex|Knex@K'Nex; Crayola; Matchbox@Matchbox (brand); Transformers; My Little Pony; Uno@Uno (card game); Jenga; Scrabble; Twister@Twister (game); Etch A Sketch;
    Slinky; Duplo@Lego Duplo; Squishmallows; Hello Kitty; Sanrio; Paw Patrol|PAW Patrol@PAW Patrol; Polly Pocket; Cabbage Patch Kids; Furby; Little Tikes; VTech; Bburago; Meccano`,
  household: `Tide@Tide (brand); Ariel@Ariel (detergent); Persil; Downy|Comfort@Downy; Dettol; Lysol; Clorox; Domestos; Cif@Cif (cleaning product); Mr. Clean|Mr Clean|Flash@Mr. Clean; Fairy@Fairy (brand);
    Dawn@Dawn (brand); Finish@Finish (detergent); Febreze; Glade@Glade (brand); Air Wick; Vanish@Vanish (brand); Harpic; Kleenex; Scott@Scott (brand); Charmin; Pampers; Huggies; Duracell;
    Energizer; Scotch-Brite|Scotch Brite@Scotch-Brite; 3M; Post-it|Post-it Notes@Post-it Note; Ziploc; Tupperware@Tupperware Brands; Glad@Glad (company); Pyrex; Le Creuset; Zwilling@Zwilling J. A. Henckels;
    Stanley@Stanley (drinkware); Thermos@Thermos L.L.C.; Lock & Lock|Lock and Lock@Lock & Lock; WD-40|WD40@WD-40; Raid@Raid (insecticide); Baygon; Colgate-Palmolive|Palmolive@Colgate-Palmolive;
    Johnson & Johnson|J&J@Johnson & Johnson; Band-Aid|Band Aid@Band-Aid; Tiger Balm; Panadol`,
};
