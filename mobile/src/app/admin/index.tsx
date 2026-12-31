import { StyleSheet, Text, View } from 'react-native';

export default function AdminAreaPlaceholder() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Administration</Text>
      <Text style={styles.text}>Administrative routes are restricted to ADMIN accounts.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#F6F8FC' },
  title: { color: '#162033', fontSize: 23, fontWeight: '700' },
  text: { color: '#657187', textAlign: 'center', marginTop: 10, lineHeight: 21 },
});
