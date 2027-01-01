// The "Aeroclub Larissa" listing is at the access road, southwest of the airfield marker.
const position = { lat: 39.6547199, lng: 22.3398101 };

export const AEROCLUB_LOCATION = {
  name: 'Aeroclub Larissa',
  position,
  directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${position.lat},${position.lng}`)}&destination_place_id=ChIJQyg_q2aJWBMR5HMwr8jtd2E`,
};
