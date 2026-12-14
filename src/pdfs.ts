import { randomUUID } from 'expo-crypto';
import { getDocumentAsync } from 'expo-document-picker';
import type { DocumentPickerAsset } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { backend, unwrap } from './data';
import type { Song } from './data';

export const pdfTypes = [
  { kind: 'lyrics', column: 'lyrics_pdf_path', label: 'Letra' },
  { kind: 'chords', column: 'chords_pdf_path', label: 'Cifra' },
] as const;

export type PdfKind = typeof pdfTypes[number]['kind'];
export type PdfType = typeof pdfTypes[number];
export type PdfChanges = Partial<Record<PdfKind, DocumentPickerAsset | null>>;

const maxPdfSize = 50_000_000;
const storage = () => backend!.storage.from('song-pdfs');

function validateSize(size: number) {
  if (size > maxPdfSize) throw new Error('O PDF deve ter até 50 MB.');
}

export async function pickSongPdf() {
  const result = await getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  if (result.canceled) return undefined;
  const asset = result.assets[0];
  validateSize(asset.size ?? new File(asset.uri).size);
  return asset;
}

export async function removeUnusedPdfs(...paths: (string | null | undefined)[]) {
  const files = paths.filter((path): path is string => !!path);
  if (!files.length) return;
  try {
    await storage().remove(files);
  } catch {
    // A subsequent cleanup can retry unreachable files.
  }
}

export async function saveSongWithPdfs(
  groupId: string, song: Song | undefined,
  fields: Pick<Song, 'title' | 'artist' | 'musical_key' | 'reference_url'>, changes: PdfChanges,
) {
  const id = song?.id ?? randomUUID();
  const attempted: string[] = [];
  const replaced: string[] = [];
  const record = {
    ...fields,
    lyrics_pdf_path: song?.lyrics_pdf_path ?? null,
    chords_pdf_path: song?.chords_pdf_path ?? null,
  };

  try {
    for (const { kind, column, label } of pdfTypes) {
      const asset = changes[kind];
      if (asset === undefined) continue;
      const previous = record[column];
      if (previous) replaced.push(previous);
      if (asset === null) {
        record[column] = null;
        continue;
      }

      const file = new File(asset.uri);
      validateSize(file.size);
      const bytes = await file.arrayBuffer();
      const header = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 1024));
      if (!String.fromCharCode(...header).includes('%PDF-')) {
        throw new Error(label + ': selecione um arquivo PDF válido.');
      }
      const path = groupId + '/' + id + '/' + kind + '-' + randomUUID() + '.pdf';
      attempted.push(path);
      unwrap(await storage().upload(path, bytes, { contentType: 'application/pdf' }));
      record[column] = path;
    }

    const table = backend!.from('songs');
    if (song) {
      let update = table.update(record).eq('group_id', groupId).eq('id', id);
      for (const { column } of pdfTypes) {
        const previous = song[column];
        update = previous === null ? update.is(column, null) : update.eq(column, previous);
      }
      const result = unwrap(await update.select('id').maybeSingle());
      if (!result) throw new Error('Esta música foi alterada. Atualize a lista antes de tentar novamente.');
    } else {
      unwrap(await table.insert({ ...record, group_id: groupId, id }));
    }
  } catch (failure) {
    // The storage delete policy protects attachments already referenced by the song.
    await removeUnusedPdfs(...attempted);
    throw failure;
  }
  await removeUnusedPdfs(...replaced);
}

export async function fetchSongPdf(path: string, filename: string) {
  const signed = unwrap(await storage().createSignedUrl(path, 300));
  if (!signed) throw new Error('Não foi possível liberar o PDF.');
  const directory = new Directory(Paths.cache, 'cimbalo-pdf-' + randomUUID());
  directory.create();
  try {
    return await File.downloadFileAsync(signed.signedUrl, new File(directory, filename));
  } catch (failure) {
    if (directory.exists) directory.delete();
    throw failure;
  }
}

export async function savePdfToDevice(file: File) {
  if (Platform.OS === 'android') {
    const permissions = await StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permissions.granted) return false;
    const uri = await StorageAccessFramework.createFileAsync(
      permissions.directoryUri, file.name.replace(/[.]pdf$/i, ''), 'application/pdf',
    );
    const destination = new File(uri);
    try {
      await file.copy(destination, { overwrite: true });
    } catch (failure) {
      if (destination.exists) destination.delete();
      throw failure;
    }
    return true;
  }

  if (!await Sharing.isAvailableAsync()) throw new Error('Não foi possível abrir as opções para salvar o arquivo.');
  await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Salvar PDF' });
  return false;
}
