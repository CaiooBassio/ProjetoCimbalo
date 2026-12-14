import { isRunningInExpoGo } from 'expo';
import type { File } from 'expo-file-system';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchSongPdf, savePdfToDevice } from './pdfs';
import { Button, color, IconButton, Loading, Message, styles } from './ui';

const PdfViewer = lazy(() => import('react-native-pdf'));

export function SongPdf({ path, kindLabel, songTitle, previous, next, close }: {
  path: string; kindLabel: string; songTitle: string; previous?: () => void; next?: () => void; close: () => void;
}) {
  const [file, setFile] = useState<File>();
  const [loadError, setLoadError] = useState('');
  const [viewError, setViewError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let mounted = true;
    let downloaded: File | undefined;
    const cleanTitle = songTitle.replace(/[^\p{L}\p{N} _-]/gu, '-').slice(0, 90).trim();
    const filename = (cleanTitle || 'Cimbalo') + ' - ' + kindLabel + '.pdf';

    fetchSongPdf(path, filename).then(result => {
      downloaded = result;
      if (mounted) setFile(result);
      else if (result.parentDirectory.exists) result.parentDirectory.delete();
    }).catch(() => {
      if (mounted) setLoadError('Não foi possível carregar o PDF.');
    });

    return () => {
      mounted = false;
      if (downloaded?.parentDirectory.exists) downloaded.parentDirectory.delete();
    };
  }, [path, kindLabel, songTitle, attempt]);

  async function download() {
    if (!file || saving) return;
    setSaving(true);
    setSaved(false);
    setSaveError('');
    try {
      setSaved(await savePdfToDevice(file));
    } catch {
      setSaveError('Não foi possível salvar o PDF no aparelho.');
    } finally {
      setSaving(false);
    }
  }

  function closeWhenReady() {
    if (!saving) close();
  }

  return <Modal animationType="none" onRequestClose={closeWhenReady} presentationStyle="fullScreen">
    <SafeAreaView style={styles.screen}>
      <View style={pdfStyles.toolbar}>
        <View style={styles.fill}>
          <Text style={styles.section} accessibilityRole="header">{kindLabel}</Text>
          <Message>{songTitle}</Message>
        </View>
        {!saving && previous && <IconButton name="chevron-left" label="Cifra anterior" onPress={previous} />}
        {!saving && next && <IconButton name="chevron-right" label="Próxima cifra" onPress={next} />}
        <IconButton name="x" label="Fechar PDF" onPress={closeWhenReady} />
      </View>

      {loadError ? <View style={styles.content}>
        <Message error>{loadError}</Message>
        <Button label="Tentar novamente" secondary onPress={() => {
          setLoadError('');
          setAttempt(current => current + 1);
        }} />
      </View> : !file ? <Loading /> : isRunningInExpoGo() ? <View style={[styles.content, styles.fill]}>
        <Message>A visualização de PDF está disponível na versão instalada do Címbalo. Você pode baixar o arquivo aqui.</Message>
      </View> : viewError ? <View style={[styles.content, styles.fill]}><Message error>{viewError}</Message></View> :
        <Suspense fallback={<Loading />}>
          <PdfViewer source={{ uri: file.uri }} trustAllCerts={false} style={pdfStyles.document}
            onError={() => setViewError('Este PDF não pôde ser exibido. Você ainda pode baixá-lo.')} />
        </Suspense>}

      {!!file && <View style={pdfStyles.actions}>
        <Button label={saving ? 'Salvando…' : 'Baixar PDF'} icon="download" onPress={download} disabled={saving} />
        {!!saveError && <Message error>{saveError}</Message>}
        {saved && <Message>PDF salvo na pasta selecionada.</Message>}
      </View>}
    </SafeAreaView>
  </Modal>;
}

const pdfStyles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, backgroundColor: color.white },
  document: { flex: 1, width: '100%', backgroundColor: color.sage },
  actions: { backgroundColor: color.white, padding: 16, gap: 8 },
});
