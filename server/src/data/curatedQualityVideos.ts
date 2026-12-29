export interface CuratedQualityVideoEntry {
  videoId: string;
  destinationKeys: string[];
  title: string;
  channelName: string;
  description: string;
  qualityTag: '4K' | 'HD';
  categoryHints: string[];
  priority: number;
  isOfficialBrand?: boolean;
}

/**
 * Hand-curated library of modern, high-resolution (HD/4K) travel videos sourced from
 * public search results and live-verified via YouTube oEmbed + maxresdefault.jpg (1280x720).
 * Every entry is re-verified at runtime via YouTube oEmbed (24h cache) so removed or
 * non-embeddable videos are automatically excluded.
 */
export const CURATED_QUALITY_VIDEOS: CuratedQualityVideoEntry[] = [
  // ---------- MUNNAR ----------
  {
    videoId: 'QjswCqmSGtc',
    destinationKeys: ['munnar', 'kerala', 'athirappilly', 'idukki'],
    title: 'Kerala in 4K | Stunning Drone Views of Munnar & Athirappilly Waterfalls',
    channelName: 'SEA HUB',
    description: 'Cinematic 4K aerial views across Munnar tea plantations, Athirappilly Waterfalls, and Kerala hill country.',
    qualityTag: '4K',
    categoryHints: ['destination-overview', 'nature-and-scenery', 'mountains-and-hill-stations', 'complete-travel-guide'],
    priority: 100,
  },
  {
    videoId: 'b7Cvt8SXot4',
    destinationKeys: ['munnar', 'kerala', 'idukki'],
    title: 'Munnar 4K Drone View | Top Station, Attukal Waterfalls & Echo Point',
    channelName: 'Joju_Wildjunket',
    description: 'Crisp 4K drone tour flying over Munnar Top Station, Echo Point, Photo Point, and surrounding tea estates.',
    qualityTag: '4K',
    categoryHints: ['top-tourist-attractions', 'nature-and-scenery', 'mountains-and-hill-stations', 'hidden-gems'],
    priority: 95,
  },
  {
    videoId: 'VqSCMtHQphQ',
    destinationKeys: ['munnar', 'kerala', 'idukki'],
    title: "Munnar - Kerala's Most Beautiful Hill Station | Complete Travel Guide",
    channelName: 'Bidur Travel Vlogs',
    description: 'Guided tour covering Gap Road, Kolukkumalai Sunrise Point, Top Station, and waterfalls around Munnar.',
    qualityTag: 'HD',
    categoryHints: ['complete-travel-guide', 'road-trips', 'local-experiences', 'family-travel'],
    priority: 90,
  },

  // ---------- ARAKU VALLEY ----------
  {
    videoId: 'NWiBFTd5aD0',
    destinationKeys: ['araku valley', 'araku', 'borra caves', 'andhra pradesh'],
    title: 'Ultimate Araku Valley Travel Guide: Top Things to Do and See',
    channelName: "Let's Discover India",
    description: 'Scenic travel guide exploring Araku Valley viewpoints, coffee plantations, and Borra Caves in the Eastern Ghats.',
    qualityTag: 'HD',
    categoryHints: ['complete-travel-guide', 'destination-overview', 'top-tourist-attractions', 'mountains-and-hill-stations'],
    priority: 100,
  },
  {
    videoId: 'XwGiKojkMYE',
    destinationKeys: ['araku valley', 'araku', 'borra caves'],
    title: 'Exploring Araku Valley! Borra Caves, Tribal Museum & Beautiful Waterfalls',
    channelName: '2infinitty',
    description: 'Full sightseeing itinerary featuring Galikonda View Point, Borra Caves, Tribal Museum, and waterfalls.',
    qualityTag: 'HD',
    categoryHints: ['road-trips', 'local-experiences', 'nature-and-scenery', 'family-travel'],
    priority: 95,
  },
  {
    videoId: 'cftcge-Xijk',
    destinationKeys: ['araku valley', 'araku'],
    title: 'Araku Valley Complete Travel Guide | Places to Visit & Things to Do',
    channelName: 'Apoorva Rao',
    description: 'Practical itinerary covering coffee estates, local food, viewpoints, and planning tips for Araku Valley.',
    qualityTag: 'HD',
    categoryHints: ['complete-travel-guide', 'budget-travel', 'food-and-local-cuisine', 'safety-and-travel-tips'],
    priority: 90,
  },
  {
    videoId: 's-AHnOkinvs',
    destinationKeys: ['araku valley', 'araku', 'borra caves'],
    title: 'Borra Caves Andhra Pradesh | Complete Guide Tour & Experience',
    channelName: 'Beryl YT',
    description: 'Walkthrough inside the 150-million-year-old limestone formations of Borra Caves near Araku Valley.',
    qualityTag: 'HD',
    categoryHints: ['historical-places', 'hidden-gems', 'adventure-activities', 'top-tourist-attractions'],
    priority: 85,
  },

  // ---------- LAMBASINGI ----------
  {
    videoId: 'K9ie6uGrFtk',
    destinationKeys: ['lambasingi', 'lammasingi', 'chintapalli'],
    title: 'Lambasingi - A Village Where You Can Touch the Clouds | 4K Aerial',
    channelName: 'Ravikanth K',
    description: '4K aerial drone footage capturing the misty winter hills and cloud-covered valleys of Lambasingi, Andhra Pradesh.',
    qualityTag: '4K',
    categoryHints: ['destination-overview', 'nature-and-scenery', 'mountains-and-hill-stations', 'hidden-gems', 'complete-travel-guide'],
    priority: 100,
  },

  // ---------- JAIPUR ----------
  {
    videoId: 'pgW4QnmR_Fk',
    destinationKeys: ['jaipur', 'pink city', 'rajasthan'],
    title: 'Top 10 Best Things to Do in Jaipur, India [Travel Guide 4K]',
    channelName: 'Globe Guide',
    description: '4K visual guide through Amber Fort, Hawa Mahal, City Palace, Jal Mahal, Jantar Mantar, and Nahargarh Fort.',
    qualityTag: '4K',
    categoryHints: ['complete-travel-guide', 'top-tourist-attractions', 'historical-places', 'destination-overview'],
    priority: 100,
  },
  {
    videoId: 'UYTYf6MwZj4',
    destinationKeys: ['jaipur', 'rajasthan', 'udaipur', 'jodhpur', 'jaisalmer'],
    title: 'Rajasthan in 4K - India Travel Guide',
    channelName: 'TRAVERART',
    description: 'Cinematic 4K journey through Jaipur, Udaipur, Jodhpur, Jaisalmer, and the royal palaces of Rajasthan.',
    qualityTag: '4K',
    categoryHints: ['destination-overview', 'culture-and-festivals', 'luxury-travel', 'historical-places'],
    priority: 95,
  },
  {
    videoId: 'yYK6mZcfh48',
    destinationKeys: ['jaipur', 'rajasthan', 'udaipur'],
    title: 'Top 10 Best Places to Visit in Rajasthan, India - Travel Guide 4K',
    channelName: 'Globe Motion',
    description: '4K highlights connecting Jaipur forts with Udaipur lakes, Jodhpur, Jaisalmer, and Ranthambore.',
    qualityTag: '4K',
    categoryHints: ['top-tourist-attractions', 'road-trips', 'family-travel'],
    priority: 90,
  },
  {
    videoId: 'IfVlYS-Q78s',
    destinationKeys: ['jaipur'],
    title: 'Jaipur Travel Guide | Best Places to Visit, Food, Budget & Itinerary',
    channelName: 'Distance between',
    description: 'Detailed Jaipur planning guide covering local Rajasthani food, sightseeing routes, and 2–3 day budgets.',
    qualityTag: 'HD',
    categoryHints: ['budget-travel', 'food-and-local-cuisine', 'safety-and-travel-tips', 'complete-travel-guide'],
    priority: 85,
  },

  // ---------- PARIS ----------
  {
    videoId: '129wSVuYjyU',
    destinationKeys: ['paris', 'france', 'eiffel tower'],
    title: 'Paris 4K Drone | The City of Light from Above',
    channelName: 'Explore The World 4K',
    description: 'Ultra-HD 4K drone cinematography over central Paris landmarks, golden-hour rooftops, and the illuminated skyline.',
    qualityTag: '4K',
    categoryHints: ['destination-overview', 'nature-and-scenery', 'luxury-travel', 'complete-travel-guide'],
    priority: 100,
  },
  {
    videoId: 'AQ6GmpMu5L8',
    destinationKeys: ['paris', 'france'],
    title: 'Paris Vacation Travel Guide | Expedia',
    channelName: 'Expedia',
    description: 'Classic Expedia guide to the Eiffel Tower, Louvre Museum, Arc de Triomphe, Notre-Dame, Montmartre, and Versailles.',
    qualityTag: 'HD',
    categoryHints: ['complete-travel-guide', 'top-tourist-attractions', 'historical-places', 'family-travel'],
    priority: 98,
    isOfficialBrand: true,
  },
  {
    videoId: 'Vc6eppAbYK4',
    destinationKeys: ['paris', 'france', 'louvre', 'eiffel tower'],
    title: 'Paris, France - Louvre to the Eiffel Tower - 4K HDR',
    channelName: 'Tourister',
    description: 'Crisp 4K HDR walking route from the Louvre Pyramid along the Seine River straight to the Eiffel Tower.',
    qualityTag: '4K',
    categoryHints: ['local-experiences', 'top-tourist-attractions', 'historical-places'],
    priority: 94,
  },
  {
    videoId: 'EAbQJYzPuVY',
    destinationKeys: ['paris', 'france'],
    title: 'Paris Drone View in 4K | Paris Skyline from Above',
    channelName: 'WanderVista',
    description: 'Smooth 4K aerial flights over the Eiffel Tower, Seine riverbanks, and classic Parisian architecture.',
    qualityTag: '4K',
    categoryHints: ['nature-and-scenery', 'destination-overview'],
    priority: 90,
  },
  {
    videoId: 'fn8VfNZk_H8',
    destinationKeys: ['paris', 'eiffel tower'],
    title: 'Eiffel Tower in Paris: A Tour of the Iconic Monument in 4K',
    channelName: 'Jean-Luc Ichard',
    description: 'Detailed 4K tour of the Eiffel Tower grounds, levels, and panoramic views across Paris.',
    qualityTag: '4K',
    categoryHints: ['top-tourist-attractions', 'historical-places', 'culture-and-festivals'],
    priority: 86,
  },

  // ---------- BALI ----------
  {
    videoId: 'soJ3uXXt8uo',
    destinationKeys: ['bali', 'ubud', 'seminyak', 'nusa dua', 'indonesia'],
    title: 'Bali Travel Guide 2026: Must-See Places in Ubud, Seminyak & Nusa Dua',
    channelName: 'Expedia',
    description: 'Official Expedia neighborhood guide covering Ubud jungle temples, Seminyak beaches, Sanur, and Uluwatu cliffs.',
    qualityTag: '4K',
    categoryHints: ['complete-travel-guide', 'top-tourist-attractions', 'beaches-and-islands', 'destination-overview'],
    priority: 100,
    isOfficialBrand: true,
  },
  {
    videoId: 'MCHotu8NC-8',
    destinationKeys: ['bali', 'ubud', 'seminyak', 'indonesia'],
    title: "The ONLY Bali Travel Guide You'll Ever Need",
    channelName: 'Island Hopper TV',
    description: 'In-depth 4K Bali tour spanning Kuta, Seminyak beach clubs, Ubud rice terraces, and sacred water temples.',
    qualityTag: '4K',
    categoryHints: ['complete-travel-guide', 'culture-and-festivals', 'hotels-and-resorts', 'local-experiences'],
    priority: 96,
  },
  {
    videoId: 'fe0EeQ2wYv4',
    destinationKeys: ['bali', 'amed', 'indonesia'],
    title: "Amed Bali 4K – Volcanic Beaches, Crystal Waters & Bali's Hidden Paradise",
    channelName: 'Peaceful Soul',
    description: 'Scenic 4K tour of East Bali volcanic coastline, calm blue waters, and dramatic views of Mount Agung.',
    qualityTag: '4K',
    categoryHints: ['beaches-and-islands', 'hidden-gems', 'nature-and-scenery'],
    priority: 92,
  },
  {
    videoId: '7zLACY4cBr0',
    destinationKeys: ['bali', 'indonesia'],
    title: 'Bali 4K Scenic Relaxation Film',
    channelName: 'Relaxation Film',
    description: 'High-resolution 4K aerial scenery showcasing Bali lush rice terraces, waterfalls, temples, and turquoise coasts.',
    qualityTag: '4K',
    categoryHints: ['nature-and-scenery', 'luxury-travel', 'destination-overview'],
    priority: 88,
  },

  // ---------- TOKYO ----------
  {
    videoId: 'TUBDzfl5Hrk',
    destinationKeys: ['tokyo', 'shibuya', 'japan'],
    title: 'Tokyo Walking Tour 4K | Shibuya Crossing & Shibuya Streets',
    channelName: 'HP Walking Tours',
    description: 'Immersive 4K 60fps street walk through Shibuya Scramble Crossing, glowing neon avenues, and Tokyo nightlife.',
    qualityTag: '4K',
    categoryHints: ['destination-overview', 'local-experiences', 'complete-travel-guide', 'culture-and-festivals'],
    priority: 100,
  },
  {
    videoId: 'd4afEbvEq4k',
    destinationKeys: ['tokyo', 'japan'],
    title: 'Tokyo City Video Guide | Expedia',
    channelName: 'Expedia.com.au',
    description: 'Expedia overview highlighting Senso-ji Temple, Tokyo transit, food markets, and modern skyline districts.',
    qualityTag: 'HD',
    categoryHints: ['complete-travel-guide', 'top-tourist-attractions', 'food-and-local-cuisine', 'safety-and-travel-tips'],
    priority: 96,
    isOfficialBrand: true,
  },
  {
    videoId: 'Gao47j1rm3c',
    destinationKeys: ['tokyo', 'shibuya', 'japan'],
    title: 'Shibuya Walking Tour 2026 [4K, 60fps]',
    channelName: 'HP Walking Tours',
    description: 'Smooth 4K 60fps walking tour exploring Tokyo shopping hubs, side streets, and urban architecture.',
    qualityTag: '4K',
    categoryHints: ['local-experiences', 'top-tourist-attractions', 'hidden-gems'],
    priority: 92,
  },

  // ---------- LADAKH ----------
  {
    videoId: 'imkrgWBYlN8',
    destinationKeys: ['ladakh', 'leh', 'leh & ladakh', 'pangong', 'nubra valley'],
    title: 'Ladakh Travel Guide 2026 | 8 Days of Incredible Landscapes | Leh to Pangong',
    channelName: 'Heaven Explorer',
    description: 'Complete 8-day Leh Ladakh itinerary covering Nubra Valley, Turtuk, high mountain passes, and Pangong Lake.',
    qualityTag: 'HD',
    categoryHints: ['complete-travel-guide', 'road-trips', 'mountains-and-hill-stations', 'destination-overview'],
    priority: 100,
  },
  {
    videoId: 'IQWV3qCCnDQ',
    destinationKeys: ['ladakh', 'leh', 'leh & ladakh'],
    title: 'Leh Ladakh Trip Full Guide | Budget & 6–7 Day Itinerary & Tips',
    channelName: 'Distance between',
    description: 'Route breakdown, hotel advice, permits, and budget guide for planning a Leh Ladakh road trip or flight.',
    qualityTag: 'HD',
    categoryHints: ['budget-travel', 'safety-and-travel-tips', 'adventure-activities', 'road-trips'],
    priority: 95,
  },
  {
    videoId: 'f1nz6Ztx9mo',
    destinationKeys: ['ladakh', 'leh', 'leh & ladakh'],
    title: 'Leh Ladakh Itinerary | Complete Travel Guide | Stay, Budget & Activities',
    channelName: 'Resty Neha Vlogs',
    description: 'Practical stay recommendations, sightseeing order, and acclimatization tips across Leh, Nubra, and Pangong.',
    qualityTag: 'HD',
    categoryHints: ['hotels-and-resorts', 'complete-travel-guide', 'family-travel'],
    priority: 90,
  },

  // ---------- GOA ----------
  {
    videoId: 'YYVIweAyIcI',
    destinationKeys: ['goa', 'south goa', 'north goa'],
    title: 'Goa 4K India – Travel Film',
    channelName: 'Mesmerizing Time',
    description: 'Cinematic 4K film spanning Goa beaches, historic Portuguese forts, churches, waterfalls, and coastal sunsets.',
    qualityTag: '4K',
    categoryHints: ['destination-overview', 'beaches-and-islands', 'nature-and-scenery', 'complete-travel-guide'],
    priority: 100,
  },
  {
    videoId: 'Jv7p4_1lVas',
    destinationKeys: ['goa', 'south goa', 'palolem', 'colva', 'benaulim'],
    title: 'South Goa in 4K with Drone | Palolem, Benaulim & Colva Beach',
    channelName: 'Jayesh & Shreya',
    description: '4K drone views over South Goa serene shoreline including Palolem, Benaulim, and Colva beaches.',
    qualityTag: '4K',
    categoryHints: ['beaches-and-islands', 'nature-and-scenery', 'hidden-gems'],
    priority: 96,
  },
  {
    videoId: 'X7gTuo9gU7U',
    destinationKeys: ['goa', 'south goa'],
    title: "South Goa's Most Beautiful Beaches & Best Things To Do | 4K Travel Vlog",
    channelName: 'Ride with Happy',
    description: '4K cinematic travel vlog featuring quiet southern beaches, coastal viewpoints, and DJI aerial shots.',
    qualityTag: '4K',
    categoryHints: ['top-tourist-attractions', 'beaches-and-islands', 'luxury-travel'],
    priority: 92,
  },
  {
    videoId: 'F7wkloSsFyQ',
    destinationKeys: ['goa', 'south goa', 'agonda', 'palolem'],
    title: 'Complete South Goa Guide | Agonda, Palolem, Talpona & Cabo de Rama',
    channelName: 'Aam Yatri',
    description: 'Detailed guide exploring the peaceful beaches, forts, cafes, and scenic coastal roads of South Goa.',
    qualityTag: 'HD',
    categoryHints: ['complete-travel-guide', 'food-and-local-cuisine', 'road-trips', 'local-experiences'],
    priority: 88,
  },

  // ---------- UDAIPUR ----------
  {
    videoId: '5sf0RcjLcgw',
    destinationKeys: ['udaipur', 'rajasthan'],
    title: 'Udaipur Travel Guide: Best Places to Visit, Stay & Eat',
    channelName: 'Mashemel Travel',
    description: 'Comprehensive guide to Lake Pichola, City Palace, Jagdish Temple, rooftop stays, and local dining.',
    qualityTag: 'HD',
    categoryHints: ['complete-travel-guide', 'hotels-and-resorts', 'food-and-local-cuisine', 'destination-overview'],
    priority: 95,
  },
  {
    videoId: 'xEj6ynkwnZE',
    destinationKeys: ['udaipur'],
    title: 'Travel Udaipur Like a Local | Complete Udaipur Tour Plan',
    channelName: 'Xplore The Earth',
    description: 'Zone-by-zone Udaipur itinerary covering palaces, hidden lakes, local transport, and daily cost tips.',
    qualityTag: 'HD',
    categoryHints: ['local-experiences', 'budget-travel', 'top-tourist-attractions'],
    priority: 90,
  },
  {
    videoId: 'RrBDGIa-t8I',
    destinationKeys: ['udaipur'],
    title: 'Udaipur Tourist Places | Itinerary & Tour Budget Guide',
    channelName: 'Distance between',
    description: 'Best season tips, day-wise sightseeing plan, and budget estimates for visiting Udaipur.',
    qualityTag: 'HD',
    categoryHints: ['budget-travel', 'safety-and-travel-tips', 'family-travel'],
    priority: 85,
  },

  // ---------- LONDON ----------
  {
    videoId: '45ETZ1xvHS0',
    destinationKeys: ['london', 'uk', 'united kingdom', 'england'],
    title: 'London Vacation Travel Guide | Expedia',
    channelName: 'Expedia',
    description: 'Official Expedia tour of Tower Bridge, Big Ben, Buckingham Palace, Westminster, the British Museum, and Camden.',
    qualityTag: 'HD',
    categoryHints: ['complete-travel-guide', 'destination-overview', 'top-tourist-attractions', 'historical-places'],
    priority: 100,
    isOfficialBrand: true,
  },

  // ---------- DUBAI ----------
  {
    videoId: 'JrH-MDJKpqU',
    destinationKeys: ['dubai', 'uae', 'burj khalifa'],
    title: 'Dubai 4K Downtown Walking Tour | Burj Khalifa & City Life',
    channelName: 'Dubai Wanderscape',
    description: 'Crisp 4K walk through Downtown Dubai featuring Burj Khalifa, Dubai Mall boulevard, and modern city life.',
    qualityTag: '4K',
    categoryHints: ['destination-overview', 'complete-travel-guide', 'luxury-travel', 'top-tourist-attractions'],
    priority: 100,
  },

  // ---------- TEMPLES & SACRED HERITAGE (LIVE-OEMBED-VERIFIED HD/4K) ----------
  {
    videoId: 'PviTgcD8DF0',
    destinationKeys: ['tirupati', 'tirumala', 'sri-venkateswara-tirumala', 'sri venkateswara swamy temple, tirumala', 'tirupati balaji'],
    title: 'Tirupati Balaji Temple Darshan | Tour Guide Vlog | Tirumala Temple',
    channelName: 'Traveller Dilkhush',
    description: 'Guided walkthrough of Tirumala Sri Venkateswara Swamy Temple, pilgrimage travel flow, and hilltop surroundings.',
    qualityTag: 'HD',
    categoryHints: ['temple-overview', 'darshan-guide', 'pilgrimage-travel-guide', 'complete-destination-tour', 'complete-travel-guide'],
    priority: 100,
  },
  {
    videoId: 'sFcqahrrxTo',
    destinationKeys: ['srisailam', 'srisailam-mallikarjuna', 'sri bhramaramba mallikarjuna swamy temple, srisailam', 'mallikarjuna'],
    title: 'Srisailam Mallikarjuna Jyotirlinga | Complete Tour Guide',
    channelName: 'Wanderer Sachin',
    description: 'Complete travel guide covering Srisailam Mallikarjuna Jyotirlinga, Nallamala hill route, and pilgrimage highlights.',
    qualityTag: 'HD',
    categoryHints: ['temple-overview', 'pilgrimage-travel-guide', 'darshan-guide', 'complete-destination-tour', 'travel-tips'],
    priority: 100,
  },
  {
    videoId: 'J89xAbDI5xY',
    destinationKeys: ['varanasi', 'kashi', 'kashi-vishwanath-varanasi', 'shri kashi vishwanath temple, varanasi', 'banaras'],
    title: 'Varanasi Complete Guide | Kashi Vishwanath Darshan, Itinerary & Places to Visit',
    channelName: 'Distance between',
    description: 'Comprehensive guide to Kashi Vishwanath Dham, Ganga ghats, darshan planning, and nearby heritage spots.',
    qualityTag: 'HD',
    categoryHints: ['temple-overview', 'darshan-guide', 'pilgrimage-travel-guide', 'complete-destination-tour', 'complete-travel-guide'],
    priority: 100,
  },
  {
    videoId: 'qSk7jAHiKok',
    destinationKeys: ['madurai', 'meenakshi', 'meenakshi-amman-madurai', 'meenakshi sundareswarar temple, madurai'],
    title: 'Madurai Evening Walk | Meenakshi Temple Area Walking Tour | 4K 60FPS',
    channelName: 'Roads 4K - Travel Videos',
    description: 'Ultra-crisp 4K 60FPS walk through the vibrant streets and towering Dravidian gopurams surrounding Madurai Meenakshi Temple.',
    qualityTag: '4K',
    categoryHints: ['temple-overview', 'architecture', 'local-food-and-culture', 'complete-destination-tour', 'destination-overview'],
    priority: 100,
  },
  {
    videoId: 'nFrCCphWLO0',
    destinationKeys: ['kedarnath', 'kedarnath-temple-uttarakhand', 'shri kedarnath dham', 'char dham'],
    title: 'Kedarnath Yatra Complete Guide | Budget, Itinerary, Registration & Route',
    channelName: 'Distance between',
    description: 'Practical Char Dham planning guide covering Kedarnath registration, trek route, itinerary, and mountain travel tips.',
    qualityTag: 'HD',
    categoryHints: ['pilgrimage-travel-guide', 'travel-tips', 'darshan-guide', 'complete-destination-tour'],
    priority: 98,
  },
  {
    videoId: 'YDEAElH4NTw',
    destinationKeys: ['kedarnath', 'kedarnath-temple-uttarakhand', 'shri kedarnath dham', 'uttarakhand'],
    title: 'Epic Journey to Kedarnath Temple in 4K, Uttarakhand',
    channelName: "She' Walkin",
    description: '4K visual pilgrimage capturing the Himalayan trail, valley views, and sacred Kedarnath temple precinct.',
    qualityTag: '4K',
    categoryHints: ['temple-overview', 'architecture', 'nature-and-scenery', 'complete-destination-tour'],
    priority: 100,
  },
  {
    videoId: '6hB12lnjS9A',
    destinationKeys: ['hampi', 'virupaksha', 'virupaksha-temple-hampi', 'virupaksha temple, hampi', 'karnataka'],
    title: 'Virupaksha Temple Hampi | Mysteries & Architecture | Karnataka | 4K',
    channelName: 'Chiku The Explorer',
    description: '4K showcase exploring the gopuram, carvings, history, and pinhole-shadow chamber of Virupaksha Temple in Hampi.',
    qualityTag: '4K',
    categoryHints: ['temple-overview', 'temple-history', 'architecture', 'historical-places', 'destination-overview'],
    priority: 100,
  },
  {
    videoId: 'ZFt4HkFLMZA',
    destinationKeys: ['puri', 'jagannath', 'jagannath-temple-puri', 'shree jagannath temple, puri', 'odisha'],
    title: 'Jagannath Puri Temple | Complete Details | Puri Tour | Odisha | 4K',
    channelName: 'Chiku The Explorer',
    description: '4K tour highlighting Kalinga architecture, surrounding Parikrama corridor, and pilgrimage traditions of Puri.',
    qualityTag: '4K',
    categoryHints: ['temple-overview', 'architecture', 'pilgrimage-travel-guide', 'complete-destination-tour'],
    priority: 100,
  },
  {
    videoId: 'OJHpVQKl0cw',
    destinationKeys: ['puri', 'jagannath', 'jagannath-temple-puri', 'shree jagannath temple, puri'],
    title: 'Jagannath Puri Darshan | Complete Tour Guide & Travel Information',
    channelName: 'India Travel Tribe | Bhavna',
    description: 'Step-by-step visitor guide to Puri Jagannath darshan, nearby attractions, and local food tips.',
    qualityTag: 'HD',
    categoryHints: ['darshan-guide', 'pilgrimage-travel-guide', 'local-food-and-culture', 'travel-tips'],
    priority: 95,
  },

  // ---------- GLOBAL LANDMARKS (LIVE-OEMBED-VERIFIED HD/4K) ----------
  {
    videoId: 'vIdduBLGiRU',
    destinationKeys: ['taj mahal', 'agra', 'india', 'in', 'in-taj-mahal'],
    title: 'Taj Mahal, Agra: Ultimate Visual Guide & Full Tour',
    channelName: 'rakstreams',
    description: 'Crisp full tour walking through the grand gateway, reflecting pools, marble artistry, and Yamuna River views.',
    qualityTag: 'HD',
    categoryHints: ['destination-overview', 'complete-travel-guide', 'historical-places', 'top-tourist-attractions'],
    priority: 100,
  },
  {
    videoId: 'C2qYN8p_L9Y',
    destinationKeys: ['colosseum', 'rome', 'italy', 'it', 'it-colosseum'],
    title: 'Colosseum Walking Tour - 4K Rome, Italy',
    channelName: 'Luxury Traveler',
    description: 'High-resolution 4K walkthrough around and inside the ancient Colosseum amphitheatre in Rome.',
    qualityTag: '4K',
    categoryHints: ['destination-overview', 'historical-places', 'architecture', 'top-tourist-attractions'],
    priority: 100,
  },
  {
    videoId: 'hoCKwTyFq_w',
    destinationKeys: ['rome', 'italy', 'it', 'colosseum'],
    title: 'Rome, Italy 4K Walking Tour | Colosseum, Pantheon & Historic Streets',
    channelName: 'PixelPulse Travels',
    description: 'Cinematic 4K walking tour across Rome’s Colosseum, Pantheon, squares, and neighborhood cafes.',
    qualityTag: '4K',
    categoryHints: ['complete-travel-guide', 'local-experiences', 'food-and-local-cuisine', 'destination-overview'],
    priority: 98,
  },
  {
    videoId: 'WJmMiLubgzQ',
    destinationKeys: ['mount fuji', 'fuji', 'japan', 'jp', 'jp-mount-fuji'],
    title: '4K From Tokyo To Mount Fuji | One Day Trip Experience',
    channelName: 'Archwalks',
    description: 'Crisp 4K day-trip guide showcasing views, lakes, and rail journey from Tokyo to Mount Fuji.',
    qualityTag: '4K',
    categoryHints: ['complete-travel-guide', 'road-trips', 'nature-and-scenery', 'top-tourist-attractions'],
    priority: 98,
  },
  {
    videoId: 'oU108JMh28E',
    destinationKeys: ['mount fuji', 'fuji', 'japan', 'jp', 'jp-mount-fuji'],
    title: "Mount Fuji: Japan's Iconic Peak 4K | Cinematic Travel Video",
    channelName: 'Traveling Faze',
    description: 'Cinematic 4K aerial and lakeside perspectives of Mount Fuji across changing light.',
    qualityTag: '4K',
    categoryHints: ['destination-overview', 'nature-and-scenery', 'mountains-and-hill-stations'],
    priority: 100,
  },
];

