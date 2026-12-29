export type SacredHeritageType =
  | 'hindu_temple'
  | 'buddhist_monastery'
  | 'jain_temple'
  | 'sikh_gurdwara'
  | 'church_basilica'
  | 'mosque_dargah'
  | 'sacred_heritage'
  | 'shrine';

export const HERITAGE_TYPE_LABELS: Record<SacredHeritageType, string> = {
  hindu_temple: 'Hindu Temple',
  buddhist_monastery: 'Buddhist Monastery / Shrine',
  jain_temple: 'Jain Temple',
  sikh_gurdwara: 'Sikh Gurdwara',
  church_basilica: 'Church / Basilica',
  mosque_dargah: 'Mosque / Dargah',
  sacred_heritage: 'Sacred Heritage Site',
  shrine: 'Sacred Shrine',
};

export interface IndiaStateOrUtDef {
  code: string;
  name: string;
  isUnionTerritory: boolean;
  region: 'North' | 'South' | 'East' | 'West' | 'Central' | 'Northeast' | 'Islands';
  capital: string;
  tourismPortalUrl: string;
  tourismBoardName: string;
}

export interface TempleSeedDef {
  slug: string;
  name: string;
  aliases?: string[];
  heritageType: 'hindu_temple';
  stateCode: string;
  stateName: string;
  isUnionTerritory: boolean;
  district: string;
  city: string;
  lat: number;
  lng: number;
  deity: string;
  tradition: string;
  shortIntro: string;
  history: string;
  architecture: string;
  festivals: string[];
  pilgrimageCircuits: string[];
  bestSeason: string;
  officialWebsiteUrl?: string;
  tourismSourceUrl: string;
  tourismSourceName: string;
  nearbyAttractions: string[];
  nearestAirport: string;
  nearestRailway: string;
  isFamous: boolean;
  isHiddenGem: boolean;
}

export interface SacredPlaceSeedDef {
  slug: string;
  name: string;
  heritageType: Exclude<SacredHeritageType, 'hindu_temple'>;
  stateCode: string;
  stateName: string;
  isUnionTerritory: boolean;
  district: string;
  city: string;
  lat: number;
  lng: number;
  tradition: string;
  shortIntro: string;
  history: string;
  architecture: string;
  festivals: string[];
  bestSeason: string;
  officialWebsiteUrl?: string;
  tourismSourceUrl: string;
  tourismSourceName: string;
  nearbyAttractions: string[];
  isFamous: boolean;
  isHiddenGem: boolean;
}

