import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { backend, unwrap } from './data';
import { Button, Field, Icon, Message, styles, Title } from './ui';

export function AuthScreen({ preview }: { preview: () => void }) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    const address = email.trim().toLowerCase();
    if (!backend || busy) return;
    setError('');
    if (!address.includes('@')) {
      setError('Informe um e-mail válido.');
      return;
    }
    if ((mode === 'login' && !password) || (mode === 'signup' && password.length < 8)) {
      setError(mode === 'signup' ? 'Use uma senha de pelo menos 8 caracteres.' : 'Informe sua senha.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        const { error: signInError } = await backend.auth.signInWithPassword({ email: address, password });
        if (signInError) throw signInError;
      } else {
        const { session } = unwrap(await backend.auth.signUp({ email: address, password }));
        if (!session) {
          setMode('login');
          setError('O cadastro não iniciou a sessão. Verifique se Confirm email está desativado no Supabase.');
        }
      }
    } catch (failure) {
      const message = (failure as Error).message;
      setError(message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : message);
    } finally {
      setBusy(false);
    }
  }

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <View style={[styles.content, styles.narrow]}>
        <View style={styles.row}><Icon name="music" /><Text style={styles.section}>Címbalo</Text></View>
        <Title>{mode === 'signup' ? 'Crie sua conta' : 'Seu louvor, em sintonia.'}</Title>
        <Message>Organize o repertório, os integrantes e as escalas do seu grupo de louvor.</Message>
        {backend ? <View style={styles.card}>
          <Field label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address"
            autoCapitalize="none" autoComplete="email" editable={!busy} />
          <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry editable={!busy}
            autoCapitalize="none" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
          {!!error && <Message error>{error}</Message>}
          <Button label={busy ? 'Aguarde…' : mode === 'signup' ? 'Criar conta' : 'Entrar'}
            onPress={submit} disabled={busy} />
          <Button label={mode === 'login' ? 'Criar uma conta' : 'Voltar para entrar'} secondary disabled={busy}
            onPress={() => { setError(''); setMode(mode === 'login' ? 'signup' : 'login'); }} />
        </View> : <Message>Para entrar com uma conta real, configure o projeto Supabase conforme o README.</Message>}
        <Button label="Explorar demonstração" icon="play-circle" secondary onPress={preview} />
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}
