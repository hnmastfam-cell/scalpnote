import type { DocumentPickerAsset } from 'expo-document-picker';

export const readPicked = async (asset: DocumentPickerAsset): Promise<ArrayBuffer> => {
  if (asset.file) return asset.file.arrayBuffer();
  return (await fetch(asset.uri)).arrayBuffer();
};
