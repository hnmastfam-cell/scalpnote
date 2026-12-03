import type { DocumentPickerAsset } from 'expo-document-picker';
import { File } from 'expo-file-system';

export const readPicked = (asset: DocumentPickerAsset): Promise<ArrayBuffer> => new File(asset.uri).arrayBuffer();
