import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/features/auth/AuthProvider';
import { unregisterCurrentDevice } from '@/features/notifications/pushDeviceRegistration';

const workAreas = [
  { title: 'Customers', detail: 'Customer records and contact details', path: '/customers', marker: '#3C7BE8', glyph: 'CU' },
  { title: 'Policies', detail: 'Coverage and policy information', path: '/policies', marker: '#7B68D8', glyph: 'PO' },
  { title: 'Payments', detail: 'Premiums and payment history', path: '/payments', marker: '#20A885', glyph: 'PA' },
  { title: 'Reports', detail: 'Portfolio and billing summaries', path: '/reports', marker: '#DC9A37', glyph: 'RE' },
  { title: 'Notifications', detail: 'Reminders and account updates', path: '/notifications', marker: '#DB6C7D', glyph: 'NO' },
] as const;

export default function DashboardScreen() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      if (user) {
        try {
          await unregisterCurrentDevice(user.id);
        } catch {
          // Sign out should still finish if the device-token API is unreachable.
        }
      }
      await logout();
    } finally {
      router.replace('/login');
      setLoggingOut(false);
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <View style={styles.brandLockup}>
          <View style={styles.brandIcon}><Text style={styles.brandText}>IM</Text></View>
          <Text style={[styles.brandName, width >= 768 && styles.desktopBrandName]}>Insurance Manager</Text>
        </View>
        <Pressable onPress={() => void handleLogout()} disabled={loggingOut} style={styles.logout} accessibilityRole="button">
          <Text style={[styles.logoutText, width >= 768 && styles.desktopLogoutText]}>{loggingOut ? 'Signing out…' : 'Sign out'}</Text>
        </Pressable>
      </View>

      <View style={styles.greeting}>
        <Text style={styles.kicker}>YOUR WORKSPACE</Text>
        <Text style={styles.title}>Good to see you, {user?.name?.split(' ')[0] || 'there'}.</Text>
        <Text style={styles.subtitle}>Your insurance portfolio, all in one place.</Text>
        <View style={styles.rolePill}><Text style={styles.roleText}>{user?.role}</Text></View>
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Workspace</Text>
        <Text style={styles.sectionHint}>Choose an area to get started</Text>
      </View>
      <View style={styles.grid}>
        {workAreas.map((area) => (
          <Pressable
            key={area.title}
            onPress={() => router.push(area.path)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${area.title}`}
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
          >
            <View style={styles.cardTop}>
              <View style={[styles.cardIcon, { backgroundColor: `${area.marker}16` }]}>
                <Text style={[styles.cardGlyph, { color: area.marker }]}>{area.glyph}</Text>
              </View>
              <Text style={styles.cardArrow}>›</Text>
            </View>
            <Text style={styles.cardTitle}>{area.title}</Text>
            <Text style={styles.cardDetail}>{area.detail}</Text>
          </Pressable>
        ))}
      </View>
      {user?.role === 'ADMIN' ? (
        <Pressable onPress={() => router.push('/admin')} style={styles.adminLink} accessibilityRole="button">
          <Text style={styles.adminTitle}>Administration</Text>
          <Text style={styles.adminDetail}>User accounts and infrastructure settings</Text>
          <Text style={styles.adminArrow}>›</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { width: '100%', maxWidth: 980, alignSelf: 'center', padding: 24, paddingTop: 18, paddingBottom: 44 },
  topBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 11, flexShrink: 1, minWidth: 0 },
  brandIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: '#2159D1', alignItems: 'center', justifyContent: 'center' },
  brandText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  brandName: { color: '#344054', fontSize: 15, fontWeight: '700', flexShrink: 1 },
  desktopBrandName: { fontSize: 16 },
  logout: { paddingVertical: 10, paddingHorizontal: 13, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E0E6F0' },
  logoutText: { color: '#344054', fontSize: 14, fontWeight: '600' },
  desktopLogoutText: { fontSize: 15 },
  greeting: { marginTop: 36, marginBottom: 31 },
  kicker: { color: '#2159D1', fontSize: 12, fontWeight: '800', letterSpacing: 1.5, marginBottom: 9 },
  title: { color: '#162033', fontSize: 29, lineHeight: 35, fontWeight: '700', flexShrink: 1 },
  subtitle: { color: '#657187', fontSize: 15, lineHeight: 21, marginTop: 8 },
  rolePill: { alignSelf: 'flex-start', marginTop: 17, backgroundColor: '#E8EEFC', borderRadius: 20, paddingHorizontal: 11, paddingVertical: 6 },
  roleText: { color: '#214FAF', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  sectionHeading: { marginBottom: 14 },
  sectionTitle: { color: '#263247', fontSize: 18, fontWeight: '700' },
  sectionHint: { color: '#8993A5', fontSize: 13, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { flexGrow: 1, flexBasis: 250, minHeight: 158, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 17, borderWidth: 1, borderColor: '#E9EDF4' },
  cardPressed: { borderColor: '#A8BDEB', backgroundColor: '#FBFCFF' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  cardIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cardGlyph: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4 },
  cardArrow: { color: '#9AA5B5', fontSize: 26, lineHeight: 25 },
  cardTitle: { color: '#202B3D', fontSize: 16, fontWeight: '700' },
  cardDetail: { color: '#6D7789', fontSize: 13, lineHeight: 18, marginTop: 5 },
  adminLink: { marginTop: 22, position: 'relative', backgroundColor: '#EEF2F8', borderRadius: 13, padding: 16, paddingRight: 38 },
  adminTitle: { color: '#263247', fontSize: 14, fontWeight: '700' },
  adminDetail: { color: '#6D7789', fontSize: 12, marginTop: 4 },
  adminArrow: { position: 'absolute', right: 16, top: 12, color: '#657187', fontSize: 26 },
});
