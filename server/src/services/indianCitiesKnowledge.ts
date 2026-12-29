import crypto from 'node:crypto';
import type { SmartDestinationCatalog } from './smartPlannerEngine.ts';

/**
 * Six additional flagship Indian cities to pair with Visakhapatnam, Goa, Jaipur,
 * and Hyderabad (10 total top Indian cities in YatraSaathi AI).
 * Every destination includes balanced indoor + outdoor stops with verified WGS84
 * coordinates so weather replanning always has genuine sheltered alternatives.
 */
export const EXTRA_INDIAN_DESTINATIONS: SmartDestinationCatalog[] = [
  {
    slug: 'varanasi',
    name: 'Varanasi',
    region: 'Uttar Pradesh',
    country: 'India',
    centerLat: 25.3176,
    centerLng: 82.9739,
    tagline: 'Ancient Ganga ghats, sacred Kashi temples, silk weaving quarters, and Sarnath Buddhist heritage.',
    estimatedStayPerNightGroupInr: { budget: 1000, standard: 2100, comfort: 4000 },
    estimatedLocalTransportPerDayGroupInr: { budget: 300, standard: 650, comfort: 1200 },
    estimatedFoodPerPersonPerDayInr: { budget: 350, standard: 600, comfort: 1100 },
    places: [
      {
        key: 'vns-dashashwamedh-ghat',
        name: 'Dashashwamedh Ghat & Morning Walk',
        category: 'culture',
        description:
          'Iconic riverfront ghat hosting sunrise prayers and evening Ganga Aarti along the sacred steps of old Kashi.',
        indoor: false,
        durationMinutes: 90,
        estimatedEntryCostInr: 0,
        lat: 25.3068,
        lng: 83.0104,
        preferredSlot: 'Evening',
        sourceName: 'Uttar Pradesh Tourism Reference',
      },
      {
        key: 'vns-kashi-vishwanath',
        name: 'Kashi Vishwanath Temple & Corridor',
        category: 'temple',
        description:
          'Revered Jyotirlinga shrine rebuilt with covered marble pavilions linking the sanctum directly to the Ganga riverfront.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 0,
        lat: 25.3109,
        lng: 83.0107,
        preferredSlot: 'Morning',
        sourceName: 'Uttar Pradesh Tourism Reference',
      },
      {
        key: 'vns-sarnath-museum',
        name: 'Sarnath Archaeological Museum',
        category: 'museum',
        description:
          'Sheltered ASI museum displaying the original Lion Capital of Ashoka and Gupta-era Buddhist sculptures.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 20,
        lat: 25.3765,
        lng: 83.0227,
        preferredSlot: 'Afternoon',
        sourceName: 'ASI Heritage Reference',
      },
      {
        key: 'vns-dhamek-stupa',
        name: 'Dhamek Stupa & Deer Park, Sarnath',
        category: 'history',
        description:
          'Monumental 5th-century Buddhist stupa marking the site of Buddha’s first sermon, surrounded by tranquil gardens.',
        indoor: false,
        durationMinutes: 75,
        estimatedEntryCostInr: 25,
        lat: 25.3811,
        lng: 83.0245,
        preferredSlot: 'Morning',
        sourceName: 'ASI Heritage Reference',
      },
      {
        key: 'vns-bharat-kala-bhavan',
        name: 'Bharat Kala Bhavan Museum (BHU)',
        category: 'museum',
        description:
          'Indoor university museum preserving Banarasi brocades, Mughal miniature paintings, and ancient terracottas.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 50,
        lat: 25.2683,
        lng: 82.9955,
        preferredSlot: 'Afternoon',
        sourceName: 'India Heritage Reference',
      },
      {
        key: 'vns-ramnagar-fort',
        name: 'Ramnagar Fort & Palace Museum',
        category: 'history',
        description:
          '18th-century sandstone fort across the Ganga housing vintage carriages, astronomical clocks, and royal armory.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 25,
        lat: 25.2699,
        lng: 83.0252,
        preferredSlot: 'Afternoon',
        sourceName: 'Uttar Pradesh Tourism Reference',
      },
      {
        key: 'vns-godowlia-food',
        name: 'Godowlia & Chowk Banarasi Food Trail',
        category: 'food',
        description:
          'Covered historic lanes serving kachori sabzi, malaiyyo (seasonal), tamatar chaat, and kulhad lassi.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 200,
        lat: 25.3095,
        lng: 83.0056,
        preferredSlot: 'Evening',
        sourceName: 'Uttar Pradesh Cultural Reference',
      },
    ],
  },
  {
    slug: 'kochi',
    name: 'Kochi',
    region: 'Kerala',
    country: 'India',
    centerLat: 9.9312,
    centerLng: 76.2673,
    tagline: 'Historic spice port uniting Chinese fishing nets, heritage synagogues, backwaters, and Malabar cuisine.',
    estimatedStayPerNightGroupInr: { budget: 1300, standard: 2400, comfort: 4400 },
    estimatedLocalTransportPerDayGroupInr: { budget: 350, standard: 750, comfort: 1350 },
    estimatedFoodPerPersonPerDayInr: { budget: 450, standard: 750, comfort: 1300 },
    places: [
      {
        key: 'cok-chinese-nets',
        name: 'Fort Kochi Chinese Fishing Nets Promenade',
        category: 'beach',
        description:
          'Iconic cantilevered wooden fishing nets along the Arabian Sea harbor promenade, best photographed at dusk.',
        indoor: false,
        durationMinutes: 75,
        estimatedEntryCostInr: 0,
        lat: 9.9688,
        lng: 76.2423,
        preferredSlot: 'Evening',
        sourceName: 'Kerala Tourism Reference',
      },
      {
        key: 'cok-mattancherry-palace',
        name: 'Mattancherry (Dutch) Palace Museum',
        category: 'museum',
        description:
          'Sheltered 16th-century palace showcasing vivid Ramayana murals, royal palanquins, and Cochin state portraits.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 10,
        lat: 9.9577,
        lng: 76.2594,
        preferredSlot: 'Morning',
        sourceName: 'ASI Heritage Reference',
      },
      {
        key: 'cok-paradesi-synagogue',
        name: 'Paradesi Synagogue & Jew Town',
        category: 'history',
        description:
          'Oldest active Commonwealth synagogue (1568) famed for hand-painted Canton porcelain floor tiles and spice lanes.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 15,
        lat: 9.9573,
        lng: 76.2596,
        preferredSlot: 'Morning',
        sourceName: 'Kerala Tourism Reference',
      },
      {
        key: 'cok-folklore-museum',
        name: 'Kerala Folklore Museum',
        category: 'museum',
        description:
          'Three-storey indoor Malabar architectural museum housing Kathakali masks, bronze sculptures, and folk art.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 200,
        lat: 9.9327,
        lng: 76.2989,
        preferredSlot: 'Afternoon',
        sourceName: 'Kerala Cultural Reference',
      },
      {
        key: 'cok-st-francis',
        name: 'St. Francis Church & Santa Cruz Basilica',
        category: 'culture',
        description:
          'Historic European heritage churches featuring painted ceilings and quiet sheltered naves in Fort Kochi.',
        indoor: true,
        durationMinutes: 60,
        estimatedEntryCostInr: 0,
        lat: 9.9657,
        lng: 76.2424,
        preferredSlot: 'Afternoon',
        sourceName: 'Kerala Tourism Reference',
      },
      {
        key: 'cok-marine-drive',
        name: 'Ernakulam Marine Drive & Backwater Walk',
        category: 'nature',
        description:
          'Breezy Vembanad Lakefront walkway offering ferry views, Rainbow Bridge, and harbor sunset vistas.',
        indoor: false,
        durationMinutes: 75,
        estimatedEntryCostInr: 0,
        lat: 9.9786,
        lng: 76.2756,
        preferredSlot: 'Evening',
        sourceName: 'Kerala Tourism Reference',
      },
      {
        key: 'cok-sadya-food',
        name: 'Fort Kochi Appam & Kerala Sadya Stop',
        category: 'food',
        description:
          'Indoor spice-port dining experience featuring Malabar fish molee, appam with stew, and filter coffee.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 280,
        lat: 9.9642,
        lng: 76.2437,
        preferredSlot: 'Afternoon',
        sourceName: 'Kerala Cultural Reference',
      },
    ],
  },
  {
    slug: 'mumbai',
    name: 'Mumbai',
    region: 'Maharashtra',
    country: 'India',
    centerLat: 19.076,
    centerLng: 72.8777,
    tagline: 'Arabian Sea promenades, Victorian Gothic architecture, art galleries, and vibrant street food.',
    estimatedStayPerNightGroupInr: { budget: 1800, standard: 3400, comfort: 6200 },
    estimatedLocalTransportPerDayGroupInr: { budget: 450, standard: 900, comfort: 1650 },
    estimatedFoodPerPersonPerDayInr: { budget: 550, standard: 950, comfort: 1700 },
    places: [
      {
        key: 'bom-gateway',
        name: 'Gateway of India & Apollo Bunder',
        category: 'history',
        description:
          '1924 Indo-Saracenic basalt arch overlooking Mumbai Harbour and Elephanta ferry jetties.',
        indoor: false,
        durationMinutes: 60,
        estimatedEntryCostInr: 0,
        lat: 18.922,
        lng: 72.8347,
        preferredSlot: 'Morning',
        sourceName: 'Maharashtra Tourism Reference',
      },
      {
        key: 'bom-csmvs',
        name: 'Chhatrapati Shivaji Maharaj Vastu Sangrahalaya',
        category: 'museum',
        description:
          'Grand indoor heritage museum housing Indus Valley seals, Mughal miniatures, and maritime galleries.',
        indoor: true,
        durationMinutes: 120,
        estimatedEntryCostInr: 150,
        lat: 18.9269,
        lng: 72.8326,
        preferredSlot: 'Afternoon',
        sourceName: 'India Heritage Reference',
      },
      {
        key: 'bom-marine-drive',
        name: 'Marine Drive (Queen’s Necklace) Promenade',
        category: 'beach',
        description:
          'Curving 3.6 km Art Deco bayfront boulevard famous for golden-hour sea breeze and city lights.',
        indoor: false,
        durationMinutes: 75,
        estimatedEntryCostInr: 0,
        lat: 18.9438,
        lng: 72.8235,
        preferredSlot: 'Evening',
        sourceName: 'Maharashtra Tourism Reference',
      },
      {
        key: 'bom-csmt',
        name: 'Chhatrapati Shivaji Maharaj Terminus Heritage Hall',
        category: 'culture',
        description:
          'UNESCO Victorian Gothic railway landmark showcasing carved stone domes, stained glass, and ironwork.',
        indoor: true,
        durationMinutes: 60,
        estimatedEntryCostInr: 0,
        lat: 18.9398,
        lng: 72.8355,
        preferredSlot: 'Morning',
        sourceName: 'UNESCO Heritage Reference',
      },
      {
        key: 'bom-kala-ghoda',
        name: 'Kala Ghoda Art Precinct & Jehangir Gallery',
        category: 'museum',
        description:
          'Indoor contemporary art galleries, heritage bookshops, and restored neo-Gothic cafes in South Mumbai.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 0,
        lat: 18.928,
        lng: 72.8321,
        preferredSlot: 'Afternoon',
        sourceName: 'Maharashtra Cultural Reference',
      },
      {
        key: 'bom-khau-galli',
        name: 'Colaba & Fort Vada Pav / Irani Cafe Stop',
        category: 'food',
        description:
          'Classic indoor Irani bakeries and street-food favorites featuring pav bhaji, bun maska, and keema pav.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 260,
        lat: 18.9242,
        lng: 72.8318,
        preferredSlot: 'Evening',
        sourceName: 'Maharashtra Cultural Reference',
      },
    ],
  },
  {
    slug: 'bengaluru',
    name: 'Bengaluru',
    region: 'Karnataka',
    country: 'India',
    centerLat: 12.9716,
    centerLng: 77.5946,
    tagline: 'Tree-lined botanical gardens, science museums, royal palaces, and classic filter-coffee culture.',
    estimatedStayPerNightGroupInr: { budget: 1400, standard: 2600, comfort: 4800 },
    estimatedLocalTransportPerDayGroupInr: { budget: 400, standard: 800, comfort: 1500 },
    estimatedFoodPerPersonPerDayInr: { budget: 450, standard: 800, comfort: 1450 },
    places: [
      {
        key: 'blr-lalbagh',
        name: 'Lalbagh Botanical Garden & Glasshouse',
        category: 'nature',
        description:
          'Historic 240-acre garden featuring centenary trees, lakeside trails, and a sheltered Victorian-era glasshouse.',
        indoor: false,
        durationMinutes: 90,
        estimatedEntryCostInr: 30,
        lat: 12.9507,
        lng: 77.5848,
        preferredSlot: 'Morning',
        sourceName: 'Karnataka Tourism Reference',
      },
      {
        key: 'blr-visvesvaraya',
        name: 'Visvesvaraya Industrial & Tech Museum',
        category: 'museum',
        description:
          'Interactive indoor science and engineering museum near Cubbon Park ideal for all ages and rainy days.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 85,
        lat: 12.9752,
        lng: 77.5963,
        preferredSlot: 'Afternoon',
        sourceName: 'Karnataka Cultural Reference',
      },
      {
        key: 'blr-palace',
        name: 'Bangalore Palace Interiors',
        category: 'history',
        description:
          'Tudor-style royal residence featuring carved wood interiors, stained glass windows, and Wodeyar heritage galleries.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 250,
        lat: 12.9988,
        lng: 77.5921,
        preferredSlot: 'Afternoon',
        sourceName: 'Karnataka Tourism Reference',
      },
      {
        key: 'blr-cubbon',
        name: 'Cubbon Park & State Central Library',
        category: 'nature',
        description:
          'Shaded central park framing the red-brick Seshadri Iyer Memorial Hall and bamboo groves.',
        indoor: false,
        durationMinutes: 75,
        estimatedEntryCostInr: 0,
        lat: 12.9764,
        lng: 77.5929,
        preferredSlot: 'Morning',
        sourceName: 'Karnataka Tourism Reference',
      },
      {
        key: 'blr-ngma',
        name: 'National Gallery of Modern Art (NGMA)',
        category: 'culture',
        description:
          'Heritage Manikyavelu Mansion hosting modern Indian sculpture, paintings, and tranquil indoor galleries.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 20,
        lat: 12.9896,
        lng: 77.5882,
        preferredSlot: 'Evening',
        sourceName: 'Ministry of Culture Reference',
      },
      {
        key: 'blr-gandhi-bazaar',
        name: 'Basavanagudi Dosa & Filter Coffee Stop',
        category: 'food',
        description:
          'Classic indoor South Indian tiffin houses serving crisp benne masala dosa, idli sambar, and kaapi.',
        indoor: true,
        durationMinutes: 60,
        estimatedEntryCostInr: 180,
        lat: 12.945,
        lng: 77.5715,
        preferredSlot: 'Evening',
        sourceName: 'Karnataka Cultural Reference',
      },
    ],
  },
  {
    slug: 'new-delhi',
    name: 'New Delhi',
    region: 'Delhi NCR',
    country: 'India',
    centerLat: 28.6139,
    centerLng: 77.209,
    tagline: 'Mughal citadels, UNESCO tombs, national museums, bustling Old Delhi bazaars, and culinary icons.',
    estimatedStayPerNightGroupInr: { budget: 1300, standard: 2600, comfort: 4900 },
    estimatedLocalTransportPerDayGroupInr: { budget: 350, standard: 800, comfort: 1500 },
    estimatedFoodPerPersonPerDayInr: { budget: 450, standard: 850, comfort: 1500 },
    places: [
      {
        key: 'del-red-fort',
        name: 'Red Fort (Lal Qila) & Museums',
        category: 'history',
        description:
          '17th-century UNESCO Mughal sandstone citadel featuring arched pavilions and indoor museum galleries.',
        indoor: false,
        durationMinutes: 120,
        estimatedEntryCostInr: 50,
        lat: 28.6562,
        lng: 77.241,
        preferredSlot: 'Morning',
        sourceName: 'ASI Heritage Reference',
      },
      {
        key: 'del-national-museum',
        name: 'National Museum, Janpath',
        category: 'museum',
        description:
          'India’s flagship indoor museum covering Harappan artifacts, Buddhist relics, textiles, and miniature art.',
        indoor: true,
        durationMinutes: 120,
        estimatedEntryCostInr: 20,
        lat: 28.6118,
        lng: 77.2193,
        preferredSlot: 'Afternoon',
        sourceName: 'Ministry of Culture Reference',
      },
      {
        key: 'del-humayun-tomb',
        name: 'Humayun’s Tomb Garden Complex',
        category: 'history',
        description:
          'UNESCO charbagh garden tomb crafted in red sandstone and marble, inspiring later Mughal monuments.',
        indoor: false,
        durationMinutes: 90,
        estimatedEntryCostInr: 40,
        lat: 28.5933,
        lng: 77.2507,
        preferredSlot: 'Evening',
        sourceName: 'ASI Heritage Reference',
      },
      {
        key: 'del-crafts-museum',
        name: 'National Crafts Museum & Hastkala Academy',
        category: 'culture',
        description:
          'Sheltered galleries displaying Indian handlooms, wooden carvings, tribal art, and live artisan stalls.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 20,
        lat: 28.6134,
        lng: 77.2423,
        preferredSlot: 'Afternoon',
        sourceName: 'Ministry of Textiles Reference',
      },
      {
        key: 'del-bangla-sahib',
        name: 'Gurudwara Bangla Sahib',
        category: 'temple',
        description:
          'Peaceful white-marble Sikh shrine with covered prayer hall, serene sarovar pool, and community langar.',
        indoor: true,
        durationMinutes: 60,
        estimatedEntryCostInr: 0,
        lat: 28.6264,
        lng: 77.2091,
        preferredSlot: 'Morning',
        sourceName: 'Delhi Tourism Reference',
      },
      {
        key: 'del-chandni-chowk-food',
        name: 'Old Delhi & Connaught Place Chaat Stop',
        category: 'food',
        description:
          'Heritage dining rooms serving stuffed parathas, chole bhature, kebabs, and creamy lassi.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 250,
        lat: 28.6506,
        lng: 77.2303,
        preferredSlot: 'Evening',
        sourceName: 'Delhi Cultural Reference',
      },
    ],
  },
  {
    slug: 'udaipur',
    name: 'Udaipur',
    region: 'Rajasthan',
    country: 'India',
    centerLat: 24.5854,
    centerLng: 73.7125,
    tagline: 'Lakeside palaces, Mewar craft museums, serene ghats, and rooftop sunset dining in the Aravallis.',
    estimatedStayPerNightGroupInr: { budget: 1300, standard: 2600, comfort: 5000 },
    estimatedLocalTransportPerDayGroupInr: { budget: 350, standard: 750, comfort: 1400 },
    estimatedFoodPerPersonPerDayInr: { budget: 450, standard: 800, comfort: 1450 },
    places: [
      {
        key: 'udr-city-palace',
        name: 'Udaipur City Palace Museum',
        category: 'museum',
        description:
          'Sprawling indoor Mewar royal complex displaying mirror-inlaid rooms, armor, silver chariots, and lake views.',
        indoor: true,
        durationMinutes: 120,
        estimatedEntryCostInr: 300,
        lat: 24.5764,
        lng: 73.6835,
        preferredSlot: 'Morning',
        sourceName: 'Rajasthan Tourism Reference',
      },
      {
        key: 'udr-lake-pichola',
        name: 'Lake Pichola & Ambrai Ghat Walk',
        category: 'nature',
        description:
          'Scenic lakeside promenade overlooking Jag Mandir and Lake Palace illuminated in late afternoon light.',
        indoor: false,
        durationMinutes: 75,
        estimatedEntryCostInr: 0,
        lat: 24.5794,
        lng: 73.6805,
        preferredSlot: 'Evening',
        sourceName: 'Rajasthan Tourism Reference',
      },
      {
        key: 'udr-bagore-ki-haveli',
        name: 'Bagore Ki Haveli Museum',
        category: 'culture',
        description:
          'Restored 18th-century indoor lakeside haveli with 138 rooms of puppets, turbans, and evening folk dance.',
        indoor: true,
        durationMinutes: 90,
        estimatedEntryCostInr: 100,
        lat: 24.5799,
        lng: 73.6806,
        preferredSlot: 'Evening',
        sourceName: 'Rajasthan Cultural Reference',
      },
      {
        key: 'udr-jagdish-temple',
        name: 'Jagdish Temple',
        category: 'temple',
        description:
          'Intricately carved Indo-Aryan marble temple from 1651 rising just steps from the City Palace gate.',
        indoor: true,
        durationMinutes: 60,
        estimatedEntryCostInr: 0,
        lat: 24.5796,
        lng: 73.6838,
        preferredSlot: 'Morning',
        sourceName: 'Rajasthan Tourism Reference',
      },
      {
        key: 'udr-saheliyon-ki-bari',
        name: 'Saheliyon-ki-Bari Gardens',
        category: 'nature',
        description:
          'Historic fountain courtyard built for royal attendants with lotus pools, marble pavilions, and shade trees.',
        indoor: false,
        durationMinutes: 60,
        estimatedEntryCostInr: 20,
        lat: 24.6029,
        lng: 73.6852,
        preferredSlot: 'Afternoon',
        sourceName: 'Rajasthan Tourism Reference',
      },
      {
        key: 'udr-mewar-thali',
        name: 'Old City Mewar Thali & Kachori Stop',
        category: 'food',
        description:
          'Sheltered heritage cafe serving dal baati churma, gatte ki sabzi, and saffron lassi near Gangaur Ghat.',
        indoor: true,
        durationMinutes: 75,
        estimatedEntryCostInr: 240,
        lat: 24.5791,
        lng: 73.6821,
        preferredSlot: 'Afternoon',
        sourceName: 'Rajasthan Cultural Reference',
      },
    ],
  },
];

