import { useState } from 'react';
import { AxiosError } from 'axios';
import { useRouter } from 'expo-router';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/features/auth/AuthProvider';

function loginErrorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    if (error.response?.status === 401) return 'Email or password is incorrect.';
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    return 'Unable to reach the server. Check your connection and try again.';
  }
  return error instanceof Error ? error.message : 'Login failed. Please try again.';
}

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setError('');
    if (!email.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      router.replace('/dashboard');
    } catch (caught) {
      setError(loginErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView style={styles.keyboard} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>IM</Text></View>
          <Text style={styles.eyebrow}>INSURANCE MANAGER</Text>
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>Sign in to manage your insurance workspace.</Text>

          <View style={styles.form}>
            <Text style={styles.label}>Email address</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              style={styles.input}
              placeholder="name@company.com"
              placeholderTextColor="#94A3B8"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              autoComplete="email"
              accessibilityLabel="Email address"
              returnKeyType="next"
            />

            <View style={styles.passwordLabelRow}>
              <Text style={styles.label}>Password</Text>
            </View>
            <View style={styles.passwordField}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                style={styles.passwordInput}
                placeholder="Enter your password"
                placeholderTextColor="#94A3B8"
                secureTextEntry={!passwordVisible}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                autoComplete="current-password"
                accessibilityLabel="Password"
                onSubmitEditing={() => void submit()}
                returnKeyType="go"
              />
              <Pressable onPress={() => setPasswordVisible((visible) => !visible)} accessibilityRole="button">
                <Text style={styles.showPassword}>{passwordVisible ? 'Hide' : 'Show'}</Text>
              </Pressable>
            </View>

            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

            <Pressable
              onPress={() => void submit()}
              disabled={submitting}
              accessibilityRole="button"
              style={({ pressed }) => [styles.submit, pressed && !submitting && styles.submitPressed, submitting && styles.submitDisabled]}>
              {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitText}>Sign in</Text>}
            </Pressable>
          </View>

          <Text style={styles.footer}>Sign-in is managed by your organization. Public registration is unavailable.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F8FC' },
  keyboard: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 28 },
  brandMark: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#2159D1', alignItems: 'center', justifyContent: 'center', marginBottom: 26 },
  brandMarkText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', letterSpacing: 0.5 },
  eyebrow: { color: '#2159D1', fontSize: 12, fontWeight: '800', letterSpacing: 1.7, marginBottom: 10 },
  title: { color: '#162033', fontSize: 33, lineHeight: 38, fontWeight: '700' },
  subtitle: { color: '#657187', fontSize: 16, lineHeight: 22, marginTop: 9, marginBottom: 32 },
  form: { gap: 10 },
  label: { color: '#263247', fontSize: 14, fontWeight: '600', marginTop: 5 },
  input: { height: 54, borderWidth: 1, borderColor: '#DCE3ED', borderRadius: 12, backgroundColor: '#FFFFFF', paddingHorizontal: 15, color: '#162033', fontSize: 16 },
  passwordLabelRow: { marginTop: 7 },
  passwordField: { height: 54, borderWidth: 1, borderColor: '#DCE3ED', borderRadius: 12, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15 },
  passwordInput: { flex: 1, height: '100%', color: '#162033', fontSize: 16 },
  showPassword: { color: '#2159D1', fontSize: 14, fontWeight: '700', paddingVertical: 10, paddingLeft: 12 },
  error: { color: '#B42318', fontSize: 14, lineHeight: 19, marginTop: 4 },
  submit: { height: 54, borderRadius: 12, backgroundColor: '#2159D1', alignItems: 'center', justifyContent: 'center', marginTop: 13 },
  submitPressed: { backgroundColor: '#1948B2' },
  submitDisabled: { opacity: 0.7 },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  footer: { color: '#8993A5', textAlign: 'center', fontSize: 13, lineHeight: 18, marginTop: 30 },
});
