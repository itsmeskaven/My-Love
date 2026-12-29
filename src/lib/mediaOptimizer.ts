import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export const MAX_IMAGE_WIDTH = 1440;
export const IMAGE_WEBP_QUALITY = 0.8;
export const MAX_VIDEO_DURATION_SEC = 30;
export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export interface OptimizedMedia {
  uri: string;
  isVideo: boolean;
  mimeType: string;
  extension: string;
  width: number;
  height: number;
}

export async function pickAndOptimizeMedia(): Promise<OptimizedMedia | null> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Izin akses galeri diperlukan untuk memilih foto/video.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    allowsEditing: false,
    quality: 1,
    videoMaxDuration: MAX_VIDEO_DURATION_SEC,
    videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
    videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
  });

  if (result.canceled || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  const isVideo = asset.type === 'video';

  if (isVideo) {
    if (asset.duration && asset.duration > (MAX_VIDEO_DURATION_SEC + 1) * 1000) {
      throw new Error(`Durasi video maksimal ${MAX_VIDEO_DURATION_SEC} detik.`);
    }
    if (asset.fileSize && asset.fileSize > MAX_FILE_SIZE_BYTES) {
      throw new Error('Ukuran video melebihi batas 15 MB. Pilih video yang lebih pendek.');
    }

    return {
      uri: asset.uri,
      isVideo: true,
      mimeType: asset.mimeType ?? 'video/mp4',
      extension: 'mp4',
      width: asset.width,
      height: asset.height,
    };
  }

  // Kompresi gambar tajam hemat kuota (WebP di Android/Web, JPEG tajam di iOS jika perlu)
  const useWebp = Platform.OS !== 'ios';
  const manipulator = ImageManipulator.manipulate(asset.uri);
  if (asset.width > MAX_IMAGE_WIDTH) {
    manipulator.resize({ width: MAX_IMAGE_WIDTH });
  }
  const rendered = await manipulator.renderAsync();
  const saved = await rendered.saveAsync({
    compress: IMAGE_WEBP_QUALITY,
    format: useWebp ? SaveFormat.WEBP : SaveFormat.JPEG,
  });

  return {
    uri: saved.uri,
    isVideo: false,
    mimeType: useWebp ? 'image/webp' : 'image/jpeg',
    extension: useWebp ? 'webp' : 'jpg',
    width: saved.width,
    height: saved.height,
  };
}

export async function uploadMemoryToStorage(
  coupleId: string,
  media: OptimizedMedia
): Promise<string> {
  const response = await fetch(media.uri);
  const arrayBuffer = await response.arrayBuffer();

  if (arrayBuffer.byteLength > MAX_FILE_SIZE_BYTES) {
    throw new Error('Ukuran file melebihi batas 15 MB setelah diproses.');
  }

  const filePath = `${coupleId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${media.extension}`;

  const { error } = await supabase.storage
    .from('memories')
    .upload(filePath, arrayBuffer, {
      contentType: media.mimeType,
      upsert: false,
    });

  if (error) {
    throw error;
  }

  const { data } = supabase.storage.from('memories').getPublicUrl(filePath);
  return data.publicUrl;
}
