import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation } from 'lucide-react';
import type { PlatformOrder } from '../types/platform';
import { getInterpolatedDriverPosition } from '../utils/accountingEngine';
import { isValidGeoCoordinate } from '../utils/authPersistence';

interface LiveOrderGoogleMapProps {
  order: PlatformOrder;
  apiKey: string;
}

interface LatLngPoint {
  lat: number;
  lng: number;
}

const RouteOverlayAndBounds: React.FC<{
  orderKey: string;
  pickup: LatLngPoint;
  driver: LatLngPoint;
  dropoff: LatLngPoint;
  cancelled: boolean;
}> = ({ orderKey, pickup, driver, dropoff, cancelled }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');

  // Fit bounds when switching between orders
  useEffect(() => {
    if (!map || !coreLib?.LatLngBounds) {
      return;
    }
    const bounds = new coreLib.LatLngBounds();
    bounds.extend(pickup);
    bounds.extend(driver);
    bounds.extend(dropoff);
    map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
  }, [map, coreLib, orderKey]);

  // Draw live route polylines
  useEffect(() => {
    if (!map || !mapsLib?.Polyline) {
      return;
    }

    const plannedPath = new mapsLib.Polyline({
      path: [pickup, dropoff],
      geodesic: true,
      strokeColor: '#64748B',
      strokeOpacity: 0.55,
      strokeWeight: 3,
      map,
    });

    const activePath = new mapsLib.Polyline({
      path: [pickup, driver],
      geodesic: true,
      strokeColor: cancelled ? '#DC2626' : '#0E7C5B',
      strokeOpacity: 0.92,
      strokeWeight: 5,
      map,
    });

    return () => {
      plannedPath.setMap(null);
      activePath.setMap(null);
    };
  }, [map, mapsLib, pickup, driver, dropoff, cancelled]);

  return null;
};

const MapCanvasContent: React.FC<{
  order: PlatformOrder;
  pickup: LatLngPoint;
  driver: LatLngPoint;
  dropoff: LatLngPoint;
  hasLiveGps: boolean;
}> = ({ order, pickup, driver, dropoff, hasLiveGps }) => {
  const status = useApiLoadingStatus();
  const [driverMarkerRef, driverMarker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  if (
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="h-[320px] sm:h-[360px] w-full rounded-xl bg-[#121619] border border-[#272D33] text-white p-6 flex flex-col items-center justify-center text-center gap-2">
        <MapPin className="w-7 h-7 text-[#D4A459]" />
        <div className="text-sm font-bold">
          تعذر تحميل طبقة خرائط جوجل التفاعلية حالياً
        </div>
        <p className="text-xs text-[#CBD5E1] max-w-md">
          تُعرض الإحداثيات الحية وتقدم التوصيل في اللوحة أسفله، ويمكنك فتح المسار المباشر عبر خرائط جوجل.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[320px] sm:h-[360px] w-full rounded-xl overflow-hidden border border-[#E2DFD7]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={driver}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        style={{ width: '100%', height: '100%' }}
      >
        <RouteOverlayAndBounds
          orderKey={order.id}
          pickup={pickup}
          driver={driver}
          dropoff={dropoff}
          cancelled={order.status === 'cancelled'}
        />

        {/* Pickup / Merchant Marker */}
        <AdvancedMarker
          position={pickup}
          title={`نقطة الاستلام: ${order.storeName}`}
        >
          <Pin
            background="#D4A459"
            borderColor="#92400E"
            glyphColor="#121619"
            scale={1.1}
          />
        </AdvancedMarker>

        {/* Customer Dropoff Marker */}
        <AdvancedMarker
          position={dropoff}
          title={`موقع التسليم: ${order.dropoffDistrict}`}
        >
          <Pin
            background="#0E7C5B"
            borderColor="#065F46"
            glyphColor="#FFFFFF"
            scale={1.15}
          />
        </AdvancedMarker>

        {/* Live Driver Marker + Anchored InfoWindow */}
        <AdvancedMarker
          ref={driverMarkerRef}
          position={driver}
          title={order.driverName || 'الكابتن الميداني'}
          onClick={() => setInfoOpen((v) => !v)}
        >
          <Pin
            background={order.status === 'cancelled' ? '#DC2626' : '#121619'}
            borderColor="#FFFFFF"
            glyphColor="#FFFFFF"
            scale={1.25}
          />
        </AdvancedMarker>

        {infoOpen && driverMarker && (
          <InfoWindow
            anchor={driverMarker}
            onCloseClick={() => setInfoOpen(false)}
            maxWidth={240}
          >
            <div dir="rtl" className="text-right space-y-1 p-0.5 text-[#121619]">
              <div className="text-xs font-bold flex items-center gap-1">
                <Navigation className="w-3.5 h-3.5 text-[#0E7C5B] shrink-0" />
                <span>{order.driverName || 'بانتظار تعيين الكابتن'}</span>
              </div>
              <div className="text-[11px] text-[#4B5563]">
                {hasLiveGps
                  ? 'موقع GPS فعلي مباشر من الكابتن'
                  : 'موقع تقديري على مسار التوصيل'}
              </div>
              <div className="text-[11px] font-mono-num text-[#0E7C5B]">
                {driver.lat.toFixed(5)}, {driver.lng.toFixed(5)}
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
};

export const LiveOrderGoogleMap: React.FC<LiveOrderGoogleMapProps> = ({
  order,
  apiKey,
}) => {
  const { pickup, driver, dropoff, hasLiveGps } = useMemo(() => {
    const c = order.coordinates;
    const pickupPt: LatLngPoint = { lat: c.pickupLat, lng: c.pickupLng };
    const dropoffPt: LatLngPoint = { lat: c.dropoffLat, lng: c.dropoffLng };
    const liveValid = isValidGeoCoordinate(c.driverLat, c.driverLng);
    const driverPt: LatLngPoint = liveValid
      ? { lat: c.driverLat!, lng: c.driverLng! }
      : getInterpolatedDriverPosition(c);

    return {
      pickup: pickupPt,
      driver: driverPt,
      dropoff: dropoffPt,
      hasLiveGps: liveValid,
    };
  }, [order.coordinates]);

  if (!apiKey) {
    return (
      <div
        data-testid="live-map-no-key-fallback"
        className="h-[240px] w-full rounded-xl bg-[#121619] border border-[#272D33] text-white p-5 flex flex-col items-center justify-center text-center gap-2"
      >
        <MapPin className="w-6 h-6 text-[#D4A459]" />
        <div className="text-sm font-bold">
          خريطة خرائط جوجل بانتظار مفتاح التفعيل (VITE_GOOGLE_MAPS_API_KEY)
        </div>
        <p className="text-xs text-[#CBD5E1] max-w-md font-mono-num">
          نقطة الاستلام ({pickup.lat.toFixed(4)}, {pickup.lng.toFixed(4)}) ← الكابتن ({driver.lat.toFixed(4)}, {driver.lng.toFixed(4)}) ← التسليم ({dropoff.lat.toFixed(4)}, {dropoff.lng.toFixed(4)})
        </p>
      </div>
    );
  }

  return (
    <div data-testid="live-google-map-container" className="w-full">
      <APIProvider
        apiKey={apiKey}
        language="ar"
        region="YE"
        libraries={['marker']}
      >
        <MapCanvasContent
          order={order}
          pickup={pickup}
          driver={driver}
          dropoff={dropoff}
          hasLiveGps={hasLiveGps}
        />
      </APIProvider>
    </div>
  );
};