export function findCuratedVideosForDestination(
  rawQueries: string[],
  categorySlug: string
): CuratedQualityVideoEntry[] {
  const normalizedQueries = rawQueries
    .map((q) => q.trim().toLowerCase())
    .filter((q) => q.length >= 2);
  if (normalizedQueries.length === 0) return [];

  const matched = new Map<string, { entry: CuratedQualityVideoEntry; score: number }>();

  for (const entry of CURATED_QUALITY_VIDEOS) {
    let bestKeyScore = 0;
    for (const q of normalizedQueries) {
      for (const key of entry.destinationKeys) {
        if (q === key) {
          bestKeyScore = Math.max(bestKeyScore, 100);
        } else if (
          (q.length >= 4 && key.includes(q)) ||
          (key.length >= 4 && q.includes(key))
        ) {
          bestKeyScore = Math.max(bestKeyScore, 70);
        }
      }
    }
    if (bestKeyScore === 0) continue;

    // Slight tie-breaker bonus if entry matches selected category
    const categoryBonus = entry.categoryHints.includes(categorySlug) ? 25 : 0;
    const qualityBonus = entry.qualityTag === '4K' ? 12 : 0;
    const total = bestKeyScore + categoryBonus + qualityBonus + entry.priority * 0.25;

    const existing = matched.get(entry.videoId);
    if (!existing || total > existing.score) {
      matched.set(entry.videoId, { entry, score: total });
    }
  }

  return Array.from(matched.values())
    .sort((a, b) => b.score - a.score)
    .map((m) => m.entry);
}
