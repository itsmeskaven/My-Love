import { Ionicons } from '@expo/vector-icons';
import { Tabs, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import {
  getOrCreateCoupleStats,
  loadLocalProfile,
  LocalCoupleProfile,
} from '@/lib/coupleSession';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  isLocationSharingActive,
  startSharingLocation,
  stopSharingLocation,
} from '@/services/locationTracker';
import { Colors } from '@/theme/colors';
import { CoupleStats, UserLocation } from '@/types/models';

function calculateHaversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6_371_000; // radius bumi (meter)
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function formatDistance(meters: number | null): string {
  if (meters == null || Number.isNaN(meters)) return '-';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function formatRelativeTime(isoDate?: string | null): string {
  if (!isoDate) return 'Belum ada lokasi';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 30) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} detik yang lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit yang lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam yang lalu`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay} hari yang lalu`;
}

const LEAFLET_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.min.css" />
  <style>
    html, body, #map {
      margin: 0; padding: 0; width: 100%; height: 100%;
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
    .pin-paused { opacity: 0.65; }
    .pin-stem {
      width: 12px; height: 12px; border-radius: 50%; margin-top: 3px;
      border: 2.5px solid #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.3);
    }
    .popup-box { min-width: 145px; line-height: 1.45; color: #3B2B2E; }
    .popup-title { font-weight: 800; font-size: 13px; margin-bottom: 3px; }
    .popup-meta { font-size: 11px; color: #6B5B60; }
    .layer-pill {
      position: absolute; right: 12px; bottom: 92px; z-index: 1000;
      background: rgba(255,255,255,0.95); border: 1px solid #F5E1E4;
      border-radius: 12px; padding: 7px 10px; font-size: 11px; font-weight: 700;
      color: #3B2B2E; box-shadow: 0 2px 8px rgba(0,0,0,0.12);
    }
    .leaflet-control-zoom {
      border: 1px solid #F5E1E4 !important; border-radius: 12px !important;
      overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.12) !important;
      margin-bottom: 18px !important; margin-right: 12px !important;
    }
    .leaflet-control-zoom a {
      color: #3B2B2E !important; font-weight: 700 !important;
    }
    .leaflet-control-attribution { font-size: 9px !important; background: rgba(255,255,255,0.75) !important; }
  </style>
</head>
<body>
  <div id="map"></div>
  <button id="layerBtn" class="layer-pill" onclick="window.cycleLayer()">🗺️ Peta Jalan</button>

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
      }).setView([-6.200000, 106.816666], 13);

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      const layers = [
        {
          label: '🗺️ Peta Jalan',
          layer: L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
            subdomains: 'abcd',
            maxZoom: 20,
            attribution: '&copy; OpenStreetMap &copy; CARTO'
          })
        },
        {
          label: '🏙️ OpenStreetMap',
          layer: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; OpenStreetMap'
          })
        },
        {
          label: '🛰️ Satelit',
          layer: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            attribution: '&copy; Esri'
          })
        }
      ];

      let activeLayerIdx = 0;
      layers[0].layer.addTo(map);

      window.cycleLayer = function() {
        map.removeLayer(layers[activeLayerIdx].layer);
        activeLayerIdx = (activeLayerIdx + 1) % layers.length;
        layers[activeLayerIdx].layer.addTo(map);
        document.getElementById('layerBtn').innerText = layers[activeLayerIdx].label;
      };

      let meMarker = null;
      let partnerMarker = null;
      let pairLine = null;
      let didInitialFit = false;

      function esc(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      function buildIcon(label, isPartner, isSharing) {
        const cls = isPartner ? 'pin-partner' : 'pin-me';
        const dotColor = isPartner ? '#E15B78' : '#2563EB';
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
        const timeStr = loc.updated_at ? new Date(loc.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-';
        return '<div class="popup-box">' +
               '<div class="popup-title">' + (isPartner ? '❤️ ' : '📍 ') + name + '</div>' +
               '<div class="popup-meta">🔋 Baterai: <b>' + bat + '</b></div>' +
               '<div class="popup-meta">📡 Status: ' + status + ' (' + timeStr + ')</div>' +
               '</div>';
      }

      window.updateMarkers = function(me, partner) {
        const pts = [];

        if (me && typeof me.latitude === 'number' && typeof me.longitude === 'number') {
          const latlng = [me.latitude, me.longitude];
          pts.push(latlng);
          const batTag = me.battery_level != null ? ' • ' + me.battery_level + '%' : '';
          const icon = buildIcon('📍 ' + (me.display_name || 'Saya') + batTag, false, me.is_sharing);
          const popupHtml = buildPopupHtml(me, 'Saya', false);
          if (!meMarker) {
            meMarker = L.marker(latlng, { icon }).addTo(map).bindPopup(popupHtml);
          } else {
            meMarker.setLatLng(latlng);
            meMarker.setIcon(icon);
            meMarker.setPopupContent(popupHtml);
          }
        }

        if (partner && typeof partner.latitude === 'number' && typeof partner.longitude === 'number') {
          const latlng = [partner.latitude, partner.longitude];
          pts.push(latlng);
          const batTag = partner.battery_level != null ? ' • ' + partner.battery_level + '%' : '';
          const icon = buildIcon('❤️ ' + (partner.display_name || 'Pasangan') + batTag, true, partner.is_sharing);
          const popupHtml = buildPopupHtml(partner, 'Pasangan', true);
          if (!partnerMarker) {
            partnerMarker = L.marker(latlng, { icon }).addTo(map).bindPopup(popupHtml);
          } else {
            partnerMarker.setLatLng(latlng);
            partnerMarker.setIcon(icon);
            partnerMarker.setPopupContent(popupHtml);
          }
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

      window.fitBothMarkers = function() {
        const pts = [];
        if (meMarker) pts.push(meMarker.getLatLng());
        if (partnerMarker) pts.push(partnerMarker.getLatLng());
        if (pts.length === 2) {
          map.fitBounds(pts, { padding: [65, 65], maxZoom: 16 });
        } else if (pts.length === 1) {
          map.flyTo(pts[0], 15);
        }
      };

      setTimeout(function() { map.invalidateSize(); }, 200);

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

  const [profile, setProfile] = useState<LocalCoupleProfile>({
    coupleCode: 'MYLOVE',
    myName: 'Aku',
    partnerName: 'Sayang',
  });
  const [couple, setCouple] = useState<CoupleStats | null>(null);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [locations, setLocations] = useState<Record<string, UserLocation>>({});
  const [isSharing, setIsSharing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [, setClockTick] = useState(0);

  // Refresh teks relatif ("1 menit yang lalu") setiap 30 detik
  useEffect(() => {
    const timer = setInterval(() => setClockTick((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadLocalProfile().then(setProfile);
      isLocationSharingActive().then(setIsSharing);
    }, [])
  );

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
        const [{ data: userRes }, coupleStats] = await Promise.all([
          supabase.auth.getUser(),
          getOrCreateCoupleStats(profile.coupleCode),
        ]);

        if (!active) return;
        setMyUserId(userRes.user?.id ?? null);
        setCouple(coupleStats);

        const { data: rows, error } = await supabase
          .from('user_locations')
          .select('*')
          .eq('couple_id', coupleStats.id);

        if (error) throw error;
        if (!active) return;

        const mapped: Record<string, UserLocation> = {};
        for (const row of (rows as UserLocation[]) ?? []) {
          mapped[row.user_id] = row;
        }
        setLocations(mapped);

        channel = supabase
          .channel(`locations-${coupleStats.id}`)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'user_locations',
              filter: `couple_id=eq.${coupleStats.id}`,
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
  }, [profile.coupleCode]);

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

  // Sinkronkan koordinat ke WebView Leaflet tanpa reload halaman
  useEffect(() => {
    if (!mapReady || Platform.OS === 'web') return;
    const payloadJs = `window.updateMarkers && window.updateMarkers(${JSON.stringify(
      myLocation
    )}, ${JSON.stringify(partnerLocation)}); true;`;
    webViewRef.current?.injectJavaScript(payloadJs);
  }, [mapReady, myLocation, partnerLocation]);

  const handleFocusPartner = () => {
    if (!partnerLocation) {
      Alert.alert(
        'Lokasi Belum Tersedia',
        `${profile.partnerName} belum mengaktifkan berbagi lokasi.`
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
        await startSharingLocation({
          coupleId: couple?.id,
          displayName: profile.myName,
        });
        setIsSharing(true);

        // Segarkan baris lokasi saya agar langsung tampil di UI
        if (couple) {
          const { data } = await supabase
            .from('user_locations')
            .select('*')
            .eq('couple_id', couple.id);
          if (data) {
            const mapped: Record<string, UserLocation> = {};
            for (const row of data as UserLocation[]) {
              mapped[row.user_id] = row;
            }
            setLocations(mapped);
          }
        }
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

  return (
    <View style={styles.screen}>
      <Tabs.Screen options={{ headerShown: false }} />

      {/* Area Peta Penuh */}
      <View style={styles.mapContainer}>
        {Platform.OS === 'web' ? (
          <View style={styles.webFallback}>
            <Ionicons name="map" size={40} color={Colors.primary} />
            <Text style={styles.webFallbackText}>
              Buka di HP Android (APK / Expo Go) untuk peta interaktif & GPS Background.
            </Text>
          </View>
        ) : (
          <MapWebView
            ref={webViewRef}
            originWhitelist={['*']}
            source={{ html: LEAFLET_HTML, baseUrl: 'https://mylove.app' }}
            userAgent="MyLoveCoupleApp/1.0 (Android)"
            javaScriptEnabled
            domStorageEnabled
            mixedContentMode="always"
            nestedScrollEnabled
            onMessage={(e) => {
              if (e.nativeEvent.data === 'MAP_READY') {
                setMapReady(true);
              }
            }}
            style={styles.webview}
          />
        )}

        {/* Badge Jarak & Tombol Back ke Home Melayang di Atas */}
        <View style={[styles.topOverlay, { top: insets.top + 10 }]}>
          <Pressable style={styles.myPinBtn} onPress={() => router.navigate('/')}>
            <Ionicons name="chevron-back" size={20} color={Colors.primary} />
          </Pressable>

          <View style={styles.distancePill}>
            <Ionicons name="navigate-circle" size={18} color={Colors.primary} />
            <Text style={styles.distanceText}>
              Jarak kita: {formatDistance(distanceMeters)}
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

      {/* Panel Bawah Minimalis */}
      <View style={styles.bottomCard}>
        <View style={styles.partnerRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(partnerLocation?.display_name || profile.partnerName)
                .slice(0, 1)
                .toUpperCase()}
            </Text>
          </View>

          <View style={styles.partnerInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.partnerName} numberOfLines={1}>
                {partnerLocation?.display_name || profile.partnerName}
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
                ? `${partnerLocation.is_sharing ? 'Aktif' : 'Dijeda'} • ${formatRelativeTime(
                    partnerLocation.updated_at
                  )}`
                : 'Menunggu pasangan menyalakan lokasi...'}
            </Text>
          </View>

          <View style={styles.metaCol}>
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
            <Text style={styles.distanceMini}>{formatDistance(distanceMeters)}</Text>
          </View>
        </View>

        <Pressable
          onPress={handleFocusPartner}
          disabled={loading}
          style={styles.focusBtn}
        >
          {loading ? (
            <ActivityIndicator size="small" color={Colors.white} />
          ) : (
            <>
              <Ionicons name="heart-circle" size={19} color={Colors.white} />
              <Text style={styles.focusBtnText}>Fokus ke Pasangan</Text>
            </>
          )}
        </Pressable>

        <View style={styles.toggleRow}>
          <View style={styles.toggleTextCol}>
            <Text style={styles.toggleTitle}>Bagikan Lokasi Saya (Background)</Text>
            <Text style={styles.toggleSub}>
              Update otomatis tiap 15 detik / pindah &gt;15m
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

        <Pressable
          onPress={() => void Linking.openSettings()}
          style={styles.batteryHintBox}
        >
          <Ionicons name="information-circle-outline" size={16} color={Colors.textMuted} />
          <Text style={styles.batteryHintText}>
            Jika lokasi latar belakang terhenti, matikan{' '}
            <Text style={styles.batteryHintBold}>Battery Optimization (Setel Tidak Dibatasi)</Text>{' '}
            di Pengaturan Android →
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  mapContainer: { flex: 1, position: 'relative' },
  webview: { flex: 1, backgroundColor: Colors.surfaceMuted },
  webFallback: {
    flex: 1,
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
  distanceText: { fontSize: 13, fontWeight: '700', color: Colors.text },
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
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderColor: Colors.border,
    gap: 12,
  },
  partnerRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '700', color: Colors.primaryDark },
  partnerInfo: { flex: 1, marginLeft: 12, marginRight: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  partnerName: { fontSize: 16, fontWeight: '700', color: Colors.text },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  dotActive: { backgroundColor: '#16A34A' },
  dotPaused: { backgroundColor: '#9CA3AF' },
  updatedSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  metaCol: { alignItems: 'flex-end', gap: 3 },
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
  distanceMini: { fontSize: 11, fontWeight: '600', color: Colors.textMuted },
  focusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.primary,
    paddingVertical: 11,
    borderRadius: 14,
  },
  focusBtnText: { fontSize: 14, fontWeight: '700', color: Colors.white },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  toggleTextCol: { flex: 1, marginRight: 10 },
  toggleTitle: { fontSize: 13, fontWeight: '700', color: Colors.text },
  toggleSub: { fontSize: 11, color: Colors.textMuted, marginTop: 1 },
  batteryHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  batteryHintText: { flex: 1, fontSize: 11, color: Colors.textMuted, lineHeight: 15 },
  batteryHintBold: { fontWeight: '700', color: Colors.text },
});
