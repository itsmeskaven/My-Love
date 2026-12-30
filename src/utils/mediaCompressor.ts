import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

const STORAGE_BUCKET = 'memories';
const MAX_IMAGE_WIDTH = 1080;
const IMAGE_COMPRESS_QUALITY = 0.65;

export const MEDIA_PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images', 'videos'],
  allowsEditing: false,
  quality: 1,
  videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
  videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
};

export async function compressAndUploadImage(
  uri: string,
  coupleId: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  onProgress?.(10);

  const initialRef = await ImageManipulator.manipulate(uri).renderAsync();
  const targetRef =
    initialRef.width > MAX_IMAGE_WIDTH
      ? await ImageManipulator.manipulate(initialRef)
          .resize({ width: MAX_IMAGE_WIDTH })
          .renderAsync()
      : initialRef;

  let savedUri: string;
  let contentType = 'image/webp';
  let ext = 'webp';

  try {
    const saved = await targetRef.saveAsync({
      compress: IMAGE_COMPRESS_QUALITY,
      format: SaveFormat.WEBP,
    });
    savedUri = saved.uri;
  } catch {
    const fallback = await targetRef.saveAsync({
      compress: IMAGE_COMPRESS_QUALITY,
      format: SaveFormat.JPEG,
    });
    savedUri = fallback.uri;
    contentType = 'image/jpeg';
    ext = 'jpg';
  }

  onProgress?.(45);

  const filePath = `${coupleId}/${Date.now()}.${ext}`;
  const response = await fetch(savedUri);
  const arrayBuffer = await response.arrayBuffer();

  onProgress?.(75);

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, arrayBuffer, {
      contentType,
      upsert: false,
    });

  if (error) {
    throw error;
  }

  onProgress?.(100);
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

export async function uploadCompressedVideo(
  uri: string,
  coupleId: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  // TODO: Integrasikan `react-native-compressor` (Video.compress) di build APK native
  // jika nanti ingin kompresi video hardware/FFmpeg lebih agresif sebelum di-upload.
  const timestamp = Date.now();
  const filePath = `${coupleId}/${timestamp}.mp4`;
  const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token ?? publishableKey;

  if (Platform.OS === 'web') {
    onProgress?.(20);
    const res = await fetch(uri);
    const blob = await res.blob();
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, blob, {
        contentType: 'video/mp4',
        upsert: false,
      });
    if (error) throw error;
    onProgress?.(100);
    return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath).data.publicUrl;
  }

  // Streaming upload langsung dari disk Android/iOS dengan progress real-time (anti-OOM untuk video panjang)
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `${supabaseUrl}/storage/v1/object/${STORAGE_BUCKET}/${filePath}`
    );
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('apikey', publishableKey);
    xhr.setRequestHeader('x-upsert', 'false');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        let message = `Upload video gagal (HTTP ${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
          if (parsed.message || parsed.error) {
            message = parsed.message || parsed.error || message;
          }
        } catch {
          // Gunakan pesan status HTTP default
        }
        reject(new Error(message));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Koneksi jaringan terputus saat mengunggah video.'));
    };

    const formData = new FormData();
    formData.append('cacheControl', '3600');
    formData.append('', {
      uri,
      name: `${timestamp}.mp4`,
      type: 'video/mp4',
    } as unknown as Blob);

    xhr.send(formData);
  });

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}