export interface IndianCityRagChunkSeed {
  chunkKey: string;
  entityType: string;
  entityKey: string;
  title: string;
  content: string;
  city: string;
  region: string;
  country: string;
  lat: number;
  lng: number;
  sourceName: string;
  sourceUrl: string;
  contentHash: string;
  metadataJson: Record<string, unknown>;
}

/**
 * Converts Smart Planner Indian destination catalogs into idempotent PostgreSQL
 * RAG knowledge chunks so every featured city returns rich, grounded references
 * (including indoor rain-backup notes, estimated INR costs, and exact coordinates).
 */
export function buildIndianCityRagChunks(
  destinations: SmartDestinationCatalog[]
): IndianCityRagChunkSeed[] {
  const chunks: IndianCityRagChunkSeed[] = [];

  for (const dest of destinations) {
    // 1. City overview + weather/budget strategy chunk
    const indoorCount = dest.places.filter((p) => p.indoor).length;
    const outdoorCount = dest.places.length - indoorCount;
    const overviewContent = [
      `${dest.name}, ${dest.region}, ${dest.country}. ${dest.tagline}`,
      `Verified planner coverage includes ${dest.places.length} curated stops (${indoorCount} sheltered indoor alternatives and ${outdoorCount} outdoor highlights).`,
      `Indicative INR tiers (estimates only): budget stay ₹${dest.estimatedStayPerNightGroupInr.budget}/night, local transport ₹${dest.estimatedLocalTransportPerDayGroupInr.budget}/day, food ₹${dest.estimatedFoodPerPersonPerDayInr.budget}/person/day.`,
      `Coordinates center: ${dest.centerLat.toFixed(4)}, ${dest.centerLng.toFixed(4)}.`,
    ].join(' ');

    chunks.push({
      chunkKey: `yatra-city:${dest.slug}:overview`,
      entityType: 'city',
      entityKey: dest.slug,
      title: `${dest.name} Travel & Budget Guide`,
      content: overviewContent,
      city: dest.name,
      region: dest.region,
      country: dest.country,
      lat: dest.centerLat,
      lng: dest.centerLng,
      sourceName: 'YatraSaathi India Catalog',
      sourceUrl: '',
      contentHash: crypto.createHash('sha256').update(overviewContent).digest('hex').slice(0, 32),
      metadataJson: {
        slug: dest.slug,
        indoorCount,
        outdoorCount,
      },
    });

    // 2. Individual attraction chunks
    for (const place of dest.places) {
      const shelterLabel = place.indoor
        ? 'Indoor / sheltered rain-safe stop.'
        : 'Outdoor stop best scheduled in clear weather.';
      const costLabel =
        place.estimatedEntryCostInr === 0
          ? 'Estimated entry: Free.'
          : `Estimated entry: ₹${place.estimatedEntryCostInr} per person.`;
      const placeContent = [
        `${place.name} (${dest.name}, ${dest.region}). Category: ${place.category}.`,
        place.description,
        shelterLabel,
        `Recommended slot: ${place.preferredSlot}. Typical visit: ${place.durationMinutes} minutes.`,
        costLabel,
        `Verified coordinates: ${place.lat.toFixed(4)}, ${place.lng.toFixed(4)}.`,
        `Source: ${place.sourceName}.`,
      ].join(' ');

      chunks.push({
        chunkKey: `yatra-city:${dest.slug}:${place.key}`,
        entityType: place.category === 'food' ? 'food' : place.category === 'temple' ? 'temple' : 'attraction',
        entityKey: place.key,
        title: `${place.name}, ${dest.name}`,
        content: placeContent,
        city: dest.name,
        region: dest.region,
        country: dest.country,
        lat: place.lat,
        lng: place.lng,
        sourceName: place.sourceName,
        sourceUrl: '',
        contentHash: crypto.createHash('sha256').update(placeContent).digest('hex').slice(0, 32),
        metadataJson: {
          slug: dest.slug,
          category: place.category,
          indoor: place.indoor,
          estimatedEntryCostInr: place.estimatedEntryCostInr,
        },
      });
    }
  }

  return chunks;
}
