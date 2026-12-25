import type { LatLng } from '@exomap/shared';

const EARTH_RADIUS_METERS = 6_371_000;
const DEG_TO_RAD = Math.PI / 180;

export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function angularDifferenceDeg(a: number, b: number): number {
  const diff = Math.abs((a - b) % 360);
  return diff > 180 ? 360 - diff : diff;
}

export function pointToSegmentDistanceMeters(point: LatLng, segStart: LatLng, segEnd: LatLng): { distanceMeters: number; projection: LatLng; t: number } {
  const refLatRad = point.lat * DEG_TO_RAD;
  const cosLat = Math.cos(refLatRad);
  const metersPerDegLat = EARTH_RADIUS_METERS * DEG_TO_RAD;
  const metersPerDegLng = metersPerDegLat * cosLat;

  const ax = (segStart.lng - point.lng) * metersPerDegLng;
  const ay = (segStart.lat - point.lat) * metersPerDegLat;
  const bx = (segEnd.lng - point.lng) * metersPerDegLng;
  const by = (segEnd.lat - point.lat) * metersPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return { distanceMeters: Math.hypot(ax, ay), projection: segStart, t: 0 };
  }

  const rawT = -(ax * dx + ay * dy) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const px = ax + t * dx;
  const py = ay + t * dy;

  return {
    distanceMeters: Math.hypot(px, py),
    projection: {
      lat: segStart.lat + t * (segEnd.lat - segStart.lat),
      lng: segStart.lng + t * (segEnd.lng - segStart.lng)
    },
    t
  };
}

export function distanceToPolyline(point: LatLng, polyline: LatLng[]): { distanceMeters: number; nearestSegmentIndex: number; remainingDistanceMeters: number } {
  if (polyline.length === 0) {
    return { distanceMeters: 0, nearestSegmentIndex: 0, remainingDistanceMeters: 0 };
  }
  const firstPoint = polyline[0];
  if (polyline.length === 1 && firstPoint) {
    return { distanceMeters: haversineMeters(point, firstPoint), nearestSegmentIndex: 0, remainingDistanceMeters: 0 };
  }

  let minDist = Number.POSITIVE_INFINITY;
  let nearestIdx = 0;
  let nearestProj: LatLng = firstPoint ?? point;

  for (let i = 0; i < polyline.length - 1; i++) {
    const start = polyline[i];
    const end = polyline[i + 1];
    if (!start || !end) continue;
    const res = pointToSegmentDistanceMeters(point, start, end);
    if (res.distanceMeters < minDist) {
      minDist = res.distanceMeters;
      nearestIdx = i;
      nearestProj = res.projection;
    }
  }

  let remaining = 0;
  const nextPoint = polyline[nearestIdx + 1];
  if (nextPoint) {
    remaining += haversineMeters(nearestProj, nextPoint);
  }
  for (let i = nearestIdx + 1; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    if (a && b) remaining += haversineMeters(a, b);
  }

  return {
    distanceMeters: minDist === Number.POSITIVE_INFINITY ? 0 : minDist,
    nearestSegmentIndex: nearestIdx,
    remainingDistanceMeters: remaining
  };
}

export function encodePolyline(coords: LatLng[]): string {
  let lastLat = 0;
  let lastLng = 0;
  let output = '';

  const encodeValue = (value: number): string => {
    let v = value < 0 ? ~(value << 1) : value << 1;
    let encoded = '';
    while (v >= 0x20) {
      encoded += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    encoded += String.fromCharCode(v + 63);
    return encoded;
  };

  for (const pt of coords) {
    const lat = Math.round(pt.lat * 1e5);
    const lng = Math.round(pt.lng * 1e5);
    output += encodeValue(lat - lastLat) + encodeValue(lng - lastLng);
    lastLat = lat;
    lastLng = lng;
  }
  return output;
}

export function decodePolyline(encoded: string): LatLng[] {
  const coords: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    coords.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return coords;
}
