export type IndiaDestinationCategory =
  | 'Hill Station'
  | 'Beach'
  | 'Heritage'
  | 'Religious'
  | 'Wildlife'
  | 'Adventure'
  | 'Nature'
  | 'Waterfall'
  | 'Lake'
  | 'Weekend Trip'
  | 'Island'
  | 'City';

export interface IndiaCatalogEntry {
  slug: string;
  name: string;
  stateCode: string;
  stateName: string;
  district: string;
  categories: IndiaDestinationCategory[];
  lat: number;
  lng: number;
  bestTime: string;
  avgDailyBudgetINR: number;
  idealDays: number;
  aliases: string[];
  summary: string;
  isHiddenGem?: boolean;
  isPopular?: boolean;
}

const d = (
  slug: string,
  name: string,
  stateCode: string,
  stateName: string,
  district: string,
  categories: IndiaDestinationCategory[],
  lat: number,
  lng: number,
  bestTime: string,
  avgDailyBudgetINR: number,
  idealDays: number,
  summary: string,
  aliases: string[] = [],
  opts?: { isHiddenGem?: boolean; isPopular?: boolean }
): IndiaCatalogEntry => ({
  slug,
  name,
  stateCode,
  stateName,
  district,
  categories,
  lat,
  lng,
  bestTime,
  avgDailyBudgetINR,
  idealDays,
  aliases,
  summary,
  isHiddenGem: opts?.isHiddenGem,
  isPopular: opts?.isPopular,
});

