import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

export function LoadingView() {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#2159D1" />
      <Text style={styles.label}>Restoring your secure session…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14, backgroundColor: '#F6F8FC' },
  label: { color: '#64748B', fontSize: 15 },
});
