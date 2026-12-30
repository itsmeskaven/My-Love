import { Ionicons } from '@expo/vector-icons';
import * as Battery from 'expo-battery';
import { Image } from 'expo-image';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Location from 'expo-location';
import { Tabs, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView as RawWebView } from 'react-native-webview';
import type { AndroidWebViewProps } from 'react-native-webview/lib/WebViewTypes';
import {
  ensureCoupleContext,
  fetchCoupleMembersPair,
} from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  clearMyHomeLocation,
  fetchAndUpsertLocation,
  getLastValidCachedCoords,
  isLocationSharingActive,
  saveMyHomeLocation,
  startSharingLocation,
  stopSharingLocation,
} from '@/services/locationTracker';
import {
  calculateHaversineMeters,
  HOME_ENTER_RADIUS_METERS,
  MAX_VALID_GPS_ACCURACY_METERS,
} from '@/services/notifications';
import { Colors } from '@/theme/colors';
import {
  CoupleMemberProfile,
  CoupleStats,
  UserLocation,
} from '@/types/models';

interface MapWebViewHandle {
  injectJavaScript: (script: string) => void;
}

type MapWebViewProps = AndroidWebViewProps & {
  onMessage?: (event: { nativeEvent: { data: string } }) => void;
  userAgent?: string;
};

const MapWebView = RawWebView as unknown as React.ComponentType<
  MapWebViewProps & React.RefAttributes<MapWebViewHandle>
>;

