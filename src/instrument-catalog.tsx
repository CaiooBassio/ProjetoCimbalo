import { useState } from 'react';
import { Text, View } from 'react-native';
import { backend, unwrap } from './data';
import type { Instrument } from './data';
import { Button, Field, Icon, IconButton, Message, styles } from './ui';

export function InstrumentCatalog({ groupId, instruments, onSaved }: {
  groupId: string; instruments: Instrument[]; onSaved: (instrument: Instrument) => void;
}) {
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function clear() {
    setName('');
    setEditingId('');
    setError('');
  }

  async function save() {
    const value = name.trim();
    if (!backend || busy || !value) return;

    setBusy(true);
    setError('');
    try {
      const catalog = backend.from('group_instruments');
      const result = editingId
        ? await catalog.update({ name: value }).eq('group_id', groupId).eq('id', editingId).select('id,name').single()
        : await catalog.insert({ group_id: groupId, name: value }).select('id,name').single();
      if (result.error?.code === '23505') throw new Error('Já existe uma opção com esse nome no grupo.');
      const saved = unwrap(result);
      if (!saved) throw new Error('Não foi possível salvar a opção.');
      onSaved(saved);
      clear();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <View style={styles.card}>
      <Field label={editingId ? 'Editar instrumento ou função' : 'Novo instrumento ou função'}
        value={name} onChangeText={setName} placeholder="Teclado, Voz…" maxLength={80} editable={!busy} />
      {!!error && <Message error>{error}</Message>}
      <Button label={busy ? 'Salvando…' : editingId ? 'Salvar alteração' : 'Cadastrar'}
        disabled={busy || !name.trim()} onPress={save} />
      {!!editingId && <Button label="Cancelar edição" secondary disabled={busy} onPress={clear} />}
    </View>
    {instruments.length === 0 && <Message>Nenhuma opção cadastrada no grupo.</Message>}
    {instruments.map(instrument => <View key={instrument.id} style={[styles.card, styles.row]}>
      <Icon name="music" />
      <Text style={[styles.label, styles.fill]}>{instrument.name}</Text>
      {!busy && <IconButton name="edit-2" label={'Editar ' + instrument.name} onPress={() => {
        setEditingId(instrument.id);
        setName(instrument.name);
        setError('');
      }} />}
    </View>)}
  </>;
}