export const INDIA_CATALOG_PART_A: IndiaCatalogEntry[] = [
  // ==================== ANDHRA PRADESH (20) ====================
  d('in-ap-visakhapatnam', 'Visakhapatnam', 'AP', 'Andhra Pradesh', 'Visakhapatnam', ['Beach', 'City', 'Weekend Trip'], 17.6868, 83.2185, 'Oct – Mar', 3800, 3, 'Coastal port city famed for RK Beach, Kailasagiri hilltop park, and submarine museum.', ['Vizag', 'విశాఖపట్నం'], { isPopular: true }),
  d('in-ap-araku-valley', 'Araku Valley', 'AP', 'Andhra Pradesh', 'Alluri Sitharama Raju', ['Hill Station', 'Nature', 'Weekend Trip'], 18.3273, 82.8775, 'Oct – Feb', 3200, 2, 'Scenic Eastern Ghats valley famous for tribal coffee plantations, Borra Caves, and Vistadome rail.', ['Araku', 'అరకు', 'అరకు లోయ'], { isPopular: true }),
  d('in-ap-lambasingi', 'Lambasingi', 'AP', 'Andhra Pradesh', 'Alluri Sitharama Raju', ['Hill Station', 'Nature', 'Weekend Trip'], 17.8190, 82.4930, 'Nov – Jan', 2600, 2, 'Known as the Kashmir of Andhra Pradesh for misty winter mornings and pepper estates.', ['Lammasingi', 'లంబసింగి'], { isHiddenGem: true }),
  d('in-ap-vijayawada', 'Vijayawada', 'AP', 'Andhra Pradesh', 'NTR', ['City', 'Religious', 'Heritage'], 16.5062, 80.6480, 'Oct – Mar', 3200, 2, 'Krishna river city anchored by Kanaka Durga Temple and Undavalli rock-cut caves.', ['Bezawada', 'విజయవాడ']),
  d('in-ap-amaravati', 'Amaravati', 'AP', 'Andhra Pradesh', 'Palnadu', ['Heritage', 'Religious'], 16.5731, 80.3575, 'Oct – Mar', 2500, 1, 'Historic Buddhist stupa site and capital region on the southern bank of the Krishna.', ['Amaravathi', 'అమరావతి']),
  d('in-ap-tirupati', 'Tirupati', 'AP', 'Andhra Pradesh', 'Tirupati', ['Religious', 'Hill Station'], 13.6288, 79.4192, 'Sep – Feb', 3400, 2, 'Major pilgrimage gateway to Sri Venkateswara Temple in the Tirumala hills.', ['Tirumala', 'తిరుపతి'], { isPopular: true }),
  d('in-ap-srisailam', 'Srisailam', 'AP', 'Andhra Pradesh', 'Nandyal', ['Religious', 'Wildlife', 'Nature'], 16.0736, 78.8685, 'Oct – Mar', 2800, 2, 'Sacred Jyotirlinga temple town set within the Nallamala forest and tiger reserve.', ['శ్రీశైలం']),
  d('in-ap-gandikota', 'Gandikota', 'AP', 'Andhra Pradesh', 'YSR Kadapa', ['Heritage', 'Adventure', 'Nature'], 14.8147, 78.2869, 'Oct – Feb', 2400, 2, 'Dramatic Pennar river gorge and 13th-century stone fortress.', ['Grand Canyon of India', 'గండికోట'], { isHiddenGem: true }),
  d('in-ap-horsley-hills', 'Horsley Hills', 'AP', 'Andhra Pradesh', 'Annamayya', ['Hill Station', 'Nature', 'Weekend Trip'], 13.6619, 78.3976, 'Oct – Mar', 2900, 2, 'Quiet forested hill retreat near the Karnataka border with cool viewpoints.', ['Horsleykonda']),
  d('in-ap-rajahmundry', 'Rajahmundry', 'AP', 'Andhra Pradesh', 'East Godavari', ['City', 'Heritage', 'Nature'], 17.0005, 81.8040, 'Oct – Mar', 2800, 2, 'Cultural Godavari river town and starting hub for Papikondalu cruises.', ['Rajamahendravaram', 'రాజమండ్రి']),
  d('in-ap-papikondalu', 'Papikondalu', 'AP', 'Andhra Pradesh', 'Alluri Sitharama Raju', ['Nature', 'Adventure', 'Weekend Trip'], 17.4465, 81.5312, 'Oct – Feb', 3000, 2, 'Emerald Godavari river gorges best explored via daytime boat cruises.', ['Papi Hills', 'పాపికొండలు'], { isHiddenGem: true }),
  d('in-ap-kakinada', 'Kakinada', 'AP', 'Andhra Pradesh', 'Kakinada', ['Beach', 'City', 'Wildlife'], 16.9891, 82.2475, 'Oct – Mar', 2900, 2, 'Port town close to Coringa mangrove wildlife sanctuary and Hope Island.', ['కాకినాడ']),
  d('in-ap-anantapur', 'Anantapur', 'AP', 'Andhra Pradesh', 'Anantapur', ['City', 'Heritage'], 14.6819, 77.6006, 'Oct – Feb', 2400, 1, 'Rayalaseema hub close to Penukonda fort and heritage temples.'),
  d('in-ap-lepakshi', 'Lepakshi', 'AP', 'Andhra Pradesh', 'Sri Sathya Sai', ['Heritage', 'Religious', 'Weekend Trip'], 13.8037, 77.6095, 'Oct – Feb', 2200, 1, 'Vijayanagara-era Veerabhadra Temple famous for its hanging pillar and monolithic Nandi.', ['లేపాక్షి']),
  d('in-ap-ahobilam', 'Ahobilam', 'AP', 'Andhra Pradesh', 'Nandyal', ['Religious', 'Adventure', 'Nature'], 15.1342, 78.6749, 'Oct – Feb', 2300, 2, 'Nine Narasimha shrines scattered across rugged Nallamala hill trails.', ['అహోబిలం'], { isHiddenGem: true }),
  d('in-ap-srikalahasti', 'Srikalahasti', 'AP', 'Andhra Pradesh', 'Tirupati', ['Religious', 'Heritage'], 13.7498, 79.6984, 'Oct – Feb', 2200, 1, 'Ancient Shiva temple renowned for Vayu Lingam and Kalamkari textile art.', ['Kalahasti']),
  d('in-ap-nagarjuna-sagar', 'Nagarjuna Sagar', 'AP', 'Andhra Pradesh', 'Palnadu', ['Lake', 'Heritage', 'Weekend Trip'], 16.5758, 79.3133, 'Sep – Feb', 2600, 2, 'Massive Krishna river dam, island museum of Nagarjunakonda, and Ethipothala Falls.', ['Nagarjunakonda']),
  d('in-ap-konaseema', 'Konaseema', 'AP', 'Andhra Pradesh', 'Dr. B.R. Ambedkar Konaseema', ['Nature', 'Beach', 'Weekend Trip'], 16.5745, 82.0061, 'Oct – Feb', 2700, 2, 'Lush Godavari delta of coconut groves, canals, and calm backwaters.', ['Amalapuram', 'కోనసీమ'], { isHiddenGem: true }),
  d('in-ap-belum-caves', 'Belum Caves', 'AP', 'Andhra Pradesh', 'Nandyal', ['Adventure', 'Nature', 'Heritage'], 15.1027, 78.1116, 'Oct – Feb', 2000, 1, 'India’s second-largest natural cave network with underground stalactite chambers.', ['బెలూం గుహలు']),
  d('in-ap-machilipatnam', 'Machilipatnam', 'AP', 'Andhra Pradesh', 'Krishna', ['Beach', 'Heritage'], 16.1809, 81.1303, 'Nov – Feb', 2400, 1, 'Historic port town known for Manginapudi Beach and Kalamkari craft.'),

  // ==================== TELANGANA (13) ====================
  d('in-ts-hyderabad', 'Hyderabad', 'TS', 'Telangana', 'Hyderabad', ['City', 'Heritage', 'Weekend Trip'], 17.3850, 78.4867, 'Oct – Feb', 4500, 3, 'Historic capital blending Charminar, Golconda Fort, Hussain Sagar, and Deccan cuisine.', ['Secunderabad', 'హైదరాబాద్'], { isPopular: true }),
  d('in-ts-warangal', 'Warangal', 'TS', 'Telangana', 'Warangal', ['Heritage', 'City'], 17.9689, 79.5941, 'Oct – Feb', 2700, 2, 'Kakatiya dynasty capital with Warangal Fort arches and Thousand Pillar Temple.', ['వరంగల్']),
  d('in-ts-ramappa-temple', 'Ramappa Temple', 'TS', 'Telangana', 'Mulugu', ['Heritage', 'Religious'], 18.2593, 79.9434, 'Oct – Feb', 2400, 1, 'UNESCO World Heritage Kakatiya temple built with floating sandstone bricks.', ['Palampet', 'రామప్ప']),
  d('in-ts-laknavaram', 'Laknavaram', 'TS', 'Telangana', 'Mulugu', ['Lake', 'Nature', 'Weekend Trip'], 18.1494, 80.0686, 'Sep – Feb', 2400, 1, 'Tranquil forest lake with island suspension bridges near Warangal.', ['Laknavaram Lake'], { isHiddenGem: true }),
  d('in-ts-ananthagiri-hills', 'Ananthagiri Hills', 'TS', 'Telangana', 'Vikarabad', ['Hill Station', 'Nature', 'Weekend Trip'], 17.3106, 77.8686, 'Sep – Feb', 2600, 1, 'Forested Eastern Ghats getaway near Hyderabad with sunrise trails and coffee plots.', ['Vikarabad', 'అనంతగిరి']),
  d('in-ts-bhongir', 'Bhongir', 'TS', 'Telangana', 'Yadadri Bhuvanagiri', ['Heritage', 'Adventure', 'Weekend Trip'], 17.5150, 78.8906, 'Oct – Feb', 1900, 1, 'Monolithic egg-shaped hill fort offering panoramic ridge hikes.', ['Bhuvanagiri']),
  d('in-ts-yadadri', 'Yadadri', 'TS', 'Telangana', 'Yadadri Bhuvanagiri', ['Religious', 'Heritage'], 17.5880, 78.9435, 'Oct – Mar', 2400, 1, 'Renovated hilltop Sri Lakshmi Narasimha Swamy temple complex.', ['Yadagirigutta']),
  d('in-ts-khammam', 'Khammam', 'TS', 'Telangana', 'Khammam', ['Heritage', 'City'], 17.2473, 80.1514, 'Oct – Feb', 2300, 1, 'Eastern Telangana town anchored by a thousand-year-old granite hill fort.'),
  d('in-ts-bhadrachalam', 'Bhadrachalam', 'TS', 'Telangana', 'Bhadradri Kothagudem', ['Religious', 'Nature'], 17.6688, 80.8936, 'Oct – Feb', 2500, 2, 'Revered Godavari riverfront Sri Sita Ramachandraswamy temple town.', ['భద్రాచలం']),
  d('in-ts-karimnagar', 'Karimnagar', 'TS', 'Telangana', 'Karimnagar', ['City', 'Heritage'], 18.4386, 79.1288, 'Oct – Feb', 2400, 1, 'Central Telangana district hub known for Lower Manair Dam and Elgandal Fort.'),
  d('in-ts-nizamabad', 'Nizamabad', 'TS', 'Telangana', 'Nizamabad', ['City', 'Heritage'], 18.6725, 78.0941, 'Oct – Feb', 2300, 1, 'Historic town near Nizam Sagar Dam and Dichpally Ramalayam.'),
  d('in-ts-medak', 'Medak', 'TS', 'Telangana', 'Medak', ['Heritage', 'Religious'], 18.0453, 78.2608, 'Oct – Feb', 2200, 1, 'Known for its grand Gothic cathedral, Medak Fort, and Pocharam sanctuary.'),
  d('in-ts-basara', 'Basara', 'TS', 'Telangana', 'Nirmal', ['Religious', 'Nature'], 18.8824, 77.9518, 'Oct – Feb', 2100, 1, 'Rare Gnana Saraswati Devi temple overlooking the Godavari river.'),

  // ==================== KARNATAKA (16) ====================
  d('in-ka-bengaluru', 'Bengaluru', 'KA', 'Karnataka', 'Bengaluru Urban', ['City', 'Weekend Trip'], 12.9716, 77.5946, 'Year-round', 4800, 3, 'India’s garden and tech capital with parks, craft breweries, and cultural hubs.', ['Bangalore', 'ಬೆಂಗಳೂರು'], { isPopular: true }),
  d('in-ka-mysuru', 'Mysuru', 'KA', 'Karnataka', 'Mysuru', ['Heritage', 'City', 'Weekend Trip'], 12.2958, 76.6394, 'Oct – Feb', 3600, 2, 'Royal city celebrated for Mysore Palace, Chamundi Hill, and silk markets.', ['Mysore', 'ಮೈಸೂರು'], { isPopular: true }),
  d('in-ka-coorg', 'Coorg', 'KA', 'Karnataka', 'Kodagu', ['Hill Station', 'Nature', 'Weekend Trip'], 12.3375, 75.8069, 'Oct – Apr', 4600, 3, 'Western Ghats coffee heartland with Abbey Falls, misty ridges, and Kodava cuisine.', ['Kodagu', 'Madikeri', 'ಕೊಡಗು'], { isPopular: true }),
  d('in-ka-chikkamagaluru', 'Chikkamagaluru', 'KA', 'Karnataka', 'Chikkamagaluru', ['Hill Station', 'Nature', 'Adventure'], 13.3161, 75.7720, 'Sep – Mar', 4200, 3, 'Mullayanagiri peak trails and heritage arabica coffee estates.', ['Chikmagalur']),
  d('in-ka-hampi', 'Hampi', 'KA', 'Karnataka', 'Vijayanagara', ['Heritage', 'Adventure'], 15.3350, 76.4600, 'Oct – Feb', 3400, 3, 'UNESCO boulder-strewn capital of the Vijayanagara Empire along the Tungabhadra.', ['ಹಂಪಿ'], { isPopular: true }),
  d('in-ka-badami', 'Badami', 'KA', 'Karnataka', 'Bagalkot', ['Heritage', 'Religious'], 15.9182, 75.6768, 'Oct – Feb', 2900, 2, 'Chalukya sandstone cave temples near Pattadakal and Aihole.'),
  d('in-ka-gokarna', 'Gokarna', 'KA', 'Karnataka', 'Uttara Kannada', ['Beach', 'Religious', 'Weekend Trip'], 14.5479, 74.3188, 'Oct – Mar', 3500, 3, 'Relaxed coastal pilgrimage town famous for Om Beach and cliffside trails.', ['ಗೋಕರ್ಣ'], { isPopular: true }),
  d('in-ka-udupi', 'Udupi', 'KA', 'Karnataka', 'Udupi', ['Beach', 'Religious'], 13.3409, 74.7421, 'Oct – Mar', 3100, 2, 'Sri Krishna Temple town adjacent to Malpe Beach and St. Mary’s Island.'),
  d('in-ka-murudeshwar', 'Murudeshwar', 'KA', 'Karnataka', 'Uttara Kannada', ['Beach', 'Religious'], 14.0940, 74.4849, 'Oct – Mar', 3000, 2, 'Arabian Sea headland crowned by the towering Shiva statue and temple gopuram.'),
  d('in-ka-jog-falls', 'Jog Falls', 'KA', 'Karnataka', 'Shivamogga', ['Waterfall', 'Nature'], 14.2294, 74.8125, 'Aug – Dec', 2600, 1, 'One of India’s tallest plunge waterfalls fed by the Sharavathi river.', ['Gerosoppa Falls']),
  d('in-ka-dandeli', 'Dandeli', 'KA', 'Karnataka', 'Uttara Kannada', ['Adventure', 'Wildlife', 'Nature'], 15.2361, 74.6173, 'Oct – May', 3600, 2, 'Kali river rafting hub bordered by dense Western Ghats tiger reserve.', [], { isHiddenGem: true }),
  d('in-ka-kabini', 'Kabini', 'KA', 'Karnataka', 'Mysuru', ['Wildlife', 'Nature'], 11.9300, 76.3400, 'Oct – May', 6800, 2, 'Premier wildlife safari zone inside Nagarhole National Park.', [], { isPopular: true }),
  d('in-ka-sakleshpur', 'Sakleshpur', 'KA', 'Karnataka', 'Hassan', ['Hill Station', 'Nature', 'Weekend Trip'], 12.9442, 75.7866, 'Oct – Mar', 3400, 2, 'Quiet coffee-and-cardamom hills with Manjarabad star fort and Bisle viewpoint.', [], { isHiddenGem: true }),
  d('in-ka-belur', 'Belur', 'KA', 'Karnataka', 'Hassan', ['Heritage', 'Religious'], 13.1623, 75.8648, 'Oct – Mar', 2500, 1, 'UNESCO-listed Hoysala Chennakesava Temple famed for intricate soapstone carvings.'),
  d('in-ka-halebidu', 'Halebidu', 'KA', 'Karnataka', 'Hassan', ['Heritage', 'Religious'], 13.2130, 75.9942, 'Oct – Mar', 2500, 1, 'Historic Hoysala capital home to Hoysaleswara Temple.'),
  d('in-ka-bijapur', 'Bijapur', 'KA', 'Karnataka', 'Vijayapura', ['Heritage', 'City'], 16.8302, 75.7100, 'Oct – Feb', 2700, 2, 'Adil Shahi heritage city boasting Gol Gumbaz and Ibrahim Rauza.', ['Vijayapura']),

  // ==================== KERALA (15) ====================
  d('in-kl-munnar', 'Munnar', 'KL', 'Kerala', 'Idukki', ['Hill Station', 'Nature', 'Weekend Trip'], 10.0889, 77.0595, 'Sep – Mar', 5200, 3, 'Rolling emerald tea plantations, Eravikulam National Park, and cool mountain air.', ['మూన్నార్', 'മൂന്നാർ'], { isPopular: true }),
  d('in-kl-kochi', 'Kochi', 'KL', 'Kerala', 'Ernakulam', ['City', 'Heritage', 'Beach'], 9.9312, 76.2673, 'Oct – Mar', 4400, 2, 'Historic Malabar spice port famed for Fort Kochi, Chinese fishing nets, and art cafes.', ['Cochin', 'Ernakulam', 'കൊച്ചി'], { isPopular: true }),
  d('in-kl-alleppey', 'Alleppey', 'KL', 'Kerala', 'Alappuzha', ['Lake', 'Nature', 'Beach'], 9.4981, 76.3388, 'Sep – Mar', 5400, 2, 'Iconic Kerala backwaters with wooden houseboats and serene canals.', ['Alappuzha', 'ആലപ്പുഴ'], { isPopular: true }),
  d('in-kl-wayanad', 'Wayanad', 'KL', 'Kerala', 'Wayanad', ['Hill Station', 'Wildlife', 'Nature'], 11.6854, 76.1320, 'Oct – May', 4500, 3, 'Forested plateau of Edakkal Caves, waterfalls, and spice estates.', ['വയനാട്'], { isPopular: true }),
  d('in-kl-thekkady', 'Thekkady', 'KL', 'Kerala', 'Idukki', ['Wildlife', 'Nature'], 9.6031, 77.1615, 'Oct – Mar', 4300, 2, 'Gateway to Periyar Tiger Reserve boat safaris and spice garden tours.', ['Periyar', 'Kumily']),
  d('in-kl-varkala', 'Varkala', 'KL', 'Kerala', 'Thiruvananthapuram', ['Beach', 'Weekend Trip'], 8.7379, 76.7163, 'Oct – Mar', 3800, 2, 'Red laterite cliff beach overlooking the Arabian Sea with yoga retreats.', ['വർക്കല']),
  d('in-kl-kovalam', 'Kovalam', 'KL', 'Kerala', 'Thiruvananthapuram', ['Beach', 'Weekend Trip'], 8.4004, 76.9787, 'Oct – Mar', 4200, 2, 'Crescent lighthouse beaches and Ayurvedic coastal resorts near Trivandrum.'),
  d('in-kl-kumarakom', 'Kumarakom', 'KL', 'Kerala', 'Kottayam', ['Lake', 'Nature', 'Wildlife'], 9.6175, 76.4301, 'Sep – Mar', 5800, 2, 'Upscale Vembanad Lake backwaters and bird sanctuary retreat.'),
  d('in-kl-vagamon', 'Vagamon', 'KL', 'Kerala', 'Idukki', ['Hill Station', 'Adventure', 'Nature'], 9.6862, 76.9052, 'Sep – Mar', 3300, 2, 'Pine forests, rolling meadows, and paragliding ridges in central Kerala.', [], { isHiddenGem: true }),
  d('in-kl-athirappilly', 'Athirappilly', 'KL', 'Kerala', 'Thrissur', ['Waterfall', 'Nature'], 10.2851, 76.5698, 'Sep – Jan', 3000, 1, 'Wide rainforest cascades along the Chalakudy river.', ['Athirapally Falls']),
  d('in-kl-kozhikode', 'Kozhikode', 'KL', 'Kerala', 'Kozhikode', ['City', 'Beach', 'Heritage'], 11.2588, 75.7804, 'Oct – Mar', 3400, 2, 'Culinary Malabar coast city famed for halwa, biryani, and Kappad Beach.', ['Calicut']),
  d('in-kl-kannur', 'Kannur', 'KL', 'Kerala', 'Kannur', ['Beach', 'Heritage'], 11.8745, 75.3704, 'Oct – Mar', 3200, 2, 'Land of Theyyam rituals, drive-in Muzhappilangad Beach, and forts.'),
  d('in-kl-bekal', 'Bekal', 'KL', 'Kerala', 'Kasaragod', ['Beach', 'Heritage'], 12.3929, 75.0338, 'Oct – Mar', 4600, 2, 'Dramatic coastal keyhole fort looking across tranquil northern beaches.', [], { isHiddenGem: true }),
  d('in-kl-thrissur', 'Thrissur', 'KL', 'Kerala', 'Thrissur', ['City', 'Religious', 'Heritage'], 10.5276, 76.2144, 'Oct – Mar', 3100, 2, 'Cultural capital of Kerala hosting the famous Thrissur Pooram.'),
  d('in-kl-ponmudi', 'Ponmudi', 'KL', 'Kerala', 'Thiruvananthapuram', ['Hill Station', 'Nature', 'Weekend Trip'], 8.7599, 77.1169, 'Oct – Mar', 2900, 1, 'Misty southern hill station reached via 22 scenic hairpin bends.', [], { isHiddenGem: true }),

  // ==================== TAMIL NADU (15) ====================
  d('in-tn-chennai', 'Chennai', 'TN', 'Tamil Nadu', 'Chennai', ['City', 'Beach', 'Heritage'], 13.0827, 80.2707, 'Nov – Feb', 4200, 3, 'Coastal metropolis of Marina Beach, classical Carnatic arts, and Dravidian temples.', ['Madras', 'சென்னை'], { isPopular: true }),
  d('in-tn-ooty', 'Ooty', 'TN', 'Tamil Nadu', 'Nilgiris', ['Hill Station', 'Nature', 'Weekend Trip'], 11.4102, 76.6950, 'Oct – Jun', 4400, 3, 'Nilgiri Queen of Hills with botanical gardens, toy train, and tea estates.', ['Udhagamandalam', 'ஊட்டி'], { isPopular: true }),
  d('in-tn-kodaikanal', 'Kodaikanal', 'TN', 'Tamil Nadu', 'Dindigul', ['Hill Station', 'Lake', 'Nature'], 10.2381, 77.4892, 'Oct – May', 4100, 3, 'Star-shaped hill lake, shola pine forests, and dramatic pillar cliffs.', ['Kodai', 'கொடைக்கானல்'], { isPopular: true }),
  d('in-tn-kanyakumari', 'Kanyakumari', 'TN', 'Tamil Nadu', 'Kanniyakumari', ['Beach', 'Religious', 'Heritage'], 8.0883, 77.5385, 'Oct – Mar', 3100, 2, 'Southernmost tip of mainland India where three seas meet.', ['Cape Comorin', 'Kanniyakumari']),
  d('in-tn-madurai', 'Madurai', 'TN', 'Tamil Nadu', 'Madurai', ['Heritage', 'Religious', 'City'], 9.9252, 78.1198, 'Oct – Mar', 3200, 2, 'Ancient temple city anchored by the soaring Meenakshi Amman Temple.', ['மதுரை'], { isPopular: true }),
  d('in-tn-rameswaram', 'Rameswaram', 'TN', 'Tamil Nadu', 'Ramanathapuram', ['Religious', 'Beach', 'Island'], 9.2876, 79.3129, 'Oct – Apr', 3100, 2, 'Sacred island linked by Pamban Bridge and home to Ramanathaswamy Temple.', ['Rameshwaram']),
  d('in-tn-thanjavur', 'Thanjavur', 'TN', 'Tamil Nadu', 'Thanjavur', ['Heritage', 'Religious'], 10.7870, 79.1378, 'Oct – Mar', 2900, 2, 'Chola heartland housing the UNESCO Brihadeeswarar Temple.', ['Tanjore']),
  d('in-tn-mahabalipuram', 'Mahabalipuram', 'TN', 'Tamil Nadu', 'Chengalpattu', ['Heritage', 'Beach', 'Weekend Trip'], 12.6208, 80.1945, 'Nov – Feb', 3600, 2, 'UNESCO Pallava shore temples and rock-cut coastal monuments.', ['Mamallapuram']),
  d('in-tn-kanchipuram', 'Kanchipuram', 'TN', 'Tamil Nadu', 'Kanchipuram', ['Religious', 'Heritage'], 12.8342, 79.7036, 'Oct – Mar', 2600, 1, 'City of a thousand temples and handwoven silk sarees.'),
  d('in-tn-yercaud', 'Yercaud', 'TN', 'Tamil Nadu', 'Salem', ['Hill Station', 'Nature', 'Weekend Trip'], 11.7753, 78.2093, 'Oct – Jun', 3000, 2, 'Shevaroy hills coffee retreat with emerald lake and viewpoints.', [], { isHiddenGem: true }),
  d('in-tn-coonoor', 'Coonoor', 'TN', 'Tamil Nadu', 'Nilgiris', ['Hill Station', 'Nature'], 11.3530, 76.7959, 'Oct – May', 3900, 2, 'Quieter Nilgiri tea town linked by heritage mountain railway.'),
  d('in-tn-valparai', 'Valparai', 'TN', 'Tamil Nadu', 'Coimbatore', ['Hill Station', 'Wildlife', 'Nature'], 10.3264, 76.9554, 'Sep – Mar', 3300, 2, 'Anamalai rainforest plateau famous for tea gardens and lion-tailed macaques.', [], { isHiddenGem: true }),
  d('in-tn-tiruchirappalli', 'Tiruchirappalli', 'TN', 'Tamil Nadu', 'Tiruchirappalli', ['Heritage', 'Religious', 'City'], 10.7905, 78.7047, 'Oct – Mar', 2900, 2, 'Rockfort temple city bordering Srirangam Ranganathaswamy island complex.', ['Trichy']),
  d('in-tn-kumbakonam', 'Kumbakonam', 'TN', 'Tamil Nadu', 'Thanjavur', ['Religious', 'Heritage'], 10.9617, 79.3881, 'Oct – Mar', 2600, 2, 'Temple town renowned for Chola bronzes and degree filter coffee.'),
  d('in-tn-dhanushkodi', 'Dhanushkodi', 'TN', 'Tamil Nadu', 'Ramanathapuram', ['Beach', 'Heritage', 'Nature'], 9.1794, 79.4184, 'Oct – Mar', 2400, 1, 'Wind-swept tip of Pamban Island surrounded by shallow turquoise lagoons.', [], { isHiddenGem: true }),

  // ==================== GOA (12) ====================
  d('in-ga-panaji', 'Panaji', 'GA', 'Goa', 'North Goa', ['City', 'Heritage', 'Beach'], 15.4909, 73.8278, 'Nov – Feb', 4500, 2, 'State capital featuring Fontainhas Latin Quarter and Mandovi riverfront.', ['Panjim']),
  d('in-ga-north-goa', 'North Goa', 'GA', 'Goa', 'North Goa', ['Beach', 'Weekend Trip'], 15.5553, 73.7517, 'Nov – Feb', 5200, 3, 'Lively coastal stretch uniting forts, markets, and sunset beach clubs.', [], { isPopular: true }),
  d('in-ga-south-goa', 'South Goa', 'GA', 'Goa', 'South Goa', ['Beach', 'Nature', 'Weekend Trip'], 15.0445, 73.9866, 'Nov – Feb', 5200, 4, 'Calm palm-fringed coves, boutique stays, and relaxed coastal dining.', ['Margao'], { isPopular: true }),
  d('in-ga-calangute', 'Calangute', 'GA', 'Goa', 'North Goa', ['Beach', 'Weekend Trip'], 15.5439, 73.7553, 'Nov – Feb', 4800, 2, 'Energetic central North Goa beach hub with water sports and markets.'),
  d('in-ga-baga', 'Baga', 'GA', 'Goa', 'North Goa', ['Beach', 'Weekend Trip'], 15.5553, 73.7517, 'Nov – Feb', 5000, 2, 'Popular beach strip known for lively nightlife and water activities.'),
  d('in-ga-anjuna', 'Anjuna', 'GA', 'Goa', 'North Goa', ['Beach', 'Weekend Trip'], 15.5736, 73.7410, 'Nov – Feb', 4800, 2, 'Rocky red-cliff shoreline famous for flea markets and sunset cafés.'),
  d('in-ga-vagator', 'Vagator', 'GA', 'Goa', 'North Goa', ['Beach', 'Heritage'], 15.5979, 73.7448, 'Nov – Feb', 5000, 2, 'Scenic headland beneath Chapora Fort with dual crescents of sand.'),
  d('in-ga-palolem', 'Palolem', 'GA', 'Goa', 'South Goa', ['Beach', 'Nature'], 15.0100, 74.0232, 'Nov – Feb', 4200, 3, 'Sheltered crescent bay ideal for kayaking and laid-back beach huts.'),
  d('in-ga-colva', 'Colva', 'GA', 'Goa', 'South Goa', ['Beach'], 15.2793, 73.9224, 'Nov – Feb', 4000, 2, 'Long white-sand shoreline close to Margao rail junction.'),
  d('in-ga-agonda', 'Agonda', 'GA', 'Goa', 'South Goa', ['Beach', 'Nature'], 15.0445, 73.9866, 'Nov – Feb', 4400, 3, 'Quiet turtle-nesting bay favored by couples and wellness travelers.'),
  d('in-ga-candolim', 'Candolim', 'GA', 'Goa', 'North Goa', ['Beach', 'Heritage'], 15.5181, 73.7626, 'Nov – Feb', 5100, 3, 'Polished beach belt anchored by Aguada Fort and boutique resorts.'),
  d('in-ga-dudhsagar', 'Dudhsagar', 'GA', 'Goa', 'South Goa', ['Waterfall', 'Adventure', 'Nature'], 15.3144, 74.3143, 'Oct – Feb', 3200, 1, 'Four-tiered milk-white waterfall in Bhagwan Mahaveer Sanctuary.', ['Dudhsagar Falls']),

  // ==================== MAHARASHTRA (16) ====================
  d('in-mh-mumbai', 'Mumbai', 'MH', 'Maharashtra', 'Mumbai City', ['City', 'Heritage', 'Beach'], 19.0760, 72.8777, 'Nov – Feb', 6200, 3, 'India’s financial capital with Marine Drive, Elephanta Caves, and heritage architecture.', ['Bombay', 'मुंबई'], { isPopular: true }),
  d('in-mh-pune', 'Pune', 'MH', 'Maharashtra', 'Pune', ['City', 'Heritage', 'Weekend Trip'], 18.5204, 73.8567, 'Oct – Mar', 4200, 2, 'Cultural Deccan hub with Shaniwar Wada and quick access to Sahyadri forts.', ['पुणे']),
  d('in-mh-lonavala', 'Lonavala', 'MH', 'Maharashtra', 'Pune', ['Hill Station', 'Waterfall', 'Weekend Trip'], 18.7557, 73.4091, 'Jul – Feb', 4300, 2, 'Sahyadri hill escape with Bhushi Dam, Tiger Point, and Karla Caves.', ['Khandala']),
  d('in-mh-mahabaleshwar', 'Mahabaleshwar', 'MH', 'Maharashtra', 'Satara', ['Hill Station', 'Nature', 'Weekend Trip'], 17.9307, 73.6477, 'Oct – Jun', 4500, 3, 'Strawberry farms, Venna Lake, and dramatic Western Ghats valley overlooks.', ['महाबळेश्वर'], { isPopular: true }),
  d('in-mh-panchgani', 'Panchgani', 'MH', 'Maharashtra', 'Satara', ['Hill Station', 'Nature'], 17.9240, 73.7997, 'Oct – May', 4100, 2, 'Table Land volcanic plateau surrounded by five scenic hills.'),
  d('in-mh-nashik', 'Nashik', 'MH', 'Maharashtra', 'Nashik', ['Religious', 'Heritage', 'Weekend Trip'], 19.9975, 73.7898, 'Oct – Mar', 3600, 2, 'Godavari pilgrimage city and India’s premier vineyard corridor.'),
  d('in-mh-shirdi', 'Shirdi', 'MH', 'Maharashtra', 'Ahilyanagar', ['Religious'], 19.7662, 74.4762, 'Year-round', 2800, 1, 'Major pilgrimage town dedicated to Sai Baba.'),
  d('in-mh-chhatrapati-sambhajinagar', 'Chhatrapati Sambhajinagar', 'MH', 'Maharashtra', 'Chhatrapati Sambhajinagar', ['Heritage', 'City'], 19.8762, 75.3433, 'Oct – Mar', 3500, 2, 'Base city for Ajanta, Ellora, Bibi Ka Maqbara, and Daulatabad Fort.', ['Aurangabad']),
  d('in-mh-ajanta', 'Ajanta', 'MH', 'Maharashtra', 'Chhatrapati Sambhajinagar', ['Heritage'], 20.5519, 75.7033, 'Oct – Mar', 2900, 1, 'UNESCO rock-cut Buddhist cave monasteries adorned with ancient murals.', ['Ajanta Caves']),
  d('in-mh-ellora', 'Ellora', 'MH', 'Maharashtra', 'Chhatrapati Sambhajinagar', ['Heritage', 'Religious'], 20.0268, 75.1780, 'Oct – Mar', 2900, 1, 'Monumental UNESCO rock-cut caves featuring the monolithic Kailasa Temple.', ['Ellora Caves']),
  d('in-mh-alibaug', 'Alibaug', 'MH', 'Maharashtra', 'Raigad', ['Beach', 'Weekend Trip'], 18.6414, 72.8722, 'Nov – Feb', 4400, 2, 'Coastal town reachable by ferry from Mumbai with Kolaba sea fort.', ['Alibag']),
  d('in-mh-ratnagiri', 'Ratnagiri', 'MH', 'Maharashtra', 'Ratnagiri', ['Beach', 'Heritage'], 16.9902, 73.3120, 'Oct – Mar', 3200, 2, 'Konkan coast port famed for Alphonso mangoes and quiet coves.'),
  d('in-mh-ganpatipule', 'Ganpatipule', 'MH', 'Maharashtra', 'Ratnagiri', ['Beach', 'Religious'], 17.1449, 73.2665, 'Oct – Mar', 3400, 2, 'Pristine Konkan beach paired with a revered seaside Ganpati shrine.'),
  d('in-mh-kolhapur', 'Kolhapur', 'MH', 'Maharashtra', 'Kolhapur', ['Religious', 'Heritage'], 16.7050, 74.2433, 'Oct – Mar', 3000, 2, 'Known for Mahalaxmi Temple, Panhala Fort, and fiery regional cuisine.'),
  d('in-mh-tarkarli', 'Tarkarli', 'MH', 'Maharashtra', 'Sindhudurg', ['Beach', 'Adventure'], 16.0170, 73.4670, 'Oct – Mar', 3400, 2, 'Clear Malvan coast water ideal for scuba diving and Sindhudurg Fort.', [], { isHiddenGem: true }),
  d('in-mh-matheran', 'Matheran', 'MH', 'Maharashtra', 'Raigad', ['Hill Station', 'Nature', 'Weekend Trip'], 18.9886, 73.2712, 'Oct – May', 3500, 2, 'Asia’s beloved automobile-free eco hill station overlooking cliff valleys.'),

  // ==================== GUJARAT (14) ====================
  d('in-gj-ahmedabad', 'Ahmedabad', 'GJ', 'Gujarat', 'Ahmedabad', ['City', 'Heritage'], 23.0225, 72.5714, 'Oct – Mar', 3900, 2, 'UNESCO World Heritage city featuring Sabarmati Ashram and pol architecture.', ['Amdavad'], { isPopular: true }),
  d('in-gj-surat', 'Surat', 'GJ', 'Gujarat', 'Surat', ['City', 'Beach'], 21.1702, 72.8311, 'Oct – Mar', 3600, 2, 'Vibrant coastal city famed for street food, textiles, and Dumas Beach.'),
  d('in-gj-vadodara', 'Vadodara', 'GJ', 'Gujarat', 'Vadodara', ['City', 'Heritage'], 22.3072, 73.1812, 'Oct – Mar', 3500, 2, 'Home to grand Laxmi Vilas Palace and Champaner-Pavagadh nearby.', ['Baroda']),
  d('in-gj-dwarka', 'Dwarka', 'GJ', 'Gujarat', 'Devbhumi Dwarka', ['Religious', 'Beach'], 22.2442, 68.9685, 'Oct – Mar', 3100, 2, 'Ancient Char Dham pilgrimage town on the westernmost Saurashtra coast.'),
  d('in-gj-somnath', 'Somnath', 'GJ', 'Gujarat', 'Gir Somnath', ['Religious', 'Beach'], 20.8880, 70.4013, 'Oct – Mar', 3000, 2, 'Iconic seaside Jyotirlinga shrine overlooking the Arabian Sea.'),
  d('in-gj-gir', 'Gir', 'GJ', 'Gujarat', 'Junagadh', ['Wildlife', 'Nature'], 21.1243, 70.8242, 'Dec – Mar', 5200, 2, 'Sasan Gir National Park, the last natural habitat of the Asiatic lion.', ['Sasan Gir'], { isPopular: true }),
  d('in-gj-kutch', 'Kutch', 'GJ', 'Gujarat', 'Kachchh', ['Heritage', 'Nature', 'Adventure'], 23.7337, 69.8597, 'Nov – Feb', 4600, 3, 'Vast desert district celebrated for artisan villages, textiles, and wildlife.'),
  d('in-gj-rann-of-kutch', 'Rann of Kutch', 'GJ', 'Gujarat', 'Kachchh', ['Nature', 'Adventure', 'Heritage'], 23.8339, 69.5173, 'Nov – Feb', 5500, 3, 'Surreal white salt desert glowing brightest during full-moon winter nights.', ['Dhordo', 'White Rann'], { isPopular: true }),
  d('in-gj-bhuj', 'Bhuj', 'GJ', 'Gujarat', 'Kachchh', ['Heritage', 'City'], 23.2420, 69.6669, 'Oct – Mar', 3200, 2, 'Gateway city to the White Rann, Mandvi beach, and craft clusters.'),
  d('in-gj-statue-of-unity', 'Statue of Unity', 'GJ', 'Gujarat', 'Narmada', ['Heritage', 'Weekend Trip', 'Nature'], 21.8380, 73.7191, 'Oct – Mar', 4000, 2, 'Ekta Nagar monument, valley of flowers, and Sardar Sarovar Dam.', ['Kevadia', 'Ekta Nagar']),
  d('in-gj-diu', 'Diu', 'DN', 'Dadra and Nagar Haveli and Daman and Diu', 'Diu', ['Beach', 'Heritage', 'Island'], 20.7144, 70.9874, 'Oct – Mar', 3600, 2, 'Tranquil coastal UT enclave with Portuguese fort and clean sandy coves.'),
  d('in-gj-junagadh', 'Junagadh', 'GJ', 'Gujarat', 'Junagadh', ['Heritage', 'Religious'], 21.5222, 70.4579, 'Oct – Mar', 2900, 2, 'Base for Girnar hills ropeway, Uparkot Fort, and Ashokan rock edicts.'),
  d('in-gj-saputara', 'Saputara', 'GJ', 'Gujarat', 'Dang', ['Hill Station', 'Nature', 'Weekend Trip'], 20.5797, 73.7484, 'Sep – Feb', 3200, 2, 'Gujarat’s scenic Sahyadri hill resort with lake boating and ropeway.', [], { isHiddenGem: true }),
  d('in-gj-porbandar', 'Porbandar', 'GJ', 'Gujarat', 'Porbandar', ['Heritage', 'Beach'], 21.6417, 69.6293, 'Oct – Mar', 2700, 1, 'Birthplace of Mahatma Gandhi featuring Kirti Mandir on the coast.'),

  // ==================== MADHYA PRADESH (13) ====================
  d('in-mp-bhopal', 'Bhopal', 'MP', 'Madhya Pradesh', 'Bhopal', ['City', 'Lake', 'Heritage'], 23.2599, 77.4126, 'Oct – Mar', 3500, 2, 'City of Lakes blending Upper Lake promenades, museums, and Bhimbetka nearby.'),
  d('in-mp-indore', 'Indore', 'MP', 'Madhya Pradesh', 'Indore', ['City', 'Heritage'], 22.7196, 75.8577, 'Oct – Mar', 3400, 2, 'Cleanest Indian metropolis famed for Rajwada and Sarafa night food market.'),
  d('in-mp-ujjain', 'Ujjain', 'MP', 'Madhya Pradesh', 'Ujjain', ['Religious', 'Heritage'], 23.1765, 75.7885, 'Oct – Mar', 2900, 2, 'Ancient Shipra river city home to Mahakaleshwar Jyotirlinga corridor.'),
  d('in-mp-gwalior', 'Gwalior', 'MP', 'Madhya Pradesh', 'Gwalior', ['Heritage', 'City'], 26.2183, 78.1828, 'Oct – Mar', 3100, 2, 'Dominated by monumental Gwalior Fort and Jai Vilas Palace.'),
  d('in-mp-khajuraho', 'Khajuraho', 'MP', 'Madhya Pradesh', 'Chhatarpur', ['Heritage', 'Religious'], 24.8318, 79.9199, 'Oct – Mar', 3800, 2, 'UNESCO Chandela sandstone temples celebrated for classical sculpture.', [], { isPopular: true }),
  d('in-mp-orchha', 'Orchha', 'MP', 'Madhya Pradesh', 'Niwari', ['Heritage', 'Nature'], 25.3519, 78.6419, 'Oct – Mar', 3000, 2, 'Timeless Betwa riverside town of cenotaphs, forts, and palaces.', [], { isHiddenGem: true }),
  d('in-mp-pachmarhi', 'Pachmarhi', 'MP', 'Madhya Pradesh', 'Narmadapuram', ['Hill Station', 'Waterfall', 'Nature'], 22.4674, 78.4346, 'Oct – Jun', 3500, 3, 'Satpura biosphere hill station of sandstone caves and waterfalls.'),
  d('in-mp-jabalpur', 'Jabalpur', 'MP', 'Madhya Pradesh', 'Jabalpur', ['Nature', 'Waterfall', 'City'], 23.1815, 79.9864, 'Oct – Mar', 3100, 2, 'Gateway to Bhedaghat Marble Rocks and Dhuandhar Falls on the Narmada.'),
  d('in-mp-kanha', 'Kanha', 'MP', 'Madhya Pradesh', 'Mandla', ['Wildlife', 'Nature'], 22.3345, 80.6115, 'Oct – Jun', 6200, 3, 'Iconic sal-forest tiger reserve inspiring classic jungle safaris.'),
  d('in-mp-bandhavgarh', 'Bandhavgarh', 'MP', 'Madhya Pradesh', 'Umaria', ['Wildlife', 'Heritage'], 23.6994, 81.0338, 'Oct – Jun', 6200, 3, 'High-density tiger reserve crowned by an ancient hilltop fort.'),
  d('in-mp-sanchi', 'Sanchi', 'MP', 'Madhya Pradesh', 'Raisen', ['Heritage', 'Religious'], 23.4873, 77.7418, 'Oct – Mar', 2500, 1, 'UNESCO Great Stupa dating back to Emperor Ashoka.'),
  d('in-mp-mandu', 'Mandu', 'MP', 'Madhya Pradesh', 'Dhar', ['Heritage', 'Nature'], 22.3314, 75.4024, 'Jul – Mar', 2900, 2, 'Romantic hilltop citadel famed for Jahaz Mahal and monsoon vistas.', [], { isHiddenGem: true }),
  d('in-mp-omkareshwar', 'Omkareshwar', 'MP', 'Madhya Pradesh', 'Khandwa', ['Religious', 'Island'], 22.2456, 76.1510, 'Oct – Mar', 2400, 1, 'Sacred Om-shaped island in the Narmada river housing a Jyotirlinga.'),
  d('in-mp-maheshwar', 'Maheshwar', 'MP', 'Madhya Pradesh', 'Khargone', ['Heritage', 'Religious'], 22.1773, 75.5880, 'Oct – Mar', 2900, 2, 'Ahilyabai Holkar’s riverside fort town famed for Maheshwari handloom weaves.'),

  // ==================== CHHATTISGARH (4) ====================
  d('in-cg-raipur', 'Raipur', 'CG', 'Chhattisgarh', 'Raipur', ['City'], 21.2514, 81.6296, 'Oct – Mar', 3100, 2, 'State capital and gateway to tribal circuits and eastern forests.'),
  d('in-cg-chitrakote', 'Chitrakote Falls', 'CG', 'Chhattisgarh', 'Bastar', ['Waterfall', 'Nature'], 19.2072, 81.7001, 'Jul – Feb', 2700, 2, 'Broad horseshoe Indravati waterfall often called the Niagara of India.', ['Jagdalpur'], { isHiddenGem: true }),
  d('in-cg-sirpur', 'Sirpur', 'CG', 'Chhattisgarh', 'Mahasamund', ['Heritage', 'Religious'], 21.3444, 82.1811, 'Oct – Feb', 2400, 1, 'Archaeological complex of brick temples and Buddhist monasteries.'),
  d('in-cg-mainpat', 'Mainpat', 'CG', 'Chhattisgarh', 'Surguja', ['Hill Station', 'Nature'], 22.8167, 83.2833, 'Sep – Feb', 2600, 2, 'Plateau hill escape featuring Tibetan monasteries and viewpoints.', [], { isHiddenGem: true }),
];
