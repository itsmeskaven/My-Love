import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

const STORAGE_BUCKET = 'memories';
const MAX_IMAGE_WIDTH = 1080;
const IMAGE_COMPRESS_QUALITY = 0.65;
const AVATAR_WIDTH = 300;
const AVATAR_QUALITY = 0.7;

export const MULTI_MEDIA_PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images', 'videos'],
  allowsMultipleSelection: true,
  orderedSelection: true,
  quality: 1,
};

export interface PickedMediaItem {
  uri: string;
  isVideo: boolean;
}

export interface UploadedMemoryResult {
  publicUrl: string;
  isVideo: boolean;
}

async function compressImageToWebpOrJpeg(
  uri: string,
  maxWidth: number,
  compressQuality: number
): Promise<{ savedUri: string; contentType: string; ext: string }> {
  const initialRef = await ImageManipulator.manipulate(uri).renderAsync();
  const targetRef =
    initialRef.width > maxWidth
      ? await ImageManipulator.manipulate(initialRef)
          .resize({ width: maxWidth })
          .renderAsync()
      : initialRef;

  try {
    const saved = await targetRef.saveAsync({
      compress: compressQuality,
      format: SaveFormat.WEBP,
    });
    return { savedUri: saved.uri, contentType: 'image/webp', ext: 'webp' };
  } catch {
    const fallback = await targetRef.saveAsync({
      compress: compressQuality,
      format: SaveFormat.JPEG,
    });
    return { savedUri: fallback.uri, contentType: 'image/jpeg', ext: 'jpg' };
  }
}

export async function compressAndUploadImage(
  uri: string,
  coupleId: string,
  index = 0,
  batchTs = Date.now()
): Promise<string> {
  const { savedUri, contentType, ext } = await compressImageToWebpOrJpeg(
    uri,
    MAX_IMAGE_WIDTH,
    IMAGE_COMPRESS_QUALITY
  );

  const filePath = `${coupleId}/${batchTs}_${index}.${ext}`;
  const response = await fetch(savedUri);
  const arrayBuffer = await response.arrayBuffer();

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, arrayBuffer, {
      contentType,
      upsert: false,
    });

  if (error) throw error;

  return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath).data.publicUrl;
}

export async function uploadCompressedVideo(
  uri: string,
  coupleId: string,
  index = 0,
  batchTs = Date.now(),
  onFilePercent?: (pct: number) => void
): Promise<string> {
  // Tanpa batas durasi atau ukuran file. Upload langsung ke bucket `memories`.
  const filePath = `${coupleId}/${batchTs}_${index}.mp4`;
  const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token ?? publishableKey;

  if (Platform.OS === 'web') {
    const res = await fetch(uri);
    const blob = await res.blob();
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, blob, {
        contentType: 'video/mp4',
        upsert: false,
      });
    if (error) throw error;
    onFilePercent?.(100);
    return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath).data.publicUrl;
  }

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
        onFilePercent?.(
          Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)))
        );
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onFilePercent?.(100);
        resolve();
      } else {
        let message = `Upload video gagal (HTTP ${xhr.status})`;
        try {
          const parsed = JSON.parse(xhr.responseText) as {
            message?: string;
            error?: string;
          };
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
      name: `${batchTs}_${index}.mp4`,
      type: 'video/mp4',
    } as unknown as Blob);

    xhr.send(formData);
  });

  return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath).data.publicUrl;
}

export async function uploadMultipleMemories(
  items: PickedMediaItem[],
  coupleId: string,
  onProgress?: (currentIndexOneBased: number, total: number, filePct: number) => void
): Promise<UploadedMemoryResult[]> {
  const batchTs = Date.now();
  const total = items.length;
  const results: UploadedMemoryResult[] = [];

  for (let i = 0; i < total; i++) {
    const item = items[i];
    onProgress?.(i + 1, total, 5);

    const publicUrl = item.isVideo
      ? await uploadCompressedVideo(item.uri, coupleId, i, batchTs, (pct) =>
          onProgress?.(i + 1, total, pct)
        )
      : await compressAndUploadImage(item.uri, coupleId, i, batchTs);

    onProgress?.(i + 1, total, 100);
    results.push({ publicUrl, isVideo: item.isVideo });
  }

  return results;
}

export async function compressAndUploadAvatar(
  uri: string,
  coupleId: string,
  userId: string
): Promise<string> {
  const { savedUri, contentType, ext } = await compressImageToWebpOrJpeg(
    uri,
    AVATAR_WIDTH,
    AVATAR_QUALITY
  );

  const filePath = `${coupleId}/avatar_${userId}_${Date.now()}.${ext}`;
  const response = await fetch(savedUri);
  const arrayBuffer = await response.arrayBuffer();

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, arrayBuffer, {
      contentType,
      upsert: false,
    });

  if (error) throw error;

  return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath).data.publicUrl;
}
