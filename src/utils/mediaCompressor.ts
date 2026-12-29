import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';

const STORAGE_BUCKET = 'memories';
const MAX_IMAGE_WIDTH = 1080;
const IMAGE_COMPRESS_QUALITY = 0.65;
const MAX_VIDEO_DURATION_SEC = 30;
const MAX_VIDEO_BYTES = 15 * 1024 * 1024; // 15 MB batas aman kuota storage

export const VIDEO_PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['videos'],
  allowsEditing: true,
  videoMaxDuration: MAX_VIDEO_DURATION_SEC,
  videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
};

export interface VideoValidationMeta {
  duration?: number | null; // detik atau milidetik dari expo-image-picker
  fileSize?: number | null;
  mimeType?: string | null;
}

function buildStoragePath(coupleId: string, ext: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${coupleId}/${Date.now()}-${rand}.${ext}`;
}

export async function compressAndUploadImage(
  uri: string,
  coupleId: string
): Promise<string> {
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

  const response = await fetch(savedUri);
  const arrayBuffer = await response.arrayBuffer();
  const filePath = buildStoragePath(coupleId, ext);

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, arrayBuffer, {
      contentType,
      upsert: false,
    });

  if (error) {
    throw error;
  }

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

export async function uploadCompressedVideo(
  uri: string,
  coupleId: string,
  meta?: VideoValidationMeta
): Promise<string> {
  if (meta?.duration != null && meta.duration > 0) {
    // expo-image-picker mengembalikan milidetik di native (misal 30000 = 30 detik)
    const durationSec = meta.duration > 300 ? meta.duration / 1000 : meta.duration;
    if (durationSec > MAX_VIDEO_DURATION_SEC + 0.5) {
      throw new Error(`Durasi video maksimal ${MAX_VIDEO_DURATION_SEC} detik.`);
    }
  }

  if (meta?.fileSize != null && meta.fileSize > MAX_VIDEO_BYTES) {
    throw new Error('Ukuran video maksimal 15 MB agar hemat kuota storage.');
  }

  const response = await fetch(uri);
  const arrayBuffer = await response.arrayBuffer();

  if (arrayBuffer.byteLength > MAX_VIDEO_BYTES) {
    throw new Error('Ukuran video melebihi 15 MB. Pilih video maksimal 30 detik dengan kualitas Medium.');
  }

  const mimeType = meta?.mimeType || 'video/mp4';
  const ext = mimeType.includes('quicktime') ? 'mov' : 'mp4';
  const filePath = buildStoragePath(coupleId, ext);

  const { error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(filePath, arrayBuffer, {
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    throw error;
  }

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}
