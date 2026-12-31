import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

export interface BusinessRecord {
  id: string;
  title: string;
  subtitle: string;
  detail?: string;
  sortValue?: number;
}

interface RecordsScreenProps {
  title: string;
  description: string;
  load: () => Promise<BusinessRecord[]>;
  emptyMessage: string;
}

export function RecordsScreen({ title, description, load, emptyMessage }: RecordsScreenProps) {
  const router = useRouter();
  const [records, setRecords] = useState<BusinessRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    load().then((result) => {
      if (active) setRecords(result);
    }).catch(() => {
      if (active) setError('Could not load this information. Check the connection and try again.');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [attempt, load]);

  return (
    <ScrollView style={businessStyles.page} contentContainerStyle={businessStyles.content}>
      <Pressable onPress={() => router.back()} style={businessStyles.back} accessibilityRole="button"><Text style={businessStyles.backText}>‹  Dashboard</Text></Pressable>
      <Text style={businessStyles.eyebrow}>WORKSPACE</Text>
      <Text style={businessStyles.title}>{title}</Text>
      <Text style={businessStyles.description}>{description}</Text>
      {loading ? <View style={businessStyles.state}><ActivityIndicator color="#2159D1" /><Text style={businessStyles.stateText}>Loading {title.toLowerCase()}…</Text></View> : null}
      {!loading && error ? (
        <View style={businessStyles.stateCard}>
          <Text style={businessStyles.stateTitle}>Unable to load</Text>
          <Text style={businessStyles.stateText}>{error}</Text>
          <Pressable onPress={() => setAttempt((value) => value + 1)} style={businessStyles.retry}><Text style={businessStyles.retryText}>Try again</Text></Pressable>
        </View>
      ) : null}
      {!loading && !error && records.length === 0 ? <View style={businessStyles.stateCard}><Text style={businessStyles.stateTitle}>Nothing here yet</Text><Text style={businessStyles.stateText}>{emptyMessage}</Text></View> : null}
      {!loading && !error ? records.map((record) => (
        <View key={record.id} style={businessStyles.record}>
          <View style={businessStyles.recordMark} />
          <View style={businessStyles.recordBody}>
            <Text style={businessStyles.recordTitle}>{record.title}</Text>
            <Text style={businessStyles.recordSubtitle}>{record.subtitle}</Text>
            {record.detail ? <Text style={businessStyles.recordDetail}>{record.detail}</Text> : null}
          </View>
        </View>
      )) : null}
    </ScrollView>
  );
}

export const businessStyles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F6F8FC' },
  content: { width: '100%', maxWidth: 820, alignSelf: 'center', padding: 24, paddingTop: 20, paddingBottom: 44 },
  back: { alignSelf: 'flex-start', paddingVertical: 8, paddingRight: 12, marginBottom: 25 },
  backText: { color: '#2159D1', fontSize: 14, fontWeight: '700' },
  eyebrow: { color: '#2159D1', fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 8 },
  title: { color: '#162033', fontSize: 28, fontWeight: '700' },
  description: { color: '#657187', fontSize: 14, lineHeight: 20, marginTop: 7, marginBottom: 23 },
  state: { minHeight: 100, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  stateCard: { backgroundColor: '#FFFFFF', padding: 19, borderRadius: 15, borderWidth: 1, borderColor: '#E9EDF4', marginTop: 5 },
  stateTitle: { color: '#263247', fontSize: 15, fontWeight: '700' },
  stateText: { color: '#798497', fontSize: 13, lineHeight: 18, marginTop: 6 },
  retry: { alignSelf: 'flex-start', backgroundColor: '#E8EEFC', borderRadius: 9, paddingVertical: 9, paddingHorizontal: 13, marginTop: 13 },
  retryText: { color: '#214FAF', fontSize: 13, fontWeight: '700' },
  record: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#E9EDF4', marginBottom: 10 },
  recordMark: { width: 8, height: 8, borderRadius: 8, backgroundColor: '#3C7BE8', marginTop: 5, marginRight: 12 },
  recordBody: { flex: 1 },
  recordTitle: { color: '#202B3D', fontSize: 15, fontWeight: '700' },
  recordSubtitle: { color: '#657187', fontSize: 13, lineHeight: 18, marginTop: 4 },
  recordDetail: { color: '#8993A5', fontSize: 12, lineHeight: 17, marginTop: 5 },
});