function formatDistance(meters: number | null): string {
  if (meters == null || Number.isNaN(meters)) return '-';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function formatRelativeTime(isoDate?: string | null): string {
  if (!isoDate) return 'Belum ada lokasi';
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000)
  );
  if (diffSec < 30) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} detik yang lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit yang lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam yang lalu`;
  return `${Math.floor(diffHour / 24)} hari yang lalu`;
}

// Tile 100% gratis tanpa API key: OpenStreetMap standar + Esri World Imagery Satellite opsional
const LEAFLET_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.min.css" />
  <style>
    html, body, #map {
      margin: 0; padding: 0; width: 100%; height: 100%; min-height: 350px;
      background: #FFF8F6; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      touch-action: none;
    }
    .pin-wrap {
      display: flex; flex-direction: column; align-items: center;
      transform: translate(-50%, -100%);
    }
    .pin-badge {
      padding: 5px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;
      color: #fff; white-space: nowrap; box-shadow: 0 4px 12px rgba(0,0,0,0.24);
      border: 2px solid #fff;
    }
    .pin-me { background: #2563EB; }
    .pin-partner { background: #E15B78; }
    .pin-home { background: #0D9488; font-size: 10px; padding: 3px 8px; }
    .pin-paused { opacity: 0.65; }
    .pin-stem {
      width: 12px; height: 12px; border-radius: 50%; margin-top: 3px;
      border: 2.5px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.3);
    }
    .popup-box { min-width: 145px; line-height: 1.45; color: #3B2B2E; }
    .popup-title { font-weight: 800; font-size: 13px; margin-bottom: 3px; }
    .popup-meta { font-size: 11px; color: #6B5B60; }
    .layer-toggle {
      position: absolute; right: 12px; bottom: 96px; z-index: 1000;
      background: rgba(255,255,255,0.95); border: 1px solid #F5E1E4;
      border-radius: 12px; padding: 7px 11px; font-size: 11px; font-weight: 700;
      color: #3B2B2E; box-shadow: 0 2px 8px rgba(0,0,0,0.14);
    }
    .leaflet-control-zoom {
      border: 1px solid #F5E1E4 !important; border-radius: 12px !important;
      overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.12) !important;
      margin-bottom: 18px !important; margin-right: 12px !important;
    }
    .leaflet-control-zoom a { color: #3B2B2E !important; font-weight: 700 !important; }
    .leaflet-control-attribution { font-size: 9px !important; background: rgba(255,255,255,0.8) !important; }
  </style>
</head>
<body>
  <div id="map"></div>
  <button id="layerBtn" class="layer-toggle" onclick="window.toggleSatellite()">🛰️ Satelit</button>
  <script>
    function bootLeaflet() {
      if (typeof L === 'undefined') return;

      const map = L.map('map', {
        zoomControl: false,
        tap: true,
        dragging: true,
        touchZoom: true,
        doubleClickZoom: true,
        scrollWheelZoom: true
      }).setView([-6.200000, 106.816666], 14);

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      });

      const satLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri'
      });

      let usingSat = false;
      osmLayer.addTo(map);

      window.toggleSatellite = function() {
        if (usingSat) {
          map.removeLayer(satLayer);
          osmLayer.addTo(map);
          document.getElementById('layerBtn').innerText = '🛰️ Satelit';
        } else {
          map.removeLayer(osmLayer);
          satLayer.addTo(map);
          document.getElementById('layerBtn').innerText = '🗺️ Peta Jalan';
        }
        usingSat = !usingSat;
      };

      let meMarker = null;
      let partnerMarker = null;
      let meHomeMarker = null;
      let meHomeCircle = null;
      let partnerHomeMarker = null;
      let partnerHomeCircle = null;
      let pairLine = null;
      let didInitialFit = false;
      let pickHomeEnabled = false;

      window.setPickHomeMode = function(enabled) {
        pickHomeEnabled = !!enabled;
      };

      map.on('click', function(e) {
        if (!pickHomeEnabled) return;
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'MAP_TAP_HOME',
            lat: e.latlng.lat,
            lng: e.latlng.lng
          }));
        }
      });

      function esc(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      function buildIcon(label, cls, dotColor, isSharing) {
        const pauseCls = isSharing === false ? 'pin-paused' : '';
        return L.divIcon({
          className: '',
          iconSize: [0, 0],
          popupAnchor: [0, -34],
          html: '<div class="pin-wrap ' + pauseCls + '">' +
                '<div class="pin-badge ' + cls + '">' + esc(label) + '</div>' +
                '<div class="pin-stem" style="background:' + dotColor + '"></div>' +
                '</div>'
        });
      }

      function buildPopupHtml(loc, fallbackName, isPartner) {
        const name = esc(loc.display_name || fallbackName);
        const bat = loc.battery_level != null ? loc.battery_level + '%' : '--%';
        const status = loc.is_sharing === false ? 'Dijeda' : 'Aktif berbagi';
        const homeStatus = loc.home_lat != null ? (loc.is_at_home ? '🏠 Di Rumah (≤50m)' : '🚗 Di Luar Rumah') : 'Belum disetel';
        return '<div class="popup-box">' +
               '<div class="popup-title">' + (isPartner ? '❤️ ' : '📍 ') + name + '</div>' +
               '<div class="popup-meta">🔋 Baterai: <b>' + bat + '</b></div>' +
               '<div class="popup-meta">🏡 Rumah: ' + homeStatus + '</div>' +
               '<div class="popup-meta">📡 Status: ' + status + '</div>' +
               '</div>';
      }

      window.updateMarkers = function(me, partner) {
        const pts = [];

        if (me && typeof me.latitude === 'number' && typeof me.longitude === 'number') {
          const latlng = [me.latitude, me.longitude];
          pts.push(latlng);
          const batTag = me.battery_level != null ? ' • ' + me.battery_level + '%' : '';
          const icon = buildIcon('📍 ' + (me.display_name || 'Saya') + batTag, 'pin-me', '#2563EB', me.is_sharing);
          const popupHtml = buildPopupHtml(me, 'Saya', false);
          if (!meMarker) {
            meMarker = L.marker(latlng, { icon }).addTo(map).bindPopup(popupHtml);
          } else {
            meMarker.setLatLng(latlng);
            meMarker.setIcon(icon);
            meMarker.setPopupContent(popupHtml);
          }
        }

        if (me && typeof me.home_lat === 'number' && typeof me.home_lng === 'number') {
          const hLatLng = [me.home_lat, me.home_lng];
          const hIcon = buildIcon('🏠 Rumah ' + (me.display_name || 'Saya'), 'pin-home', '#0D9488', true);
          if (!meHomeMarker) {
            meHomeMarker = L.marker(hLatLng, { icon: hIcon }).addTo(map);
            meHomeCircle = L.circle(hLatLng, { radius: 50, color: '#2563EB', fillColor: '#93C5FD', fillOpacity: 0.2, weight: 1.5 }).addTo(map);
          } else {
            meHomeMarker.setLatLng(hLatLng);
            meHomeMarker.setIcon(hIcon);
            meHomeCircle.setLatLng(hLatLng);
          }
        } else if (meHomeMarker) {
          map.removeLayer(meHomeMarker);
          map.removeLayer(meHomeCircle);
          meHomeMarker = null;
          meHomeCircle = null;
        }

        if (partner && typeof partner.latitude === 'number' && typeof partner.longitude === 'number') {
          const latlng = [partner.latitude, partner.longitude];
          pts.push(latlng);
          const batTag = partner.battery_level != null ? ' • ' + partner.battery_level + '%' : '';
          const icon = buildIcon('❤️ ' + (partner.display_name || 'Pasangan') + batTag, 'pin-partner', '#E15B78', partner.is_sharing);
          const popupHtml = buildPopupHtml(partner, 'Pasangan', true);
          if (!partnerMarker) {
            partnerMarker = L.marker(latlng, { icon }).addTo(map).bindPopup(popupHtml);
          } else {
            partnerMarker.setLatLng(latlng);
            partnerMarker.setIcon(icon);
            partnerMarker.setPopupContent(popupHtml);
          }
        }

        if (partner && typeof partner.home_lat === 'number' && typeof partner.home_lng === 'number') {
          const phLatLng = [partner.home_lat, partner.home_lng];
          const phIcon = buildIcon('🏠 Rumah ' + (partner.display_name || 'Pasangan'), 'pin-home', '#E15B78', true);
          if (!partnerHomeMarker) {
            partnerHomeMarker = L.marker(phLatLng, { icon: phIcon }).addTo(map);
            partnerHomeCircle = L.circle(phLatLng, { radius: 50, color: '#E15B78', fillColor: '#F9A8D4', fillOpacity: 0.22, weight: 1.5 }).addTo(map);
          } else {
            partnerHomeMarker.setLatLng(phLatLng);
            partnerHomeMarker.setIcon(phIcon);
            partnerHomeCircle.setLatLng(phLatLng);
          }
        } else if (partnerHomeMarker) {
          map.removeLayer(partnerHomeMarker);
          map.removeLayer(partnerHomeCircle);
          partnerHomeMarker = null;
          partnerHomeCircle = null;
        }

        if (pts.length === 2) {
          if (!pairLine) {
            pairLine = L.polyline(pts, { color: '#E15B78', weight: 3, dashArray: '7, 8', opacity: 0.85 }).addTo(map);
          } else {
            pairLine.setLatLngs(pts);
          }
        } else if (pairLine) {
          map.removeLayer(pairLine);
          pairLine = null;
        }

        if (!didInitialFit && pts.length > 0) {
          didInitialFit = true;
          if (pts.length === 2) {
            map.fitBounds(pts, { padding: [65, 65], maxZoom: 16 });
          } else {
            map.setView(pts[0], 15);
          }
        }
      };

      window.focusLocation = function(lat, lng, openPartnerPopup) {
        if (typeof lat === 'number' && typeof lng === 'number') {
          map.flyTo([lat, lng], 16, { duration: 0.85 });
          if (openPartnerPopup && partnerMarker) {
            setTimeout(function() { partnerMarker.openPopup(); }, 450);
          } else if (!openPartnerPopup && meMarker) {
            setTimeout(function() { meMarker.openPopup(); }, 450);
          }
        }
      };

      setTimeout(function() { map.invalidateSize(); }, 250);

      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage('MAP_READY');
      }
    }
  </script>
  <script
    src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"
    onload="bootLeaflet()"
    onerror="(function(){var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.min.js';s.onload=bootLeaflet;document.body.appendChild(s);})()"
  ></script>
</body>
</html>`;