export const ALL_INDIA_STATES_AND_UTS: IndiaStateOrUtDef[] = [
  // 28 States
  { code: 'AP', name: 'Andhra Pradesh', isUnionTerritory: false, region: 'South', capital: 'Amaravati', tourismPortalUrl: 'https://tourism.ap.gov.in/', tourismBoardName: 'Andhra Pradesh Tourism Development Corporation' },
  { code: 'AR', name: 'Arunachal Pradesh', isUnionTerritory: false, region: 'Northeast', capital: 'Itanagar', tourismPortalUrl: 'https://arunachaltourism.com/', tourismBoardName: 'Arunachal Pradesh Tourism' },
  { code: 'AS', name: 'Assam', isUnionTerritory: false, region: 'Northeast', capital: 'Dispur', tourismPortalUrl: 'https://tourism.assam.gov.in/', tourismBoardName: 'Assam Tourism' },
  { code: 'BR', name: 'Bihar', isUnionTerritory: false, region: 'East', capital: 'Patna', tourismPortalUrl: 'https://tourism.bihar.gov.in/', tourismBoardName: 'Bihar Tourism' },
  { code: 'CG', name: 'Chhattisgarh', isUnionTerritory: false, region: 'Central', capital: 'Raipur', tourismPortalUrl: 'https://www.chhattisgarhtourism.in/', tourismBoardName: 'Chhattisgarh Tourism Board' },
  { code: 'GA', name: 'Goa', isUnionTerritory: false, region: 'West', capital: 'Panaji', tourismPortalUrl: 'https://goa-tourism.com/', tourismBoardName: 'Goa Tourism' },
  { code: 'GJ', name: 'Gujarat', isUnionTerritory: false, region: 'West', capital: 'Gandhinagar', tourismPortalUrl: 'https://www.gujarattourism.com/', tourismBoardName: 'Gujarat Tourism' },
  { code: 'HR', name: 'Haryana', isUnionTerritory: false, region: 'North', capital: 'Chandigarh', tourismPortalUrl: 'https://haryanatourism.gov.in/', tourismBoardName: 'Haryana Tourism' },
  { code: 'HP', name: 'Himachal Pradesh', isUnionTerritory: false, region: 'North', capital: 'Shimla', tourismPortalUrl: 'https://himachaltourism.gov.in/', tourismBoardName: 'Himachal Pradesh Tourism' },
  { code: 'JH', name: 'Jharkhand', isUnionTerritory: false, region: 'East', capital: 'Ranchi', tourismPortalUrl: 'https://tourism.jharkhand.gov.in/', tourismBoardName: 'Jharkhand Tourism' },
  { code: 'KA', name: 'Karnataka', isUnionTerritory: false, region: 'South', capital: 'Bengaluru', tourismPortalUrl: 'https://www.karnatakatourism.org/', tourismBoardName: 'Karnataka Tourism' },
  { code: 'KL', name: 'Kerala', isUnionTerritory: false, region: 'South', capital: 'Thiruvananthapuram', tourismPortalUrl: 'https://www.keralatourism.org/', tourismBoardName: 'Kerala Tourism' },
  { code: 'MP', name: 'Madhya Pradesh', isUnionTerritory: false, region: 'Central', capital: 'Bhopal', tourismPortalUrl: 'https://www.mptourism.com/', tourismBoardName: 'Madhya Pradesh Tourism' },
  { code: 'MH', name: 'Maharashtra', isUnionTerritory: false, region: 'West', capital: 'Mumbai', tourismPortalUrl: 'https://www.maharashtratourism.gov.in/', tourismBoardName: 'Maharashtra Tourism' },
  { code: 'MN', name: 'Manipur', isUnionTerritory: false, region: 'Northeast', capital: 'Imphal', tourismPortalUrl: 'https://manipurtourism.gov.in/', tourismBoardName: 'Manipur Tourism' },
  { code: 'ML', name: 'Meghalaya', isUnionTerritory: false, region: 'Northeast', capital: 'Shillong', tourismPortalUrl: 'https://www.meghalayatourism.in/', tourismBoardName: 'Meghalaya Tourism' },
  { code: 'MZ', name: 'Mizoram', isUnionTerritory: false, region: 'Northeast', capital: 'Aizawl', tourismPortalUrl: 'https://tourism.mizoram.gov.in/', tourismBoardName: 'Mizoram Tourism' },
  { code: 'NL', name: 'Nagaland', isUnionTerritory: false, region: 'Northeast', capital: 'Kohima', tourismPortalUrl: 'https://tourism.nagaland.gov.in/', tourismBoardName: 'Nagaland Tourism' },
  { code: 'OD', name: 'Odisha', isUnionTerritory: false, region: 'East', capital: 'Bhubaneswar', tourismPortalUrl: 'https://odishatourism.gov.in/', tourismBoardName: 'Odisha Tourism' },
  { code: 'PB', name: 'Punjab', isUnionTerritory: false, region: 'North', capital: 'Chandigarh', tourismPortalUrl: 'https://punjabtourism.punjab.gov.in/', tourismBoardName: 'Punjab Tourism' },
  { code: 'RJ', name: 'Rajasthan', isUnionTerritory: false, region: 'North', capital: 'Jaipur', tourismPortalUrl: 'https://www.tourism.rajasthan.gov.in/', tourismBoardName: 'Rajasthan Tourism' },
  { code: 'SK', name: 'Sikkim', isUnionTerritory: false, region: 'Northeast', capital: 'Gangtok', tourismPortalUrl: 'https://www.sikkimtourism.gov.in/', tourismBoardName: 'Sikkim Tourism' },
  { code: 'TN', name: 'Tamil Nadu', isUnionTerritory: false, region: 'South', capital: 'Chennai', tourismPortalUrl: 'https://www.tamilnadutourism.tn.gov.in/', tourismBoardName: 'Tamil Nadu Tourism' },
  { code: 'TS', name: 'Telangana', isUnionTerritory: false, region: 'South', capital: 'Hyderabad', tourismPortalUrl: 'https://tourism.telangana.gov.in/', tourismBoardName: 'Telangana Tourism' },
  { code: 'TR', name: 'Tripura', isUnionTerritory: false, region: 'Northeast', capital: 'Agartala', tourismPortalUrl: 'https://tripuratourism.gov.in/', tourismBoardName: 'Tripura Tourism' },
  { code: 'UP', name: 'Uttar Pradesh', isUnionTerritory: false, region: 'North', capital: 'Lucknow', tourismPortalUrl: 'https://uptourism.gov.in/', tourismBoardName: 'Uttar Pradesh Tourism' },
  { code: 'UK', name: 'Uttarakhand', isUnionTerritory: false, region: 'North', capital: 'Dehradun', tourismPortalUrl: 'https://uttarakhandtourism.gov.in/', tourismBoardName: 'Uttarakhand Tourism' },
  { code: 'WB', name: 'West Bengal', isUnionTerritory: false, region: 'East', capital: 'Kolkata', tourismPortalUrl: 'https://wbtourism.gov.in/', tourismBoardName: 'West Bengal Tourism' },

  // 8 Union Territories
  { code: 'AN', name: 'Andaman and Nicobar Islands', isUnionTerritory: true, region: 'Islands', capital: 'Sri Vijaya Puram (Port Blair)', tourismPortalUrl: 'https://www.andamantourism.gov.in/', tourismBoardName: 'Andaman & Nicobar Tourism' },
  { code: 'CH', name: 'Chandigarh', isUnionTerritory: true, region: 'North', capital: 'Chandigarh', tourismPortalUrl: 'https://chandigarhtourism.gov.in/', tourismBoardName: 'Chandigarh Tourism' },
  { code: 'DN', name: 'Dadra and Nagar Haveli and Daman and Diu', isUnionTerritory: true, region: 'West', capital: 'Daman', tourismPortalUrl: 'https://ddd.gov.in/', tourismBoardName: 'DNH & DD Tourism' },
  { code: 'DL', name: 'Delhi', isUnionTerritory: true, region: 'North', capital: 'New Delhi', tourismPortalUrl: 'https://delhitourism.gov.in/', tourismBoardName: 'Delhi Tourism' },
  { code: 'JK', name: 'Jammu and Kashmir', isUnionTerritory: true, region: 'North', capital: 'Srinagar / Jammu', tourismPortalUrl: 'https://www.jktourism.jk.gov.in/', tourismBoardName: 'Jammu & Kashmir Tourism' },
  { code: 'LA', name: 'Ladakh', isUnionTerritory: true, region: 'North', capital: 'Leh', tourismPortalUrl: 'https://leh.nic.in/', tourismBoardName: 'Ladakh Tourism' },
  { code: 'LD', name: 'Lakshadweep', isUnionTerritory: true, region: 'Islands', capital: 'Kavaratti', tourismPortalUrl: 'https://www.lakshadweeptourism.com/', tourismBoardName: 'Lakshadweep Tourism' },
  { code: 'PY', name: 'Puducherry', isUnionTerritory: true, region: 'South', capital: 'Puducherry', tourismPortalUrl: 'https://tourism.py.gov.in/', tourismBoardName: 'Puducherry Tourism' },
];
