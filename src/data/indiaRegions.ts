export interface IndiaRegionRecord {
  code: string;
  name: string;
  type: 'state' | 'union_territory';
  capital: string;
  zone: 'North' | 'South' | 'East' | 'West' | 'Central' | 'Northeast' | 'Islands';
  officialTourismUrl: string;
}

export const INDIA_STATES_AND_UTS: IndiaRegionRecord[] = [
  // 28 States
  { code: 'AP', name: 'Andhra Pradesh', type: 'state', capital: 'Amaravati', zone: 'South', officialTourismUrl: 'https://tourism.ap.gov.in/' },
  { code: 'AR', name: 'Arunachal Pradesh', type: 'state', capital: 'Itanagar', zone: 'Northeast', officialTourismUrl: 'https://arunachaltourism.com/' },
  { code: 'AS', name: 'Assam', type: 'state', capital: 'Dispur', zone: 'Northeast', officialTourismUrl: 'https://tourism.assam.gov.in/' },
  { code: 'BR', name: 'Bihar', type: 'state', capital: 'Patna', zone: 'East', officialTourismUrl: 'https://tourism.bihar.gov.in/' },
  { code: 'CG', name: 'Chhattisgarh', type: 'state', capital: 'Raipur', zone: 'Central', officialTourismUrl: 'https://chhattisgarhtourism.in/' },
  { code: 'GA', name: 'Goa', type: 'state', capital: 'Panaji', zone: 'West', officialTourismUrl: 'https://goatourism.gov.in/' },
  { code: 'GJ', name: 'Gujarat', type: 'state', capital: 'Gandhinagar', zone: 'West', officialTourismUrl: 'https://www.gujarattourism.com/' },
  { code: 'HR', name: 'Haryana', type: 'state', capital: 'Chandigarh', zone: 'North', officialTourismUrl: 'https://haryanatourism.gov.in/' },
  { code: 'HP', name: 'Himachal Pradesh', type: 'state', capital: 'Shimla', zone: 'North', officialTourismUrl: 'https://himachaltourism.gov.in/' },
  { code: 'JH', name: 'Jharkhand', type: 'state', capital: 'Ranchi', zone: 'East', officialTourismUrl: 'https://tourism.jharkhand.gov.in/' },
  { code: 'KA', name: 'Karnataka', type: 'state', capital: 'Bengaluru', zone: 'South', officialTourismUrl: 'https://karnatakatourism.org/' },
  { code: 'KL', name: 'Kerala', type: 'state', capital: 'Thiruvananthapuram', zone: 'South', officialTourismUrl: 'https://www.keralatourism.org/' },
  { code: 'MP', name: 'Madhya Pradesh', type: 'state', capital: 'Bhopal', zone: 'Central', officialTourismUrl: 'https://www.mptourism.com/' },
  { code: 'MH', name: 'Maharashtra', type: 'state', capital: 'Mumbai', zone: 'West', officialTourismUrl: 'https://www.maharashtratourism.gov.in/' },
  { code: 'MN', name: 'Manipur', type: 'state', capital: 'Imphal', zone: 'Northeast', officialTourismUrl: 'https://manipurtourism.gov.in/' },
  { code: 'ML', name: 'Meghalaya', type: 'state', capital: 'Shillong', zone: 'Northeast', officialTourismUrl: 'https://www.meghalayatourism.in/' },
  { code: 'MZ', name: 'Mizoram', type: 'state', capital: 'Aizawl', zone: 'Northeast', officialTourismUrl: 'https://tourism.mizoram.gov.in/' },
  { code: 'NL', name: 'Nagaland', type: 'state', capital: 'Kohima', zone: 'Northeast', officialTourismUrl: 'https://tourism.nagaland.gov.in/' },
  { code: 'OD', name: 'Odisha', type: 'state', capital: 'Bhubaneswar', zone: 'East', officialTourismUrl: 'https://odishatourism.gov.in/' },
  { code: 'PB', name: 'Punjab', type: 'state', capital: 'Chandigarh', zone: 'North', officialTourismUrl: 'https://punjabtourism.punjab.gov.in/' },
  { code: 'RJ', name: 'Rajasthan', type: 'state', capital: 'Jaipur', zone: 'North', officialTourismUrl: 'https://www.tourism.rajasthan.gov.in/' },
  { code: 'SK', name: 'Sikkim', type: 'state', capital: 'Gangtok', zone: 'Northeast', officialTourismUrl: 'https://www.sikkimtourism.gov.in/' },
  { code: 'TN', name: 'Tamil Nadu', type: 'state', capital: 'Chennai', zone: 'South', officialTourismUrl: 'https://www.tamilnadutourism.tn.gov.in/' },
  { code: 'TS', name: 'Telangana', type: 'state', capital: 'Hyderabad', zone: 'South', officialTourismUrl: 'https://tourism.telangana.gov.in/' },
  { code: 'TR', name: 'Tripura', type: 'state', capital: 'Agartala', zone: 'Northeast', officialTourismUrl: 'https://tripuratourism.gov.in/' },
  { code: 'UP', name: 'Uttar Pradesh', type: 'state', capital: 'Lucknow', zone: 'North', officialTourismUrl: 'https://uptourism.gov.in/' },
  { code: 'UK', name: 'Uttarakhand', type: 'state', capital: 'Dehradun', zone: 'North', officialTourismUrl: 'https://uttarakhandtourism.gov.in/' },
  { code: 'WB', name: 'West Bengal', type: 'state', capital: 'Kolkata', zone: 'East', officialTourismUrl: 'https://www.wbtourism.gov.in/' },

  // 8 Union Territories
  { code: 'AN', name: 'Andaman and Nicobar Islands', type: 'union_territory', capital: 'Sri Vijaya Puram (Port Blair)', zone: 'Islands', officialTourismUrl: 'https://www.andamantourism.gov.in/' },
  { code: 'CH', name: 'Chandigarh', type: 'union_territory', capital: 'Chandigarh', zone: 'North', officialTourismUrl: 'https://chandigarhtourism.gov.in/' },
  { code: 'DN', name: 'Dadra and Nagar Haveli and Daman and Diu', type: 'union_territory', capital: 'Daman', zone: 'West', officialTourismUrl: 'https://daman.nic.in/' },
  { code: 'DL', name: 'Delhi', type: 'union_territory', capital: 'New Delhi', zone: 'North', officialTourismUrl: 'https://delhitourism.gov.in/' },
  { code: 'JK', name: 'Jammu and Kashmir', type: 'union_territory', capital: 'Srinagar / Jammu', zone: 'North', officialTourismUrl: 'https://www.jktourism.jk.gov.in/' },
  { code: 'LA', name: 'Ladakh', type: 'union_territory', capital: 'Leh', zone: 'North', officialTourismUrl: 'https://ladakh.nic.in/' },
  { code: 'LD', name: 'Lakshadweep', type: 'union_territory', capital: 'Kavaratti', zone: 'Islands', officialTourismUrl: 'https://www.lakshadweeptourism.com/' },
  { code: 'PY', name: 'Puducherry', type: 'union_territory', capital: 'Puducherry', zone: 'South', officialTourismUrl: 'https://tourism.py.gov.in/' },
];

export const INDIA_STATES_COUNT = INDIA_STATES_AND_UTS.filter((r) => r.type === 'state').length;
export const INDIA_UTS_COUNT = INDIA_STATES_AND_UTS.filter((r) => r.type === 'union_territory').length;

export function findRegionByCodeOrName(input: string): IndiaRegionRecord | undefined {
  const q = input.trim().toLowerCase();
  if (!q) return undefined;
  return INDIA_STATES_AND_UTS.find(
    (r) => r.code.toLowerCase() === q || r.name.toLowerCase() === q || r.name.toLowerCase().includes(q)
  );
}