export default function LocationTabScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const webViewRef = useRef<MapWebViewHandle>(null);

  const [couple, setCouple] = useState<CoupleStats | null>(null);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [partnerProfile, setPartnerProfile] = useState<CoupleMemberProfile | null>(
    null
  );
  const [locations, setLocations] = useState<Record<string, UserLocation>>({});
  const [isSharing, setIsSharing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [savingHome, setSavingHome] = useState(false);
  const [pickHomeMode, setPickHomeMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [showBatteryPopup, setShowBatteryPopup] = useState(false);
  const [, setClockTick] = useState(0);

  const checkBatteryOptimization = useCallback(async () => {
    if (Platform.OS !== 'android') return;
    try {
      const enabled = await Battery.isBatteryOptimizationEnabledAsync();
      setShowBatteryPopup(enabled);
    } catch {
      setShowBatteryPopup(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setClockTick((n) => n + 1), 30_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkBatteryOptimization();
        void fetchAndUpsertLocation();
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [checkBatteryOptimization]);

  useFocusEffect(
    useCallback(() => {
      isLocationSharingActive().then(setIsSharing);
      void checkBatteryOptimization();
      void fetchAndUpsertLocation();
    }, [checkBatteryOptimization])
  );

  const reloadLocations = useCallback(async (coupleId: string) => {
    const { data } = await supabase
      .from('user_locations')
      .select('*')
      .eq('couple_id', coupleId);
    if (data) {
      const mapped: Record<string, UserLocation> = {};
      for (const row of data as UserLocation[]) {
        mapped[row.user_id] = row;
      }
      setLocations(mapped);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function initLocations() {
      setLoading(true);
      try {
        const ctx = await ensureCoupleContext();
        if (!active) return;

        setMyUserId(ctx.userId);
        setCouple(ctx.couple);
        setPartnerProfile(ctx.partner);
        await reloadLocations(ctx.couple.id);

        channel = supabase
          .channel(`locations-${ctx.couple.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'user_locations',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            (payload) => {
              if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
                const loc = payload.new as UserLocation;
                setLocations((prev) => ({ ...prev, [loc.user_id]: loc }));
              } else if (payload.eventType === 'DELETE') {
                const removedId = (payload.old as { user_id?: string }).user_id;
                if (removedId) {
                  setLocations((prev) => {
                    const copy = { ...prev };
                    delete copy[removedId];
                    return copy;
                  });
                }
              }
            }
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'couple_members',
              filter: `couple_id=eq.${ctx.couple.id}`,
            },
            async () => {
              const pair = await fetchCoupleMembersPair(ctx.couple.id, ctx.userId);
              setPartnerProfile(pair.partner);
            }
          )
          .subscribe();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat lokasi pasangan';
        Alert.alert('Gagal Memuat Peta', msg);
      } finally {
        if (active) setLoading(false);
      }
    }

    initLocations();

    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [reloadLocations]);

  const myLocation = useMemo(
    () => (myUserId ? locations[myUserId] ?? null : null),
    [locations, myUserId]
  );

  const partnerLocation = useMemo(() => {
    const entries = Object.values(locations);
    if (!myUserId) return entries[0] ?? null;
    return entries.find((item) => item.user_id !== myUserId) ?? null;
  }, [locations, myUserId]);

  const distanceMeters = useMemo(() => {
    if (!myLocation || !partnerLocation) return null;
    return calculateHaversineMeters(
      myLocation.latitude,
      myLocation.longitude,
      partnerLocation.latitude,
      partnerLocation.longitude
    );
  }, [myLocation, partnerLocation]);

  const partnerHomeDistance = useMemo(() => {
    if (
      !partnerLocation ||
      partnerLocation.home_lat == null ||
      partnerLocation.home_lng == null
    ) {
      return null;
    }
    return calculateHaversineMeters(
      partnerLocation.latitude,
      partnerLocation.longitude,
      partnerLocation.home_lat,
      partnerLocation.home_lng
    );
  }, [partnerLocation]);

  useEffect(() => {
    if (!mapReady || Platform.OS === 'web') return;
    webViewRef.current?.injectJavaScript(
      `window.updateMarkers && window.updateMarkers(${JSON.stringify(
        myLocation
      )}, ${JSON.stringify(partnerLocation)}); true;`
    );
  }, [mapReady, myLocation, partnerLocation]);

  useEffect(() => {
    if (!mapReady || Platform.OS === 'web') return;
    webViewRef.current?.injectJavaScript(
      `window.setPickHomeMode && window.setPickHomeMode(${pickHomeMode}); true;`
    );
  }, [mapReady, pickHomeMode]);

  const handleDisableBatteryOptimization = async () => {
    if (Platform.OS !== 'android') return;
    try {
      await IntentLauncher.startActivityAsync(
        'android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
        { data: 'package:com.mylove.app' }
      );
    } catch {
      try {
        await IntentLauncher.startActivityAsync(
          IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS
        );
      } catch {
        await Linking.openSettings();
      }
    }
    await checkBatteryOptimization();
  };

  const handleSetHomeFromGps = async () => {
    if (!couple || savingHome) return;
    setSavingHome(true);
    try {
      let lat = myLocation?.latitude;
      let lng = myLocation?.longitude;

      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.granted) {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        }).catch(() => null);
        if (
          pos?.coords &&
          (pos.coords.accuracy == null ||
            pos.coords.accuracy <= MAX_VALID_GPS_ACCURACY_METERS)
        ) {
          lat = pos.coords.latitude;
          lng = pos.coords.longitude;
        }
      }

      if (lat == null || lng == null) {
        const cached = await getLastValidCachedCoords();
        lat = cached?.latitude;
        lng = cached?.longitude;
      }

      if (lat == null || lng == null) {
        throw new Error(
          'Sinyal GPS belum cukup akurat (>35m). Coba di dekat jendela/luar ruangan atau ketuk ikon Pin untuk pilih titik rumah di peta.'
        );
      }

      await saveMyHomeLocation({
        homeLat: lat,
        homeLng: lng,
        currentLat: lat,
        currentLng: lng,
      });
      await reloadLocations(couple.id);
      webViewRef.current?.injectJavaScript(
        `window.focusLocation && window.focusLocation(${lat}, ${lng}, false); true;`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan lokasi rumah.';
      Alert.alert('Set Rumah Gagal', msg);
    } finally {
      setSavingHome(false);
    }
  };

  const handleRemoveMyHome = async () => {
    if (!couple || savingHome) return;
    setSavingHome(true);
    try {
      await clearMyHomeLocation();
      await reloadLocations(couple.id);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus lokasi rumah.';
      Alert.alert('Hapus Rumah', msg);
    } finally {
      setSavingHome(false);
    }
  };

  const handleWebViewMessage = async (raw: string) => {
    if (raw === 'MAP_READY') {
      setMapReady(true);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as {
        type?: string;
        lat?: number;
        lng?: number;
      };
      if (
        parsed.type === 'MAP_TAP_HOME' &&
        typeof parsed.lat === 'number' &&
        typeof parsed.lng === 'number' &&
        couple
      ) {
        setPickHomeMode(false);
        setSavingHome(true);
        await saveMyHomeLocation({
          homeLat: parsed.lat,
          homeLng: parsed.lng,
          currentLat: myLocation?.latitude,
          currentLng: myLocation?.longitude,
        });
        await reloadLocations(couple.id);
        setSavingHome(false);
      }
    } catch {
      setSavingHome(false);
    }
  };

  const shownPartnerName =
    partnerProfile?.display_name || partnerLocation?.display_name || 'Pasangan';
  const shownPartnerAvatar =
    partnerProfile?.avatar_url || partnerLocation?.avatar_url || null;

  const handleFocusPartner = () => {
    if (!partnerLocation) {
      Alert.alert(
        'Lokasi Belum Tersedia',
        `${shownPartnerName} belum mengaktifkan berbagi lokasi.`
      );
      return;
    }
    webViewRef.current?.injectJavaScript(
      `window.focusLocation && window.focusLocation(${partnerLocation.latitude}, ${partnerLocation.longitude}, true); true;`
    );
  };

  const handleFocusMe = () => {
    if (!myLocation) return;
    webViewRef.current?.injectJavaScript(
      `window.focusLocation && window.focusLocation(${myLocation.latitude}, ${myLocation.longitude}, false); true;`
    );
  };

  const handleToggleSharing = async (nextVal: boolean) => {
    if (toggling) return;
    setToggling(true);
    try {
      if (nextVal) {
        await startSharingLocation();
        setIsSharing(true);
        if (couple) await reloadLocations(couple.id);
      } else {
        await stopSharingLocation();
        setIsSharing(false);
      }
    } catch (err: unknown) {
      setIsSharing(false);
      const msg = err instanceof Error ? err.message : 'Gagal mengubah status lokasi.';
      Alert.alert('Izin Lokasi Diperlukan', msg, [
        { text: 'Tutup', style: 'cancel' },
        { text: 'Buka Pengaturan', onPress: () => void Linking.openSettings() },
      ]);
    } finally {
      setToggling(false);
    }
  };

  const partnerAtHome =
    typeof partnerLocation?.is_at_home === 'boolean'
      ? partnerLocation.is_at_home
      : partnerHomeDistance != null &&
        partnerHomeDistance <= HOME_ENTER_RADIUS_METERS;

  return (
    <View style={styles.screen}>
      <Tabs.Screen options={{ headerShown: false }} />

      {/* Area Peta Penuh (flex: 1 & minHeight: 350 agar tidak pernah blank) */}
      <View style={styles.mapContainer}>
        {Platform.OS === 'web' ? (
          <View style={styles.webFallback}>
            <Ionicons name="map" size={40} color={Colors.primary} />
            <Text style={styles.webFallbackText}>
              Buka di HP Android untuk peta OpenStreetMap interaktif & GPS Background.
            </Text>
          </View>
        ) : (
          <MapWebView
            ref={webViewRef}
            originWhitelist={['*']}
            source={{ html: LEAFLET_HTML, baseUrl: 'https://mylove.app' }}
            userAgent="MyLoveCoupleApp/1.0 (https://github.com/itsmeskaven/My-Love)"
            javaScriptEnabled
            domStorageEnabled
            mixedContentMode="always"
            nestedScrollEnabled
            onMessage={(e) => void handleWebViewMessage(e.nativeEvent.data)}
            style={styles.webview}
          />
        )}

        <View style={[styles.topOverlay, { top: insets.top + 10 }]}>
          <Pressable style={styles.myPinBtn} onPress={() => router.navigate('/')}>
            <Ionicons name="chevron-back" size={20} color={Colors.primary} />
          </Pressable>

          <View style={styles.distancePill}>
            <Ionicons name="navigate-circle" size={18} color={Colors.primary} />
            <Text style={styles.distanceText}>
              {pickHomeMode
                ? 'Ketuk titik rumahmu di peta...'
                : `Jarak kita: ${formatDistance(distanceMeters)}`}
            </Text>
          </View>

          {myLocation ? (
            <Pressable style={styles.myPinBtn} onPress={handleFocusMe}>
              <Ionicons name="locate" size={18} color={Colors.text} />
            </Pressable>
          ) : (
            <View style={styles.overlaySpacer} />
          )}
        </View>
      </View>

      {/* Panel Bawah */}
      <View style={styles.bottomCard}>
        <View style={styles.partnerRow}>
          {shownPartnerAvatar ? (
            <Image
              source={{ uri: shownPartnerAvatar }}
              contentFit="cover"
              style={styles.avatarImg}
            />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {shownPartnerName.slice(0, 1).toUpperCase()}
              </Text>
            </View>
          )}

          <View style={styles.partnerInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.partnerName} numberOfLines={1}>
                {shownPartnerName}
              </Text>
              <View
                style={[
                  styles.statusDot,
                  partnerLocation?.is_sharing ? styles.dotActive : styles.dotPaused,
                ]}
              />
            </View>
            <Text style={styles.updatedSub}>
              {partnerLocation
                ? `${
                    partnerHomeDistance != null
                      ? partnerAtHome
                        ? '🏠 Di Rumah · '
                        : `🚗 ${formatDistance(partnerHomeDistance)} dari rumah · `
                      : ''
                  }${formatRelativeTime(partnerLocation.updated_at)}`
                : 'Menunggu pasangan menyalakan lokasi...'}
            </Text>
          </View>

          <View style={styles.batteryBadge}>
            <Ionicons
              name={
                (partnerLocation?.battery_level ?? 100) <= 20
                  ? 'battery-dead'
                  : 'battery-half'
              }
              size={14}
              color={
                (partnerLocation?.battery_level ?? 100) <= 20
                  ? Colors.error
                  : Colors.primaryDark
              }
            />
            <Text style={styles.batteryText}>
              {partnerLocation?.battery_level != null
                ? `${partnerLocation.battery_level}%`
                : '--%'}
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={handleFocusPartner}
            disabled={loading}
            style={styles.focusBtn}
          >
            {loading ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <>
                <Ionicons name="heart-circle" size={18} color={Colors.white} />
                <Text style={styles.focusBtnText}>Fokus Pasangan</Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={handleSetHomeFromGps}
            disabled={savingHome}
            style={styles.homeGpsBtn}
          >
            <Ionicons name="home" size={16} color={Colors.primaryDark} />
            <Text style={styles.homeBtnText}>
              {myLocation?.home_lat != null ? 'Update Rumah' : 'Set Rumah'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setPickHomeMode((v) => !v)}
            style={[styles.tapMapBtn, pickHomeMode && styles.tapMapBtnActive]}
          >
            <Ionicons
              name="pin"
              size={16}
              color={pickHomeMode ? Colors.white : Colors.primaryDark}
            />
          </Pressable>

          {myLocation?.home_lat != null && (
            <Pressable
              onPress={handleRemoveMyHome}
              disabled={savingHome}
              style={styles.tapMapBtn}
            >
              <Ionicons name="trash-outline" size={16} color={Colors.error} />
            </Pressable>
          )}
        </View>

        <View style={styles.toggleRow}>
          <View style={styles.toggleTextCol}>
            <Text style={styles.toggleTitle}>Bagikan Lokasi Saya (Background)</Text>
            <Text style={styles.toggleSub}>
              Update tiap 5 menit / pindah 10m & saat buka aplikasi
            </Text>
          </View>
          {toggling ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <Switch
              value={isSharing}
              onValueChange={handleToggleSharing}
              trackColor={{ false: Colors.border, true: Colors.secondary }}
              thumbColor={isSharing ? Colors.primary : '#f4f3f4'}
            />
          )}
        </View>
      </View>

      {/* Popup Wajib Battery Optimization (Hilang permanen setelah dimatikan) */}
      <Modal
        visible={showBatteryPopup}
        transparent
        animationType="fade"
        onRequestClose={() => setShowBatteryPopup(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="battery-charging" size={30} color={Colors.primary} />
            </View>
            <Text style={styles.modalTitle}>Matikan Battery Optimization</Text>
            <Text style={styles.modalDesc}>
              Agar Live Location 5 menit & notifikasi rumah pasangan tetap berjalan
              akurat di latar belakang, matikan penghematan baterai untuk My Love.
            </Text>

            <Pressable
              onPress={handleDisableBatteryOptimization}
              style={styles.disableOptBtn}
            >
              <Text style={styles.disableOptText}>Matikan Sekarang</Text>
            </Pressable>

            <Pressable
              onPress={() => setShowBatteryPopup(false)}
              style={styles.laterBtn}
            >
              <Text style={styles.laterText}>Nanti</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  mapContainer: { flex: 1, minHeight: 350, position: 'relative' },
  webview: { flex: 1, minHeight: 350, backgroundColor: Colors.surfaceMuted },
  webFallback: {
    flex: 1,
    minHeight: 350,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  webFallbackText: { fontSize: 13, color: Colors.textMuted, textAlign: 'center' },
  topOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  distanceText: { fontSize: 12.5, fontWeight: '700', color: Colors.text },
  myPinBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  overlaySpacer: { width: 38, height: 38 },
  bottomCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderColor: Colors.border,
    gap: 10,
  },
  partnerRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: Colors.secondary,
  },
  avatarText: { fontSize: 17, fontWeight: '700', color: Colors.primaryDark },
  partnerInfo: { flex: 1, marginLeft: 10, marginRight: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  partnerName: { fontSize: 15.5, fontWeight: '700', color: Colors.text },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  dotActive: { backgroundColor: '#16A34A' },
  dotPaused: { backgroundColor: '#9CA3AF' },
  updatedSub: { fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  batteryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  batteryText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  actionsRow: { flexDirection: 'row', gap: 7 },
  focusBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    borderRadius: 13,
  },
  focusBtnText: { fontSize: 13, fontWeight: '700', color: Colors.white },
  homeGpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 13,
  },
  homeBtnText: { fontSize: 12, fontWeight: '700', color: Colors.primaryDark },
  tapMapBtn: {
    width: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.secondary,
    borderRadius: 13,
  },
  tapMapBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  toggleTextCol: { flex: 1, marginRight: 10 },
  toggleTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  toggleSub: { fontSize: 11, color: Colors.textMuted, marginTop: 1 },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(59,43,46,0.48)',
    justifyContent: 'center',
    padding: 22,
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  modalIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: Colors.text, textAlign: 'center' },
  modalDesc: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 18,
  },
  disableOptBtn: {
    width: '100%',
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
  disableOptText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
  laterBtn: { marginTop: 10, paddingVertical: 6 },
  laterText: { color: Colors.textMuted, fontWeight: '600', fontSize: 13 },
});
