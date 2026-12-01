export interface WeatherLocation {
  id: string;
  code: string | null;
  name: string;
  latitude: number;
  longitude: number;
}

export const TERPSITHEA = {
  id: '4ZTER',
  code: '4ZTER',
  name: 'Πεδίο Τερψιθέας',
  latitude: 39.6552,
  longitude: 22.3408,
} satisfies WeatherLocation;

export const LARISSA_AIRPORT = {
  id: 'LGLR',
  code: 'LGLR',
  name: 'Αεροδρόμιο Λάρισας',
  latitude: 39.65,
  longitude: 22.465,
} satisfies WeatherLocation;
